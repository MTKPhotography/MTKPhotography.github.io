import "server-only";
import { and, asc, desc, eq, gte, ilike, inArray, isNull, lte, ne, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { bookings, clients, invoices, payrolls, people, rentals, salaryRules, tasks, transactions } from "@/db/schema";
import { addMonths, monthEnd } from "@/lib/dashboard";
import { todayYmd } from "@/lib/dates";
import { getSetting, type BankAccount } from "@/lib/settings";
import { bookingTotals } from "./ledger";
import type { MonthPoint, YearData } from "./year";

export const SOURCE_LABEL: Record<string, string> = {
  booking: "Lịch chụp",
  rental: "Đơn thuê",
  expense: "Chi phí",
  payroll: "Lương",
  addon: "Dịch vụ thêm",
  deposit_hold: "Cọc giữ đồ",
  other: "Khác",
};

export const KIND_LABEL: Record<string, string> = {
  deposit: "Đặt cọc",
  payment: "Thanh toán",
  delivered: "Đã giao (tự ghi)",
  expense: "Chi phí",
  salary: "Lương",
  reversal: "Khoản đảo",
};

/** Tài khoản nhận tiền: danh sách mới, hoặc tài khoản duy nhất của CRM cũ. */
export async function getBanks(): Promise<BankAccount[]> {
  const list = await getSetting("banks");
  if (list?.length) return list;
  const old = await getSetting("bank");
  return old ? [{ ...old, id: "cu", isDefault: true }] : [];
}

export async function defaultBank() {
  const list = await getBanks();
  return list.find((b) => b.isDefault) ?? list[0] ?? null;
}

const range = (ym: string) => [`${ym}-01`, monthEnd(ym)] as const;

/** Tổng quan tài chính của một tháng. Cọc giữ đồ không tính vào thu/chi. */
export async function financeOverview(ym: string) {
  const db = await getDb();
  const [from, to] = range(ym);
  const first = addMonths(ym, -11);
  const [bySource, chartRows, holdRows] = await Promise.all([
    db
      .select({ direction: transactions.direction, source: transactions.source, total: sql<string>`coalesce(sum(${transactions.amount}),0)` })
      .from(transactions)
      .where(and(gte(transactions.occurredOn, from), lte(transactions.occurredOn, to), ne(transactions.source, "deposit_hold")))
      .groupBy(transactions.direction, transactions.source),
    db
      .select({ ym: sql<string>`to_char(${transactions.occurredOn}, 'YYYY-MM')`, direction: transactions.direction, total: sql<string>`coalesce(sum(${transactions.amount}),0)` })
      .from(transactions)
      .where(and(gte(transactions.occurredOn, `${first}-01`), lte(transactions.occurredOn, to), ne(transactions.source, "deposit_hold")))
      .groupBy(sql`1`, transactions.direction),
    db
      .select({ direction: transactions.direction, total: sql<string>`coalesce(sum(${transactions.amount}),0)` })
      .from(transactions)
      .where(eq(transactions.source, "deposit_hold"))
      .groupBy(transactions.direction),
  ]);
  const sum = (dir: "in" | "out", src?: string) => bySource.filter((r) => r.direction === dir && (!src || r.source === src)).reduce((a, r) => a + Number(r.total), 0);
  const cashIn = sum("in");
  const cashOut = sum("out");
  const chart = Array.from({ length: 12 }, (_, i) => {
    const k = addMonths(first, i);
    const get = (d: string) => Number(chartRows.find((r) => r.ym === k && r.direction === d)?.total ?? 0);
    return { ym: k, in: get("in"), out: get("out") };
  });
  const held = Number(holdRows.find((r) => r.direction === "in")?.total ?? 0) - Number(holdRows.find((r) => r.direction === "out")?.total ?? 0);
  return {
    cashIn,
    cashOut,
    net: cashIn - cashOut,
    inBooking: sum("in", "booking") + sum("in", "addon"),
    inRental: sum("in", "rental"),
    inOther: sum("in", "other"),
    outExpense: sum("out", "expense") + sum("out", "other"),
    outPayroll: sum("out", "payroll"),
    outAddon: sum("out", "addon"),
    held,
    chart,
    receivable: await receivables(ym),
  };
}

/**
 * Số lịch chụp, tiền nhận và tiền chi của mọi tháng có số liệu, để xem cả năm.
 * Tiền: giao dịch theo ngày thu/chi, không tính cọc giữ đồ (giống financeOverview).
 * Lịch chụp: chưa huỷ, mỗi lịch tính một lần vào tháng của buổi đầu tiên, nên cộng 12 tháng đúng bằng cả năm.
 */
export async function yearData(): Promise<YearData> {
  const db = await getDb();
  const [money, shoots] = await Promise.all([
    db
      .select({ ym: sql<string>`to_char(${transactions.occurredOn}, 'YYYY-MM')`, direction: transactions.direction, total: sql<string>`coalesce(sum(${transactions.amount}),0)` })
      .from(transactions)
      .where(ne(transactions.source, "deposit_hold"))
      .groupBy(sql`1`, transactions.direction),
    db
      .select({ id: bookings.id, first: sql<string | null>`to_char(min(${tasks.dueDate}), 'YYYY-MM')` })
      .from(bookings)
      .leftJoin(tasks, and(eq(tasks.bookingId, bookings.id), ne(tasks.status, "cancelled")))
      .where(isNull(bookings.cancelledAt))
      .groupBy(bookings.id),
  ]);
  const map = new Map<string, MonthPoint>();
  const at = (ym: string) => {
    if (!map.has(ym)) map.set(ym, { ym, shoots: 0, in: 0, out: 0 });
    return map.get(ym)!;
  };
  for (const r of money) at(r.ym)[r.direction] += Number(r.total);
  let undated = 0;
  for (const r of shoots) {
    if (r.first) at(r.first).shoots++;
    else undated++;
  }
  return { months: [...map.values()].sort((a, b) => a.ym.localeCompare(b.ym)), undated };
}

export type Receivable = { id: string; title: string; clientName: string | null; due: string | null; total: number; paid: number; left: number };

/** Còn phải thu: lịch chụp chưa huỷ, chưa thu đủ. Kỳ = tháng của buổi chụp cuối. */
export async function receivables(ym: string) {
  const db = await getDb();
  const rows = await db
    .select({ id: bookings.id, title: bookings.title, clientName: clients.name })
    .from(bookings)
    .leftJoin(clients, eq(clients.id, bookings.clientId))
    .where(isNull(bookings.cancelledAt));
  const ids = rows.map((r) => r.id);
  const [totals, last] = await Promise.all([
    bookingTotals(ids),
    ids.length
      ? db
          .select({ bookingId: tasks.bookingId, due: sql<string>`max(${tasks.dueDate})` })
          .from(tasks)
          .where(and(inArray(tasks.bookingId, ids), ne(tasks.status, "cancelled")))
          .groupBy(tasks.bookingId)
      : Promise.resolve([]),
  ]);
  const today = todayYmd();
  const [from, to] = range(ym);
  const list: Receivable[] = [];
  for (const r of rows) {
    const t = totals.get(r.id);
    if (!t || t.total - t.paid <= 0) continue;
    const due = last.find((x) => x.bookingId === r.id)?.due ?? null;
    list.push({ ...r, due, total: t.total, paid: t.paid, left: t.total - t.paid });
  }
  list.sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999"));
  const pick = (f: (x: Receivable) => boolean) => {
    const l = list.filter(f);
    return { n: l.length, amount: l.reduce((s, x) => s + x.left, 0) };
  };
  return {
    list,
    overdue: pick((x) => Boolean(x.due && x.due < today)),
    before: pick((x) => Boolean(x.due && x.due < from)),
    current: pick((x) => Boolean(x.due && x.due >= from && x.due <= to)),
    after: pick((x) => !x.due || x.due > to),
    total: list.reduce((s, x) => s + x.left, 0),
  };
}

export async function listTransactions(ym: string, f: { dir?: string; source?: string; q?: string } = {}) {
  const db = await getDb();
  const [from, to] = range(ym);
  const q = f.q?.trim() ? `%${f.q.trim()}%` : null;
  return db
    .select({ t: transactions, bookingTitle: bookings.title, clientName: clients.name, personName: people.name, rentalCode: rentals.code })
    .from(transactions)
    .leftJoin(bookings, eq(bookings.id, transactions.bookingId))
    .leftJoin(clients, eq(clients.id, transactions.clientId))
    .leftJoin(payrolls, eq(payrolls.id, transactions.payrollId))
    .leftJoin(people, eq(people.id, payrolls.personId))
    .leftJoin(rentals, eq(rentals.id, transactions.rentalId))
    .where(
      and(
        gte(transactions.occurredOn, from),
        lte(transactions.occurredOn, to),
        f.dir === "in" || f.dir === "out" ? eq(transactions.direction, f.dir) : undefined,
        f.source ? eq(transactions.source, f.source as never) : undefined,
        q ? or(ilike(transactions.note, q), ilike(transactions.category, q), ilike(bookings.title, q), ilike(clients.name, q), ilike(people.name, q)) : undefined,
      ),
    )
    .orderBy(desc(transactions.occurredOn), desc(transactions.id));
}

export async function listInvoices(ym: string | null, q?: string) {
  const db = await getDb();
  const like = q?.trim() ? `%${q.trim()}%` : null;
  return db
    .select({ inv: invoices, bookingTitle: bookings.title, clientName: clients.name, rentalCode: rentals.code })
    .from(invoices)
    .leftJoin(bookings, eq(bookings.id, invoices.bookingId))
    .leftJoin(clients, eq(clients.id, invoices.clientId))
    .leftJoin(rentals, eq(rentals.id, invoices.rentalId))
    .where(
      and(
        ym ? gte(invoices.issuedOn, `${ym}-01`) : undefined,
        ym ? lte(invoices.issuedOn, monthEnd(ym)) : undefined,
        like ? or(ilike(invoices.number, like), ilike(clients.name, like), ilike(bookings.title, like)) : undefined,
      ),
    )
    .orderBy(desc(invoices.issuedOn), desc(invoices.number));
}

export async function getInvoice(id: number) {
  const db = await getDb();
  const [r] = await db
    .select({ inv: invoices, booking: bookings, clientName: clients.name, rentalCode: rentals.code, method: transactions.method })
    .from(invoices)
    .leftJoin(bookings, eq(bookings.id, invoices.bookingId))
    .leftJoin(clients, eq(clients.id, invoices.clientId))
    .leftJoin(rentals, eq(rentals.id, invoices.rentalId))
    .leftJoin(transactions, eq(transactions.id, invoices.transactionId))
    .where(eq(invoices.id, id));
  return r ?? null;
}

/** Tháng tính lương của một dòng: cột month, hoặc tháng tạo (giờ VN). */
const payMonth = sql<string>`coalesce(${payrolls.month}, to_char(${payrolls.createdAt} at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM'))`;

export async function payrollMonth(ym: string, personId?: number) {
  const db = await getDb();
  const rows = await db
    .select({ p: payrolls, bookingTitle: bookings.title })
    .from(payrolls)
    .leftJoin(bookings, eq(bookings.id, payrolls.bookingId))
    .where(and(sql`${payMonth} = ${ym}`, personId ? eq(payrolls.personId, personId) : undefined))
    .orderBy(asc(payrolls.createdAt));
  // Nợ lương các tháng trước (chưa trả)
  const older = await db
    .select({ personId: payrolls.personId, total: sql<string>`coalesce(sum(${payrolls.amount}),0)` })
    .from(payrolls)
    .where(and(eq(payrolls.status, "unpaid"), sql`${payMonth} < ${ym}`, personId ? eq(payrolls.personId, personId) : undefined))
    .groupBy(payrolls.personId);
  return { rows, older: older.map((o) => ({ personId: o.personId, total: Number(o.total) })) };
}

/** Mức lương đang áp dụng cho tháng ym của từng người. */
export async function rulesFor(ym: string) {
  const db = await getDb();
  const rows = await db.select().from(salaryRules).where(lte(salaryRules.effectiveFrom, ym)).orderBy(desc(salaryRules.effectiveFrom), desc(salaryRules.id));
  const out = new Map<number, (typeof rows)[number]>();
  for (const r of rows) if (!out.has(r.personId)) out.set(r.personId, r);
  return out;
}

/** Doanh thu lịch chụp mỗi người phụ trách có buổi đầu tiên trong tháng (để tính hoa hồng). */
export async function bookingRevenueByPerson(ym: string) {
  const db = await getDb();
  const [from, to] = range(ym);
  const rows = await db
    .select({ id: bookings.id, assigneeId: bookings.assigneeId, first: sql<string>`min(${tasks.dueDate})` })
    .from(bookings)
    .innerJoin(tasks, eq(tasks.bookingId, bookings.id))
    .where(and(isNull(bookings.cancelledAt), sql`${bookings.assigneeId} is not null`, ne(tasks.status, "cancelled")))
    .groupBy(bookings.id, bookings.assigneeId);
  const inMonth = rows.filter((r) => r.first && r.first >= from && r.first <= to);
  const totals = await bookingTotals(inMonth.map((r) => r.id));
  const out = new Map<number, number>();
  for (const r of inMonth) out.set(r.assigneeId!, (out.get(r.assigneeId!) ?? 0) + (totals.get(r.id)?.total ?? 0));
  return out;
}
