"use server";

import { and, desc, eq, ilike } from "drizzle-orm";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db";
import { payrolls, people, salaryRules, transactions } from "@/db/schema";
import { BANKS } from "@/lib/banks";
import { isValidYmd, todayYmd } from "@/lib/dates";
import { parseMoney } from "@/lib/money";
import { setSetting } from "@/lib/settings";
import { requireAccess } from "@/lib/v2/access";
import { bookingRevenueByPerson, getBanks, rulesFor } from "@/lib/v2/finance";
import { addExpense, cancelTransaction, isLocked, lockBooks } from "@/lib/v2/ledger";
import { logActivity, notify } from "@/lib/v2/notify";

async function flash(message: string) {
  const store = await cookies();
  store.set("mtk_flash", encodeURIComponent(message), { path: "/", maxAge: 30 });
}
const done = async (msg: string) => {
  revalidatePath("/", "layout");
  await flash(msg);
};
const ymRe = /^\d{4}-(0[1-9]|1[0-2])$/;
const str = (fd: FormData, k: string, max = 300) => String(fd.get(k) ?? "").trim().slice(0, max);

// ---------------- Thu chi ----------------

export async function addExpenseAction(fd: FormData) {
  const a = await requireAccess({ staff: true });
  const amount = parseMoney(String(fd.get("amount") ?? ""));
  const date = str(fd, "date") || todayYmd();
  const category = str(fd, "category", 60) || null;
  const note = str(fd, "note") || null;
  if (amount <= 0 || !isValidYmd(date)) return flash("Nhập số tiền và ngày hợp lệ");
  const locked = await isLocked(date);
  await addExpense({ amount, date, category, note, source: fd.get("source") === "addon" ? "addon" : "expense" });
  await logActivity(a.name, "Thêm chi phí", `${note ?? category ?? ""} · ${amount.toLocaleString("vi-VN")} ₫`, "/tai-chinh");
  await done(locked ? "Tháng đã khoá sổ: khoản chi được ghi vào hôm nay" : "Đã thêm chi phí");
}

export async function lockBooksAction(fd: FormData) {
  const a = await requireAccess({ staff: true });
  if (a.role === "photographer") return;
  const ym = str(fd, "ym", 7);
  if (!ymRe.test(ym)) return flash("Chọn tháng cần khoá");
  try {
    await lockBooks(ym);
  } catch (e) {
    return flash(e instanceof Error ? e.message : "Không khoá được");
  }
  await logActivity(a.name, "Khoá sổ", `đến hết ${ym.slice(5)}/${ym.slice(0, 4)}`, "/tai-chinh");
  await done(`Đã khoá sổ đến hết tháng ${ym.slice(5)}/${ym.slice(0, 4)}`);
}

// ---------------- Thanh toán: tài khoản, VAT ----------------

export async function addBankAction(fd: FormData) {
  await requireAccess({ staff: true });
  const bin = str(fd, "bin", 10);
  const accountNo = str(fd, "accountNo", 30).replace(/\s/g, "");
  const accountName = str(fd, "accountName", 80).toUpperCase();
  if (!BANKS.some((b) => b.bin === bin) || !/^[0-9A-Za-z]{4,30}$/.test(accountNo) || !accountName) return flash("Thông tin ngân hàng chưa đủ hoặc chưa đúng");
  const list = await getBanks();
  if (list.length >= 10) return flash("Tối đa 10 tài khoản");
  const next = [...list, { id: crypto.randomUUID().slice(0, 8), bin, accountNo, accountName, isDefault: list.length === 0 }];
  await setSetting("banks", next);
  await setSetting("bank", { bin: next.find((b) => b.isDefault)!.bin, accountNo: next.find((b) => b.isDefault)!.accountNo, accountName: next.find((b) => b.isDefault)!.accountName });
  await done("Đã thêm tài khoản nhận tiền");
}

export async function setDefaultBankAction(id: string) {
  await requireAccess({ staff: true });
  const list = (await getBanks()).map((b) => ({ ...b, isDefault: b.id === id }));
  const d = list.find((b) => b.isDefault);
  if (!d) return;
  await setSetting("banks", list);
  await setSetting("bank", { bin: d.bin, accountNo: d.accountNo, accountName: d.accountName });
  await done("Đã đổi tài khoản mặc định");
}

