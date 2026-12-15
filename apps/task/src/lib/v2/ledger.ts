import "server-only";
import { and, desc, eq, inArray, like, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { bookingAddOns, bookings, invoices, transactions, type TxSource } from "@/db/schema";
import { todayYmd } from "@/lib/dates";
import { getSetting, setSetting } from "@/lib/settings";

/** Tháng đã khoá sổ cuối cùng (YYYY-MM), hoặc null. */
export async function lockedThrough(): Promise<string | null> {
  return (await getSetting("books"))?.lockedThrough ?? null;
}

export async function isLocked(ymd: string) {
  const l = await lockedThrough();
  return Boolean(l && ymd.slice(0, 7) <= l);
}

/** Khoá sổ đến hết tháng `ym`. Không mở lại được (chỉ cho khoá xa hơn). */
export async function lockBooks(ym: string) {
  const cur = await lockedThrough();
  if (cur && ym <= cur) throw new Error(`Sổ đã khoá đến hết tháng ${cur.slice(5)}/${cur.slice(0, 4)}.`);
  if (ym >= todayYmd().slice(0, 7)) throw new Error("Chỉ khoá được các tháng đã qua.");
  await setSetting("books", { lockedThrough: ym });
}

/** Ngày ghi sổ hợp lệ: nếu rơi vào tháng đã khoá thì dời về hôm nay. */
async function bookableDate(ymd: string) {
  return (await isLocked(ymd)) ? todayYmd() : ymd;
}

async function nextInvoiceNumber(ymd: string) {
  const db = await getDb();
  const prefix = `HD-${ymd.slice(2, 4)}${ymd.slice(5, 7)}-`;
  const [row] = await db
    .select({ n: invoices.number })
    .from(invoices)
    .where(like(invoices.number, `${prefix}%`))
    .orderBy(desc(invoices.number))
    .limit(1);
  const n = row ? Number(row.n.slice(prefix.length)) + 1 : 1;
  return prefix + String(n).padStart(4, "0");
}

export type IncomeInput = {
  amount: number;
  date?: string;
  source?: TxSource;
  kind?: "deposit" | "payment" | "delivered";
  method?: "transfer" | "cash";
  note?: string | null;
  bookingId?: string | null;
  rentalId?: number | null;
  clientId?: string | null;
};

/** Ghi một khoản tiền vào (Đã thu) và tự lập hoá đơn. */
export async function addIncome(v: IncomeInput) {
  if (!v.amount) return null;
  const db = await getDb();
  const date = await bookableDate(v.date ?? todayYmd());
  const [tx] = await db
    .insert(transactions)
    .values({
      direction: "in",
      source: v.source ?? (v.rentalId ? "rental" : "booking"),
      amount: v.amount,
      occurredOn: date,
      kind: v.kind ?? "payment",
      method: v.method ?? "transfer",
      note: v.note ?? null,
      bookingId: v.bookingId ?? null,
      rentalId: v.rentalId ?? null,
      clientId: v.clientId ?? null,
    })
    .returning();
  if (v.amount > 0 && (v.bookingId || v.rentalId)) {
    const tax = await getSetting("tax");
    const rate = tax?.rate ?? 0;
    const vat = rate ? Math.round(tax?.included ? (v.amount * rate) / (100 + rate) : (v.amount * rate) / 100) : 0;
    await db.insert(invoices).values({
      number: await nextInvoiceNumber(date),
      transactionId: tx.id,
      bookingId: v.bookingId ?? null,
      rentalId: v.rentalId ?? null,
      clientId: v.clientId ?? null,
      amount: v.amount,
      vatRate: rate,
      vatAmount: vat,
      kind: v.kind === "deposit" ? "deposit" : "payment",
      issuedOn: date,
    });
  }
  return tx;
}

/** Ghi một khoản chi (chi phí, lương, dịch vụ thêm). */
export async function addExpense(v: { amount: number; date?: string; source?: TxSource; category?: string | null; note?: string | null; bookingId?: string | null; payrollId?: number | null }) {
  if (!v.amount) return null;
  const db = await getDb();
  const date = await bookableDate(v.date ?? todayYmd());
  const [tx] = await db
    .insert(transactions)
    .values({
      direction: "out",
      source: v.source ?? "expense",
      kind: v.source === "payroll" ? "salary" : "expense",
      amount: v.amount,
      occurredOn: date,
      category: v.category ?? null,
      note: v.note ?? null,
      bookingId: v.bookingId ?? null,
      payrollId: v.payrollId ?? null,
    })
    .returning();
  return tx;
}

/**
 * Huỷ một khoản tiền. Tháng chưa khoá: xoá hẳn (kèm hoá đơn).
 * Tháng đã khoá: giữ nguyên, ghi một khoản đảo (số âm) vào hôm nay.
 */
export async function cancelTransaction(id: number, reason = "Huỷ khoản ghi") {
  const db = await getDb();
  const [t] = await db.select().from(transactions).where(eq(transactions.id, id));
  if (!t || t.reversed) return;
  if (!(await isLocked(t.occurredOn))) {
    await db.delete(invoices).where(eq(invoices.transactionId, id));
    await db.delete(transactions).where(eq(transactions.id, id));
    return;
  }
  await db.insert(transactions).values({
    direction: t.direction,
    source: t.source,
    kind: "reversal",
    amount: -t.amount,
    occurredOn: todayYmd(),
    note: `${reason} (khoản #${t.id} ngày ${t.occurredOn})`,
    bookingId: t.bookingId,
    rentalId: t.rentalId,
    clientId: t.clientId,
    payrollId: t.payrollId,
    reversalOf: t.id,
  });
  await db.update(transactions).set({ reversed: true }).where(eq(transactions.id, id));
  await db.update(invoices).set({ status: "void" }).where(eq(invoices.transactionId, id));
}

/** Tổng tiền phải thu của lịch chụp: giá + dịch vụ thêm. */
export async function bookingTotals(ids: string[]) {
  const out = new Map<string, { total: number; paid: number }>();
  if (!ids.length) return out;
  const db = await getDb();
  const [base, extra, paid] = await Promise.all([
    db.select({ id: bookings.id, price: bookings.price }).from(bookings).where(inArray(bookings.id, ids)),
    db
      .select({ id: bookingAddOns.bookingId, sum: sql<number>`coalesce(sum(${bookingAddOns.price} * ${bookingAddOns.qty}), 0)::int` })
      .from(bookingAddOns)
      .where(inArray(bookingAddOns.bookingId, ids))
      .groupBy(bookingAddOns.bookingId),
    db
      .select({ id: transactions.bookingId, sum: sql<number>`coalesce(sum(${transactions.amount}), 0)::int` })
      .from(transactions)
      .where(and(eq(transactions.direction, "in"), inArray(transactions.bookingId, ids)))
      .groupBy(transactions.bookingId),
  ]);
  for (const b of base) out.set(b.id, { total: b.price, paid: 0 });
  for (const e of extra) out.get(e.id)!.total += Number(e.sum);
  for (const p of paid) if (p.id && out.has(p.id)) out.get(p.id)!.paid = Number(p.sum);
  return out;
}

/**
 * Quy tắc Kanban "Đã giao": thả vào cột Đã giao = khách đã trả đủ.
 * Ghi khoản "Đã thu – giao show" bằng phần còn lại. Kéo ra khỏi Đã giao thì huỷ khoản đó.
 */
export async function applyDeliveredRule(bookingId: string, wasDelivered: boolean, isDelivered: boolean) {
  if (wasDelivered === isDelivered) return;
  const db = await getDb();
  if (isDelivered) {
    const t = (await bookingTotals([bookingId])).get(bookingId);
    const due = t ? t.total - t.paid : 0;
    if (due > 0) {
      const [b] = await db.select({ clientId: bookings.clientId }).from(bookings).where(eq(bookings.id, bookingId));
      await addIncome({ amount: due, bookingId, clientId: b?.clientId ?? null, kind: "delivered", note: "Tự ghi khi chuyển sang Đã giao" });
    }
    return;
  }
  const auto = await db
    .select({ id: transactions.id })
    .from(transactions)
    .where(and(eq(transactions.bookingId, bookingId), eq(transactions.kind, "delivered"), eq(transactions.reversed, false)));
  for (const a of auto) await cancelTransaction(a.id, "Chuyển khỏi Đã giao");
}
