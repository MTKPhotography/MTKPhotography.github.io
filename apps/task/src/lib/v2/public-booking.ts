import "server-only";
import { and, asc, eq, gte, isNotNull, isNull, lte, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { addOns, availability, bookings, people, servicePackages, tasks, timeOff } from "@/db/schema";
import { addDays, isValidYmd, todayYmd } from "@/lib/dates";

/** Thông tin công khai cho form đặt lịch trên website: chỉ gói bật "Hiện trên trang đặt lịch". */
export async function publicBookingOptions() {
  const db = await getDb();
  const [pkgs, extras, [{ n: availRows }]] = await Promise.all([
    db
      .select()
      .from(servicePackages)
      .where(and(eq(servicePackages.active, true), eq(servicePackages.showOnBooking, true)))
      .orderBy(asc(servicePackages.sortOrder), asc(servicePackages.id)),
    db.select().from(addOns).where(eq(addOns.active, true)).orderBy(asc(addOns.sortOrder), asc(addOns.id)),
    db.select({ n: sql<number>`count(*)::int` }).from(availability).where(eq(availability.enabled, true)),
  ]);
  const today = todayYmd();
  return {
    /** false = studio chưa nhập Lịch làm việc: khách chỉ chọn ngày, studio gọi lại chốt giờ */
    hasSchedule: Number(availRows) > 0,
    packages: pkgs.map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description ?? "",
      price: p.defaultPrice,
      duration: p.durationMinutes,
      picksTime: p.customerPicksTime && Number(availRows) > 0,
      minDate: addDays(today, Math.max(0, p.minNoticeDays)),
      maxDate: addDays(today, Math.max(p.minNoticeDays, p.maxAdvanceDays)),
      addOns: extras
        .filter((x) => p.addOnIds.includes(x.id))
        .map((x) => ({ id: x.id, name: x.name, description: x.description ?? "", price: x.price, maxQty: x.maxQty, unit: x.unit })),
    })),
  };
}

const toMin = (hm: string) => {
  const [h, m] = hm.split(":").map(Number);
  return h * 60 + (m || 0);
};
const toHm = (n: number) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;

/**
 * Các giờ bắt đầu còn trống của một gói trong một ngày (bước 30 phút).
 * Một giờ còn trống khi số người rảnh (theo Lịch làm việc, không nghỉ, không vướng buổi khác)
 * nhiều hơn số buổi chưa giao người đang trùng giờ đó.
 */
export async function freeSlots(packageId: number, date: string): Promise<string[] | null> {
  if (!isValidYmd(date)) return null;
  const db = await getDb();
  const [pkg] = await db
    .select()
    .from(servicePackages)
    .where(and(eq(servicePackages.id, packageId), eq(servicePackages.active, true), eq(servicePackages.showOnBooking, true)));
  if (!pkg) return null;
  const today = todayYmd();
  if (date < addDays(today, Math.max(0, pkg.minNoticeDays)) || date > addDays(today, Math.max(pkg.minNoticeDays, pkg.maxAdvanceDays))) return [];
  const wd = ((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;
  const [rules, off, busy] = await Promise.all([
    db
      .select({ personId: availability.personId, start: availability.start, end: availability.end })
      .from(availability)
      .innerJoin(people, eq(people.id, availability.personId))
      .where(and(eq(availability.weekday, wd), eq(availability.enabled, true), eq(people.active, true))),
    db.select({ personId: timeOff.personId }).from(timeOff).where(and(lte(timeOff.fromDate, date), gte(timeOff.toDate, date))),
    db
      .select({ time: tasks.dueTime, duration: tasks.durationMinutes, assigneeId: bookings.assigneeId })
      .from(tasks)
      .innerJoin(bookings, eq(bookings.id, tasks.bookingId))
      .where(and(isNotNull(tasks.dueDate), eq(tasks.dueDate, date), isNull(bookings.cancelledAt), sql`${tasks.status} <> 'cancelled'`)),
  ]);
  const offSet = new Set(off.map((o) => o.personId));
  const dur = Math.max(15, pkg.durationMinutes);
  const overlaps = (b: (typeof busy)[number], a0: number, a1: number) => {
    if (!b.time) return true; // buổi không có giờ: coi như bận cả ngày
    const b0 = toMin(b.time);
    return b0 < a1 && b0 + (b.duration ?? 60) > a0;
  };
  const people_ = rules.filter((r) => !offSet.has(r.personId));
  const earliest = Math.min(...people_.map((r) => toMin(r.start)));
  const latest = Math.max(...people_.map((r) => toMin(r.end)));
  // Hôm nay: chỉ nhận giờ sau hiện tại 2 tiếng
  const nowVn = new Date(Date.now() + 7 * 3600_000);
  const minStart = date === today ? nowVn.getUTCHours() * 60 + nowVn.getUTCMinutes() + 120 : 0;
  const out: string[] = [];
  for (let a0 = Math.ceil(earliest / 30) * 30; a0 + dur <= latest; a0 += 30) {
    if (a0 < minStart) continue;
    const a1 = a0 + dur;
    const free = people_.filter(
      (r) => toMin(r.start) <= a0 && toMin(r.end) >= a1 && !busy.some((b) => b.assigneeId === r.personId && overlaps(b, a0, a1)),
    ).length;
    const unassigned = busy.filter((b) => !b.assigneeId && overlaps(b, a0, a1)).length;
    if (free > unassigned) out.push(toHm(a0));
  }
  return out;
}