export async function deleteBankAction(id: string) {
  await requireAccess({ staff: true });
  const list = (await getBanks()).filter((b) => b.id !== id);
  if (list.length && !list.some((b) => b.isDefault)) list[0].isDefault = true;
  await setSetting("banks", list);
  const d = list.find((b) => b.isDefault);
  if (d) await setSetting("bank", { bin: d.bin, accountNo: d.accountNo, accountName: d.accountName });
  await done("Đã xoá tài khoản");
}

export async function saveTaxAction(fd: FormData) {
  await requireAccess({ staff: true });
  const rate = Math.min(20, Math.max(0, Math.round(Number(fd.get("rate")) || 0)));
  await setSetting("tax", { rate, included: fd.get("included") === "on", taxCode: str(fd, "taxCode", 20) || undefined });
  await done(rate ? `Đã lưu: VAT ${rate}%` : "Đã tắt VAT");
}

// ---------------- Bảng lương ----------------

export async function payPayrollAction(id: number) {
  const a = await requireAccess({ staff: true });
  const db = await getDb();
  const [p] = await db.select().from(payrolls).where(eq(payrolls.id, id));
  if (!p || p.status === "paid") return;
  await db.update(payrolls).set({ status: "paid", paidAt: new Date() }).where(eq(payrolls.id, id));
  await addExpense({ amount: p.amount, source: "payroll", payrollId: p.id, bookingId: p.bookingId, note: p.description });
  if (p.personId) await notify("payroll", `Đã trả lương: ${p.description} · ${p.amount.toLocaleString("vi-VN")} ₫`, "/tai-chinh?section=bang-luong", p.personId);
  await logActivity(a.name, "Trả lương", `${p.description} · ${p.amount.toLocaleString("vi-VN")} ₫`, "/tai-chinh?section=bang-luong");
  await done("Đã trả lương và ghi vào chi");
}

export async function unpayPayrollAction(id: number) {
  const a = await requireAccess({ staff: true });
  const db = await getDb();
  const [p] = await db.select().from(payrolls).where(eq(payrolls.id, id));
  if (!p || p.status !== "paid") return;
  const txs = await db
    .select({ id: transactions.id })
    .from(transactions)
    .where(and(eq(transactions.payrollId, id), eq(transactions.kind, "salary"), eq(transactions.reversed, false)));
  for (const t of txs) await cancelTransaction(t.id, "Bỏ đánh dấu đã trả lương");
  await db.update(payrolls).set({ status: "unpaid", paidAt: null }).where(eq(payrolls.id, id));
  await logActivity(a.name, "Bỏ đánh dấu đã trả lương", p.description, "/tai-chinh?section=bang-luong");
  await done("Đã chuyển về chưa trả");
}

export async function addPayrollAction(fd: FormData) {
  await requireAccess({ staff: true });
  const personId = Number(fd.get("personId")) || null;
  const amount = parseMoney(String(fd.get("amount") ?? ""));
  const description = str(fd, "description", 200);
  const month = str(fd, "month", 7);
  if (!personId || amount <= 0 || !description || !ymRe.test(month)) return flash("Chọn người, nhập nội dung và số tiền");
  const db = await getDb();
  await db.insert(payrolls).values({ personId, amount, description, month, role: "other" });
  await done("Đã thêm khoản lương");
}

export async function deletePayrollAction(id: number) {
  await requireAccess({ staff: true });
  const db = await getDb();
  await db.delete(payrolls).where(and(eq(payrolls.id, id), eq(payrolls.status, "unpaid")));
  await done("Đã xoá khoản lương");
}

