"use server";

import { and, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db";
import { requireAccess } from "@/lib/v2/access";
import { expenses, LOCATION_MODES, PAYMENT_METHODS, payrolls, PAYROLL_ROLES, servicePackages } from "@/db/schema";
import { BANKS } from "@/lib/banks";
import {
  deleteContract,
  deletePayment,
  payPayroll,
  recordPayment,
  saveContract,
  unpayPayroll,
  validateContract,
} from "@/lib/contracts";
import { isValidYmd } from "@/lib/dates";
import { parseMoney } from "@/lib/money";
import { setSetting } from "@/lib/settings";

async function flash(message: string) {
  const store = await cookies();
  store.set("mtk_flash", encodeURIComponent(message), { path: "/", maxAge: 30 });
}

function revalidateAll() {
  revalidatePath("/", "layout");
}

const money = z.union([z.number(), z.string()]).transform((v) => parseMoney(v));
const optId = z
  .union([z.number(), z.string(), z.null()])
  .optional()
  .transform((v) => (v === null || v === undefined || v === "" ? null : Number(v) || null));
const str = z.string().optional().default("").transform((s) => s.trim());

const ShootSchema = z.object({
  id: z.string().uuid().optional(),
  label: str,
  locationMode: z.enum(LOCATION_MODES),
  date: str,
  time: str,
  durationMinutes: optId,
  location: str,
  brideLocation: str,
  groomLocation: str,
  photoId: optId,
  photoFee: money,
  makeupId: optId,
  makeupFee: money,
  videoId: optId,
  videoFee: money,
});

const ContractSchema = z.object({
  id: z.string().uuid().optional(),
  clientName: z.string().trim().min(1, "Bạn nhập tên khách nhé.").max(200),
  phone: str,
  packageId: optId,
  totalAmount: money,
  notes: str,
  sourceTaskId: z.string().uuid().nullable().optional(),
  deposit: z.object({ amount: money, method: z.enum(PAYMENT_METHODS) }).nullable().optional(),
  shoots: z.array(ShootSchema).max(20),
});

export type ContractActionResult = { error?: string } | undefined;

export async function saveContractAction(raw: unknown): Promise<ContractActionResult> {
  await requireAccess({ staff: true });
  const parsed = ContractSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dữ liệu chưa hợp lệ" };
  const input = parsed.data;
  const problem = validateContract(input);
  if (problem) return { error: problem };
  let id: string;
  try {
    const r = await saveContract(input);
    id = r.id;
    await flash(r.warning ?? (input.id ? "Đã lưu hợp đồng" : "Đã tạo hợp đồng. Các buổi chụp đã vào Lịch."));
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Chưa lưu được hợp đồng" };
  }
  revalidateAll();
  redirect(`/hop-dong/${id}`);
}

export async function deleteContractAction(id: string) {
  await requireAccess({ staff: true });
  await deleteContract(id);
  await flash("Đã xoá hợp đồng");
  revalidateAll();
  redirect("/hop-dong");
}

// ---------------- Thu tiền ----------------

const PaymentSchema = z.object({
  targetType: z.enum(["client_contract", "partner_contract"]),
  targetId: z.string().uuid(),
  amount: money.refine((n) => n > 0, "Số tiền phải lớn hơn 0"),
  method: z.enum(PAYMENT_METHODS),
  note: str,
});

export async function addPaymentAction(raw: unknown): Promise<{ error?: string; ok?: boolean }> {
  await requireAccess({ staff: true });
  const parsed = PaymentSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dữ liệu chưa hợp lệ" };
  await recordPayment(parsed.data);
  await flash("Đã ghi nhận thanh toán");
  revalidateAll();
  return { ok: true };
}

export async function deletePaymentAction(fd: FormData) {
  await requireAccess({ staff: true });
  const id = Number(fd.get("id"));
  if (id) await deletePayment(id);
  await flash("Đã xoá đợt thu");
  revalidateAll();
}

// ---------------- Lương & chi phí ----------------

export async function payPayrollAction(fd: FormData) {
  await requireAccess({ staff: true });
  const ids = fd.getAll("id").map(Number).filter(Boolean);
  await payPayroll(ids);
  await flash(ids.length > 1 ? `Đã chi trả ${ids.length} khoản` : "Đã chi trả");
  revalidateAll();
}

export async function unpayPayrollAction(fd: FormData) {
  await requireAccess({ staff: true });
  const id = Number(fd.get("id"));
  if (id) await unpayPayroll(id);
  await flash("Đã chuyển lại sang Chưa chi");
  revalidateAll();
}

export async function addPayrollAction(fd: FormData) {
  await requireAccess({ staff: true });
  const personId = Number(fd.get("personId")) || null;
  const role = String(fd.get("role") ?? "other");
  const amount = parseMoney(String(fd.get("amount") ?? ""));
  const description = String(fd.get("description") ?? "").trim();
  if (!personId || !amount || !(PAYROLL_ROLES as readonly string[]).includes(role)) {
    await flash("Cần chọn người, loại công và số tiền");
    return;
  }
  const db = await getDb();
  await db.insert(payrolls).values({
    personId,
    role: role as (typeof PAYROLL_ROLES)[number],
    amount,
    description: description || "Công khác",
  });
  await flash("Đã thêm khoản công");
  revalidateAll();
}

export async function deletePayrollAction(fd: FormData) {
  await requireAccess({ staff: true });
  const id = Number(fd.get("id"));
  const db = await getDb();
  await db.delete(payrolls).where(and(eq(payrolls.id, id), eq(payrolls.status, "unpaid")));
  await flash("Đã xoá khoản công");
  revalidateAll();
}

export async function addExpenseAction(fd: FormData) {
  await requireAccess({ staff: true });
  const spentOn = String(fd.get("spentOn") ?? "");
  const category = String(fd.get("category") ?? "").trim();
  const amount = parseMoney(String(fd.get("amount") ?? ""));
  if (!isValidYmd(spentOn) || !category || !amount) {
    await flash("Cần ngày, loại chi phí và số tiền");
    return;
  }
  const db = await getDb();
  await db.insert(expenses).values({
    spentOn,
    category,
    amount,
    description: String(fd.get("description") ?? "").trim() || null,
  });
  await flash("Đã ghi chi phí");
  revalidateAll();
}

export async function deleteExpenseAction(fd: FormData) {
  await requireAccess({ staff: true });
  const id = Number(fd.get("id"));
  const db = await getDb();
  await db.delete(expenses).where(eq(expenses.id, id));
  await flash("Đã xoá chi phí");
  revalidateAll();
}

// ---------------- Cài đặt: gói dịch vụ, ngân hàng ----------------

function packageValues(fd: FormData) {
  const mode = String(fd.get("locationMode") ?? "single");
  return {
    name: String(fd.get("name") ?? "").trim(),
    defaultPrice: parseMoney(String(fd.get("defaultPrice") ?? "")),
    locationMode: ((LOCATION_MODES as readonly string[]).includes(mode) ? mode : "single") as (typeof LOCATION_MODES)[number],
    defaultLocation: String(fd.get("defaultLocation") ?? "").trim() || null,
  };
}

export async function addPackageAction(fd: FormData) {
  await requireAccess({ staff: true });
  const v = packageValues(fd);
  if (!v.name) return;
  const db = await getDb();
  const all = await db.select({ id: servicePackages.id }).from(servicePackages);
  await db.insert(servicePackages).values({ ...v, sortOrder: all.length });
  revalidateAll();
}

export async function updatePackageAction(fd: FormData) {
  await requireAccess({ staff: true });
  const id = Number(fd.get("id"));
  const v = packageValues(fd);
  if (!id || !v.name) return;
  const db = await getDb();
  await db
    .update(servicePackages)
    .set({ ...v, active: fd.get("active") === "on" })
    .where(eq(servicePackages.id, id));
  await flash("Đã lưu gói");
  revalidateAll();
}

export async function deletePackageAction(fd: FormData) {
  await requireAccess({ staff: true });
  const id = Number(fd.get("id"));
  const db = await getDb();
  // Hợp đồng cũ vẫn giữ tên gói (package_name), chỉ mất liên kết.
  await db.delete(servicePackages).where(eq(servicePackages.id, id));
  revalidateAll();
}

export async function saveBankAction(fd: FormData) {
  await requireAccess({ staff: true });
  const bin = String(fd.get("bin") ?? "");
  const accountNo = String(fd.get("accountNo") ?? "").replace(/\s/g, "");
  const accountName = String(fd.get("accountName") ?? "").trim().toUpperCase();
  if (!BANKS.some((b) => b.bin === bin) || !/^[0-9A-Za-z]{4,30}$/.test(accountNo) || !accountName) {
    await flash("Thông tin ngân hàng chưa đủ hoặc chưa đúng");
    return;
  }
  await setSetting("bank", { bin, accountNo, accountName });
  await flash("Đã lưu tài khoản nhận tiền");
  revalidateAll();
}
