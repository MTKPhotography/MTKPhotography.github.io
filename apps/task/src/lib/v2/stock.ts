import "server-only";
import { and, asc, desc, eq, gt, inArray, lt, ne, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { clients, itemPhotos, items, rentalItems, rentals, transactions } from "@/db/schema";

export const ITEM_TYPE_LABEL: Record<string, string> = {
  costume: "Trang phục",
  accessory: "Phụ kiện",
  prop: "Đạo cụ",
  equipment: "Thiết bị",
  other: "Khác",
};
export const RENTAL_STATUS_LABEL: Record<string, string> = { booked: "Đang giữ đồ", out: "Khách đang thuê", returned: "Đã trả đồ", cancelled: "Đã huỷ" };

/** "2026-12-20T09:00" (giờ VN) → Date */
export const vnLocal = (s: string) => new Date(`${s}:00+07:00`);
/** Date → "2026-12-20T09:00" (giờ VN) cho ô datetime-local */
export const toVnLocal = (d: Date) => new Date(d.getTime() + 7 * 3600e3).toISOString().slice(0, 16);
export const fmtVn = (d: Date) => d.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" });

/** Số lượng mỗi món đang bị giữ / cho thuê trong khoảng [from, to) (trừ đơn exceptId). */
export async function reservedQty(from: Date, to: Date, exceptId?: number) {
  const db = await getDb();
  const rows = await db
    .select({ itemId: rentalItems.itemId, qty: sql<number>`sum(${rentalItems.qty})::int` })
    .from(rentalItems)
    .innerJoin(rentals, eq(rentals.id, rentalItems.rentalId))
    .where(
      and(
        inArray(rentals.status, ["booked", "out"]),
        lt(rentals.pickupAt, to),
        gt(rentals.returnAt, from),
        exceptId ? ne(rentals.id, exceptId) : undefined,
      ),
    )
    .groupBy(rentalItems.itemId);
  return new Map(rows.map((r) => [r.itemId, Number(r.qty)]));
}

export async function listItems(opts: { q?: string; type?: string } = {}) {
  const db = await getDb();
  const rows = await db.select().from(items).where(eq(items.active, true)).orderBy(asc(items.name));
  const photos = rows.length
    ? await db
        .select({ id: itemPhotos.id, itemId: itemPhotos.itemId, sortOrder: itemPhotos.sortOrder })
        .from(itemPhotos)
        .where(inArray(itemPhotos.itemId, rows.map((r) => r.id)))
        .orderBy(asc(itemPhotos.sortOrder), asc(itemPhotos.id))
    : [];
  const now = new Date();
  const busy = await reservedQty(now, new Date(now.getTime() + 60_000));
  const q = opts.q?.trim().toLowerCase();
  return rows
    .filter((r) => (!opts.type || r.type === opts.type) && (!q || `${r.name} ${r.code ?? ""}`.toLowerCase().includes(q)))
    .map((r) => ({ ...r, photoIds: photos.filter((p) => p.itemId === r.id).map((p) => p.id), free: Math.max(0, r.quantity - (busy.get(r.id) ?? 0)) }));
}

export async function listRentals(status?: string) {
  const db = await getDb();
  const rows = await db
    .select({ r: rentals, clientName: clients.name })
    .from(rentals)
    .leftJoin(clients, eq(clients.id, rentals.clientId))
    .where(status ? eq(rentals.status, status as never) : undefined)
    .orderBy(desc(rentals.pickupAt))
    .limit(300);
  const ids = rows.map((r) => r.r.id);
  const [lines, paid] = await Promise.all([
    ids.length
      ? db.select({ rentalId: rentalItems.rentalId, qty: rentalItems.qty, name: items.name }).from(rentalItems).innerJoin(items, eq(items.id, rentalItems.itemId)).where(inArray(rentalItems.rentalId, ids))
      : Promise.resolve([]),
    rentalMoney(ids),
  ]);
  return rows.map((x) => ({ ...x, lines: lines.filter((l) => l.rentalId === x.r.id), money: paid.get(x.r.id) ?? { paid: 0, held: 0 } }));
}

/** Tiền thuê đã thu và tiền cọc đang giữ của từng đơn. */
export async function rentalMoney(ids: number[]) {
  const out = new Map<number, { paid: number; held: number }>();
  if (!ids.length) return out;
  const db = await getDb();
  const rows = await db
    .select({ rentalId: transactions.rentalId, source: transactions.source, direction: transactions.direction, total: sql<number>`sum(${transactions.amount})::int` })
    .from(transactions)
    .where(inArray(transactions.rentalId, ids))
    .groupBy(transactions.rentalId, transactions.source, transactions.direction);
  for (const r of rows) {
    const m = out.get(r.rentalId!) ?? { paid: 0, held: 0 };
    const n = Number(r.total);
    if (r.source === "deposit_hold") m.held += r.direction === "in" ? n : -n;
    else if (r.direction === "in") m.paid += n;
    out.set(r.rentalId!, m);
  }
  return out;
}

export async function getRental(id: number) {
  const db = await getDb();
  const [row] = await db.select({ r: rentals, clientName: clients.name }).from(rentals).leftJoin(clients, eq(clients.id, rentals.clientId)).where(eq(rentals.id, id));
  if (!row) return null;
  const [lines, txs, money] = await Promise.all([
    db.select({ id: rentalItems.id, itemId: rentalItems.itemId, qty: rentalItems.qty, name: items.name, code: items.code, rentPrice: items.rentPrice }).from(rentalItems).innerJoin(items, eq(items.id, rentalItems.itemId)).where(eq(rentalItems.rentalId, id)),
    db.select().from(transactions).where(eq(transactions.rentalId, id)).orderBy(asc(transactions.occurredOn), asc(transactions.id)),
    rentalMoney([id]),
  ]);
  return { ...row, lines, txs, money: money.get(id) ?? { paid: 0, held: 0 } };
}

export function newRentalCode() {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "DT-";
  for (let i = 0; i < 6; i++) s += abc[Math.floor(Math.random() * abc.length)];
  return s;
}
