import "server-only";
import { and, eq, inArray, like, ne, sql } from "drizzle-orm";
import { getDb, type Db } from "@/db";
import { newBookingCode } from "@/db/convert-v2";
import { albums, bookingAddOns, bookings, clients, milestones, payrolls, settings, tasks, transactions } from "@/db/schema";
import type { BooksSetting, OldShowsLog } from "@/lib/settings";
import { yearData } from "./finance";
import { additions, keyPrefix, planTotals, suggest, type Choices, type CrmShow, type LineState, type OldFile, type OldShow, type Preview, type Totals } from "./old-shows-plan";

/** Kết nối thường hoặc bên trong một transaction. */
type Tx = Pick<Db, "select" | "insert" | "update" | "delete">;

async function readSetting<T>(db: Tx, key: string) {
  const [r] = await db.select({ value: settings.value }).from(settings).where(eq(settings.key, key));
  return (r?.value as T) ?? null;
}
const writeLog = (db: Tx, value: OldShowsLog) => db.insert(settings).values({ key: "oldShows", value }).onConflictDoUpdate({ target: settings.key, set: { value } });

export const importLog = async () => (await readSetting<OldShowsLog>(await getDb(), "oldShows")) ?? {};

/** Trạng thái hiện tại của MTK Manager so với file. Mọi truy vấn dùng `db` truyền vào để chạy được trong transaction. */
async function analyse(db: Tx, file: OldFile): Promise<Omit<Preview, "months">> {
  const prefix = keyPrefix(file.id);
  const rows = await db
    .select({ id: bookings.id, title: bookings.title, price: bookings.price, key: bookings.legacyKey, cancelledAt: bookings.cancelledAt, client: clients.name, date: tasks.dueDate })
    .from(bookings)
    .leftJoin(clients, eq(clients.id, bookings.clientId))
    .leftJoin(tasks, and(eq(tasks.bookingId, bookings.id), ne(tasks.status, "cancelled")));
  const extra = await db
    .select({ id: bookingAddOns.bookingId, sum: sql<string>`sum(${bookingAddOns.price} * ${bookingAddOns.qty})` })
    .from(bookingAddOns)
    .groupBy(bookingAddOns.bookingId);
  const money = await db
    .select({ id: sql<string | null>`coalesce(${transactions.bookingId}, ${payrolls.bookingId})`, direction: transactions.direction, sum: sql<string>`sum(${transactions.amount})` })
    .from(transactions)
    .leftJoin(payrolls, eq(payrolls.id, transactions.payrollId))
    .where(ne(transactions.source, "deposit_hold"))
    .groupBy(sql`1`, transactions.direction);
  const wages = await db.select({ id: payrolls.bookingId, sum: sql<string>`sum(${payrolls.amount})` }).from(payrolls).where(eq(payrolls.status, "unpaid")).groupBy(payrolls.bookingId);
  const keys = await db.select({ key: transactions.legacyKey }).from(transactions).where(like(transactions.legacyKey, `${prefix}%`));

  const done = new Set<number>();
  for (const k of [...rows.map((r) => r.key), ...keys.map((r) => r.key)]) if (k?.startsWith(prefix)) done.add(Number(k.slice(prefix.length).split(":")[0]));

  const map = new Map<string, CrmShow>();
  for (const r of rows) {
    if (r.cancelledAt || r.key?.startsWith(prefix)) continue;
    const s = map.get(r.id) ?? { id: r.id, title: r.title, client: r.client, dates: [], total: r.price, paid: 0, spent: 0, unpaidWage: 0 };
    if (r.date && !s.dates.includes(r.date)) s.dates.push(r.date);
    map.set(r.id, s);
  }
  const at = (id: string | null) => (id ? map.get(id) : undefined);
  for (const e of extra) if (at(e.id)) at(e.id)!.total += Number(e.sum);
  for (const m of money) if (at(m.id)) at(m.id)![m.direction === "in" ? "paid" : "spent"] += Number(m.sum);
  for (const w of wages) if (at(w.id)) at(w.id)!.unpaidWage += Number(w.sum);

  // Chỉ gửi các show trong những năm của file, và show chưa có ngày
  const years = new Set(file.shows.map((s) => s.date.slice(0, 4)));
  const crm = [...map.values()].filter((s) => !s.dates.length || s.dates.some((d) => years.has(d.slice(0, 4))));
  crm.forEach((s) => s.dates.sort());
  crm.sort((a, b) => (a.dates[0] ?? "9").localeCompare(b.dates[0] ?? "9"));

  const lockedThrough = (await readSetting<BooksSetting>(db, "books"))?.lockedThrough ?? null;
  const state = (s: OldShow): LineState => (done.has(s.n) ? "done" : lockedThrough && s.date.slice(0, 7) <= lockedThrough ? "locked" : "open");
  return { file, crm, lines: suggest(file.shows, crm, state), lockedThrough };
}

