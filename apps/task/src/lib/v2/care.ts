import "server-only";
import { and, desc, eq, gte, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { bookings, careLogs, clientContacts, clients, servicePackages, tasks } from "@/db/schema";
import { addDays, diffDays, todayYmd } from "@/lib/dates";
import { normalize } from "@/lib/text";
import type { CareWaveKind } from "@/lib/care-template";

/** Ngày mùng 1 Tết Âm lịch. */
export const TET_DATES: Record<number, string> = {
  2026: "2026-02-17",
  2027: "2027-02-06",
  2028: "2028-01-26",
  2029: "2029-02-13",
  2030: "2030-02-03",
  2031: "2031-01-23",
  2032: "2032-02-11",
  2033: "2033-01-31",
  2034: "2034-02-19",
  2035: "2035-02-08",
};
/** Đợt Tết bắt đầu trước Tết bao nhiêu ngày. */
export const TET_LEAD_DAYS = 45;
/** Đã liên hệ / bỏ qua trong bấy nhiêu ngày thì không nhắc lại. */
const QUIET_DAYS = 60;

const WEDDING_WORDS = ["cuoi", "pre-wedding", "prewedding", "pre wedding", "wedding", "phong su", "dinh hon", "an hoi", "bao hy", "bao hi", "hon phoi", "gia tien", "destination"];

export function looksLikeWedding(...names: (string | null | undefined)[]) {
  const n = normalize(names.filter(Boolean).join(" "));
  return WEDDING_WORDS.some((w) => n.includes(w));
}

/** Đợt Tết đang mở hôm nay (nếu có). */
export function activeTet(today: string): { year: number; date: string } | null {
  for (const [y, d] of Object.entries(TET_DATES)) {
    const left = diffDays(d, today);
    if (left >= 0 && left <= TET_LEAD_DAYS) return { year: Number(y), date: d };
  }
  return null;
}

/** Số tháng tròn từ a tới b (YYYY-MM-DD). */
export function monthsBetween(a: string, b: string) {
  const [ya, ma, da] = a.split("-").map(Number);
  const [yb, mb, db] = b.split("-").map(Number);
  return (yb - ya) * 12 + (mb - ma) - (db < da ? 1 : 0);
}

export type CareItem = {
  clientId: string;
  name: string;
  phone: string | null;
  email: string | null;
  kind: CareWaveKind;
  wave: string;
  label: string;
  /** Năm dùng cho {nam} trong mẫu (năm Tết) */
  year: number;
  lastDate: string;
  months: number;
  booking: { id: string; title: string };
};

/** Khách cưới cũ đến lúc chăm sóc lại. Khách của tiệm đối tác (kind = partner) không bao giờ nằm trong danh sách. */
export async function listCareDue(today = todayYmd()): Promise<CareItem[]> {
  const db = await getDb();
  const rows = await db
    .select({
      bookingId: bookings.id,
      title: bookings.title,
      packageName: bookings.packageName,
      pkgName: servicePackages.name,
      care: servicePackages.careFollowUp,
      clientId: bookings.clientId,
      kind: bookings.kind,
      date: sql<string>`max(${tasks.dueDate})`,
    })
    .from(bookings)
    .innerJoin(tasks, eq(tasks.bookingId, bookings.id))
    .leftJoin(servicePackages, eq(servicePackages.id, bookings.packageId))
    .where(and(isNotNull(bookings.clientId), isNull(bookings.cancelledAt), isNotNull(tasks.dueDate), sql`${tasks.status} <> 'cancelled'`))
    .groupBy(bookings.id, servicePackages.id);

  // Khách đang có lịch sắp tới: đang là khách, chưa cần chăm sóc lại.
  const busy = new Set(rows.filter((r) => r.date >= today).map((r) => r.clientId!));
  const last = new Map<string, (typeof rows)[number]>();
  for (const r of rows) {
    if (r.kind !== "studio" || r.date >= today || busy.has(r.clientId!)) continue;
    const ok = r.care === "yes" || (r.care !== "no" && looksLikeWedding(r.pkgName, r.packageName, r.title));
    if (!ok) continue;
    const cur = last.get(r.clientId!);
    if (!cur || r.date > cur.date) last.set(r.clientId!, r);
  }
  if (!last.size) return [];

  const ids = [...last.keys()];
  const [cs, contacts, logs] = await Promise.all([
    db.select().from(clients).where(and(inArray(clients.id, ids), eq(clients.status, "active"), eq(clients.careOptOut, false))),
    db.select().from(clientContacts).where(inArray(clientContacts.clientId, ids)),
    db.select().from(careLogs).where(inArray(careLogs.clientId, ids)),
  ]);
  const quietFrom = addDays(today, -QUIET_DAYS);
  const tet = activeTet(today);
  const out: CareItem[] = [];
  for (const c of cs) {
    const b = last.get(c.id)!;
    const mine = logs.filter((l) => l.clientId === c.id);
    if (mine.some((l) => l.createdAt.toISOString().slice(0, 10) >= quietFrom)) continue;
    const done = new Set(mine.map((l) => l.wave));
    const months = monthsBetween(b.date, today);
    if (months < 6) continue;
    let pick: Pick<CareItem, "kind" | "wave" | "label" | "year"> | null = null;
    if (tet && !done.has(`tet-${tet.year}`)) pick = { kind: "tet", wave: `tet-${tet.year}`, label: `Tết ${tet.year}`, year: tet.year };
    else if (months >= 12 && months < 18 && !done.has(`12m:${b.bookingId}`)) pick = { kind: "m12", wave: `12m:${b.bookingId}`, label: "Kỷ niệm 1 năm", year: Number(today.slice(0, 4)) };
    else if (months < 12 && !done.has(`6m:${b.bookingId}`)) pick = { kind: "m6", wave: `6m:${b.bookingId}`, label: "Mốc 6 tháng", year: Number(today.slice(0, 4)) };
    if (!pick) continue;
    const cc = contacts.filter((x) => x.clientId === c.id).sort((x, y) => Number(y.isPrimary) - Number(x.isPrimary) || x.sortOrder - y.sortOrder);
    out.push({
      clientId: c.id,
      name: c.name,
      phone: cc.find((x) => x.phone)?.phone ?? null,
      email: cc.find((x) => x.email)?.email ?? null,
      ...pick,
      lastDate: b.date,
      months,
      booking: { id: b.bookingId, title: b.title },
    });
  }
  return out.sort((a, b) => b.lastDate.localeCompare(a.lastDate));
}

/** Lượt liên hệ gần đây (để xem lại / hoàn tác). */
export async function recentCareLogs(limit = 20) {
  const db = await getDb();
  return db
    .select({ id: careLogs.id, wave: careLogs.wave, result: careLogs.result, note: careLogs.note, actor: careLogs.actor, createdAt: careLogs.createdAt, clientId: careLogs.clientId, name: clients.name })
    .from(careLogs)
    .innerJoin(clients, eq(clients.id, careLogs.clientId))
    .where(gte(careLogs.createdAt, new Date(Date.now() - 180 * 86_400_000)))
    .orderBy(desc(careLogs.createdAt))
    .limit(limit);
}