/** Tạo lương cứng và hoa hồng của tháng theo mức lương từng người (không tạo trùng). */
export async function generateSalaryAction(fd: FormData) {
  const a = await requireAccess({ staff: true });
  const ym = str(fd, "month", 7);
  if (!ymRe.test(ym)) return;
  const db = await getDb();
  const [rules, revenue, staff] = await Promise.all([rulesFor(ym), bookingRevenueByPerson(ym), db.select().from(people).where(eq(people.active, true))]);
  const label = `${ym.slice(5)}/${ym.slice(0, 4)}`;
  let n = 0;
  for (const p of staff) {
    const r = rules.get(p.id);
    if (!r) continue;
    const items: [string, number][] = [];
    if (r.baseMonthly > 0) items.push([`Lương cứng ${label}`, r.baseMonthly]);
    const rev = revenue.get(p.id) ?? 0;
    if (r.commissionPct > 0 && rev > 0) items.push([`Hoa hồng ${r.commissionPct}% ${label}`, Math.round((rev * r.commissionPct) / 100)]);
    for (const [description, amount] of items) {
      const prefix = description.split(" ").slice(0, 2).join(" ");
      const exists = await db
        .select({ id: payrolls.id })
        .from(payrolls)
        .where(and(eq(payrolls.personId, p.id), eq(payrolls.month, ym), ilike(payrolls.description, `${prefix}%`)))
        .limit(1);
      if (exists.length) continue;
      await db.insert(payrolls).values({ personId: p.id, amount, description, month: ym, role: "other" });
      n++;
    }
  }
  await logActivity(a.name, "Tính lương tháng", label, "/tai-chinh?section=bang-luong");
  await done(n ? `Đã tạo ${n} khoản lương cứng / hoa hồng` : "Không có khoản mới (đã tạo rồi hoặc chưa đặt mức lương)");
}

// ---------------- Nhân sự ----------------

const PersonSchema = z.object({
  id: z.number().int().nullable(),
  name: z.string().trim().min(1).max(80),
  role: z.string().max(60),
  phone: z.string().max(30),
  internal: z.boolean(),
  color: z.string().regex(/^#[0-9a-f]{6}$/i).nullable(),
  baseMonthly: z.number().int().min(0),
  perShoot: z.number().int().min(0),
  commissionPct: z.number().int().min(0).max(100),
});

export async function savePersonAction(fd: FormData) {
  const a = await requireAccess({ staff: true });
  const parsed = PersonSchema.safeParse({
    id: Number(fd.get("id")) || null,
    name: str(fd, "name", 80),
    role: str(fd, "role", 60),
    phone: str(fd, "phone", 30),
    internal: fd.get("internal") !== "out",
    color: str(fd, "color", 7) || null,
    baseMonthly: parseMoney(String(fd.get("baseMonthly") ?? "")),
    perShoot: parseMoney(String(fd.get("perShoot") ?? "")),
    commissionPct: Math.round(Number(fd.get("commissionPct")) || 0),
  });
  if (!parsed.success) return flash("Nhập tên và kiểm tra các ô số");
  const v = parsed.data;
  const db = await getDb();
  let id = v.id;
  const values = { name: v.name, role: v.role || null, phone: v.phone || null, internal: v.internal, color: v.color };
  if (id) await db.update(people).set(values).where(eq(people.id, id));
  else [{ id }] = await db.insert(people).values(values).returning({ id: people.id });
  // Mức lương: áp dụng từ tháng này (sửa dòng của tháng này nếu đã có)
  const ym = todayYmd().slice(0, 7);
  const [cur] = await db.select().from(salaryRules).where(eq(salaryRules.personId, id!)).orderBy(desc(salaryRules.effectiveFrom)).limit(1);
  const same = cur && cur.baseMonthly === v.baseMonthly && cur.perShoot === v.perShoot && cur.commissionPct === v.commissionPct;
  const empty = !v.baseMonthly && !v.perShoot && !v.commissionPct;
  if (!same && !(empty && !cur)) {
    const rule = { baseMonthly: v.baseMonthly, perShoot: v.perShoot, commissionPct: v.commissionPct };
    if (cur?.effectiveFrom === ym) await db.update(salaryRules).set(rule).where(eq(salaryRules.id, cur.id));
    else await db.insert(salaryRules).values({ personId: id!, effectiveFrom: ym, ...rule });
  }
  await logActivity(a.name, v.id ? "Sửa nhân sự" : "Thêm nhân sự", v.name, "/tai-chinh?section=nhan-su");
  await done(v.id ? "Đã lưu" : "Đã thêm người");
}

export async function setPersonActiveAction(id: number, active: boolean) {
  await requireAccess({ staff: true });
  const db = await getDb();
  await db.update(people).set({ active }).where(eq(people.id, id));
  await done(active ? "Đã hiện lại" : "Đã ẩn khỏi danh sách chọn");
}