export async function previewOldShows(file: OldFile): Promise<Preview> {
  const [base, year] = await Promise.all([getDb().then((db) => analyse(db, file)), yearData()]);
  return { ...base, months: year.months };
}

export class StaleError extends Error {}

/**
 * Ghi theo lựa chọn. Tính lại toàn bộ ở máy chủ; khác với số chủ tiệm vừa xem thì dừng.
 * Tất cả trong một transaction: lỗi giữa chừng thì không có gì được lưu.
 * Không đẩy Google Calendar, không lập hoá đơn, không tạo phiếu lương.
 */
export async function importOldShows(file: OldFile, choices: Choices, expect: Totals, by: string): Promise<Totals> {
  const db = await getDb();
  return db.transaction(async (trx) => {
    const tx = trx as unknown as Tx;
    const p = await analyse(tx, file);
    const lines = new Map(p.lines.map((l) => [l.n, l]));
    const crm = new Map(p.crm.map((c) => [c.id, c]));
    const used = new Set<string>();
    for (const s of file.shows) {
      const c = choices[s.n];
      const l = lines.get(s.n)!;
      if (l.state !== "open" || c === "skip" || c === "new") continue;
      if (!c) throw new StaleError(`Dòng ${s.n} (${s.title}) chưa được chọn.`);
      if (!l.candidates.includes(c)) throw new StaleError("Lịch chụp trong MTK Manager vừa thay đổi. Chọn lại file để xem số mới.");
      if (used.has(c)) throw new StaleError(`Hai dòng cùng chọn một show: ${crm.get(c)!.title}.`);
      used.add(c);
    }
    const now = planTotals(p, choices);
    if ((Object.keys(now) as (keyof Totals)[]).some((k) => now[k] !== expect[k])) throw new StaleError("Số liệu trong MTK Manager vừa thay đổi. Chọn lại file để xem số mới.");

    const ms = await tx.select().from(milestones).orderBy(milestones.sortOrder, milestones.id);
    const delivered = (ms.find((m) => m.isDelivered) ?? ms[ms.length - 1])?.id ?? null;
    const [{ max }] = await tx.select({ max: sql<number>`coalesce(max(${bookings.boardOrder}), 0)::int` }).from(bookings);
    const prefix = keyPrefix(file.id);
    const active = file.shows.filter((s) => lines.get(s.n)!.state === "open" && choices[s.n] !== "skip");

    const fresh = active.filter((s) => choices[s.n] === "new");
    const target = new Map<number, string>(active.filter((s) => choices[s.n] !== "new").map((s) => [s.n, choices[s.n]]));
    if (fresh.length) {
      const made = await tx
        .insert(bookings)
        .values(
          fresh.map((s, i) => ({
            code: newBookingCode(),
            title: s.title,
            milestoneId: delivered,
            boardOrder: Number(max) + 1 + i,
            price: s.in,
            notes: `Nhập từ ${file.title}${s.raw ? `: ${s.raw}` : ""}`,
            legacyKey: `${prefix}${s.n}`,
          })),
        )
        .returning({ id: bookings.id, key: bookings.legacyKey });
      for (const r of made) target.set(Number(r.key!.slice(prefix.length)), r.id);
      await tx.insert(tasks).values(fresh.map((s) => ({ title: s.title, dueDate: s.date, status: "done" as const, bookingId: target.get(s.n)! })));
    }

    const log = (await readSetting<OldShowsLog>(tx, "oldShows")) ?? {};
    const entry = (log[file.id] ??= { title: file.title, at: "", by, prices: {} });
    const rows: (typeof transactions.$inferInsert)[] = [];
    for (const s of active) {
      const isNew = choices[s.n] === "new";
      const bookingId = target.get(s.n)!;
      const old = isNew ? null : crm.get(bookingId)!;
      const a = additions(s, old);
      const base = { occurredOn: s.date, bookingId, note: `Nhập từ ${file.title}` };
      if (a.in) rows.push({ ...base, direction: "in", source: "booking", kind: "payment", amount: a.in, legacyKey: `${prefix}${s.n}:in` });
      a.out.forEach((o, i) => rows.push({ ...base, direction: "out", source: "expense", kind: "expense", category: o.category, amount: o.amount, legacyKey: `${prefix}${s.n}:out${i + 1}` }));
      if (old && a.price !== null) {
        entry.prices[bookingId] = { from: 0, to: a.price };
        await tx.update(bookings).set({ price: a.price, updatedAt: new Date() }).where(eq(bookings.id, bookingId));
      }
    }
    // Khách của show có sẵn: gắn vào khoản tiền để xem được trong trang khách hàng
    const owners = await tx.select({ id: bookings.id, clientId: bookings.clientId }).from(bookings).where(inArray(bookings.id, [...target.values(), "00000000-0000-0000-0000-000000000000"]));
    const clientOf = new Map(owners.map((o) => [o.id, o.clientId]));
    if (rows.length) await tx.insert(transactions).values(rows.map((r) => ({ ...r, clientId: clientOf.get(r.bookingId!) ?? null })));

    entry.at = new Date().toISOString();
    entry.by = by;
    await writeLog(tx, log);
    return now;
  });
}

/**
 * Hoàn tác một file đã nhập: xoá khoản tiền và show do file tạo ra, trả lại giá cũ.
 * Giữ lại show đã được ghi thêm tiền, lương hoặc album sau đó, và mọi thứ thuộc tháng đã khoá sổ.
 */
export async function undoOldShows(fileId: string): Promise<{ shows: number; transactions: number; kept: string[] }> {
  const db = await getDb();
  return db.transaction(async (trx) => {
    const tx = trx as unknown as Tx;
    const prefix = keyPrefix(fileId);
    const locked = (await readSetting<BooksSetting>(tx, "books"))?.lockedThrough ?? "";
    const isLocked = (d: string | null) => Boolean(d && locked && d.slice(0, 7) <= locked);
    const kept: string[] = [];

    const made = await tx
      .select({ id: bookings.id, title: bookings.title, date: sql<string | null>`min(${tasks.dueDate})::text` })
      .from(bookings)
      .leftJoin(tasks, eq(tasks.bookingId, bookings.id))
      .where(like(bookings.legacyKey, `${prefix}%`))
      .groupBy(bookings.id);
    const mine = await tx.select().from(transactions).where(like(transactions.legacyKey, `${prefix}%`));
    const ids = made.map((b) => b.id);
    const touched = new Set<string>();
    if (ids.length) {
      const mineIds = new Set(mine.map((t) => t.id));
      const all = await tx.select({ id: transactions.id, bookingId: transactions.bookingId }).from(transactions).where(inArray(transactions.bookingId, ids));
      for (const t of all) if (!mineIds.has(t.id)) touched.add(t.bookingId!);
      for (const r of await tx.select({ b: payrolls.bookingId }).from(payrolls).where(inArray(payrolls.bookingId, ids))) touched.add(r.b!);
      for (const r of await tx.select({ b: albums.bookingId }).from(albums).where(inArray(albums.bookingId, ids))) touched.add(r.b!);
    }
    for (const t of mine) if (isLocked(t.occurredOn) && t.bookingId) touched.add(t.bookingId);
    const drop = made.filter((b) => {
      const keep = touched.has(b.id) || isLocked(b.date);
      if (keep) kept.push(b.title);
      return !keep;
    });
    const keepIds = new Set(made.filter((b) => !drop.includes(b)).map((b) => b.id));
    const dropTx = mine.filter((t) => !isLocked(t.occurredOn) && !(t.bookingId && keepIds.has(t.bookingId)));
    if (dropTx.length) await tx.delete(transactions).where(inArray(transactions.id, dropTx.map((t) => t.id)));
    if (drop.length) await tx.delete(bookings).where(inArray(bookings.id, drop.map((b) => b.id)));

    const log = (await readSetting<OldShowsLog>(tx, "oldShows")) ?? {};
    const entry = log[fileId];
    const lockedExisting = mine.filter((t) => isLocked(t.occurredOn) && t.bookingId && !ids.includes(t.bookingId)).map((t) => t.bookingId!);
    if (entry) {
      for (const [id, p] of Object.entries(entry.prices)) {
        if (lockedExisting.includes(id)) continue;
        await tx.update(bookings).set({ price: p.from }).where(and(eq(bookings.id, id), eq(bookings.price, p.to)));
        delete entry.prices[id];
      }
      if (lockedExisting.length) {
        const names = await tx.select({ title: bookings.title }).from(bookings).where(inArray(bookings.id, lockedExisting));
        kept.push(...names.map((x) => x.title));
      }
      if (!kept.length) delete log[fileId];
      await writeLog(tx, log);
    }
    return { shows: drop.length, transactions: dropTx.length, kept };
  });
}
