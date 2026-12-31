import "server-only";
import { and, desc, eq, gte, inArray, isNotNull, isNull, lte, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { activityLog, bookings, notifications, tasks } from "@/db/schema";
import { addDays, startOfWeek, todayYmd } from "@/lib/dates";
import { getSetting } from "@/lib/settings";
import type { Access } from "./access";

export const NOTIFY_TYPES = {
  booking_request: "Khách gửi yêu cầu đặt lịch",
  album_selected: "Khách gửi ảnh đã chọn",
  assigned: "Được giao buổi chụp",
  reminder: "Nhắc lịch chụp (trước 24 giờ và 2 giờ)",
  payroll: "Lương",
  care: "Nhắc chăm sóc lại khách cưới cũ (mỗi tuần)",
} as const;
export type NotifyType = keyof typeof NOTIFY_TYPES;

/** Tạo thông báo trong MTK Manager (nếu loại này đang bật). personId trống = gửi Chủ / Quản trị. */
export async function notify(type: NotifyType, title: string, href?: string | null, personId?: number | null) {
  const prefs = (await getSetting("notify")) ?? {};
  if (prefs[type] === false) return;
  const db = await getDb();
  await db.insert(notifications).values({ type, title, href: href ?? null, personId: personId ?? null });
}

const mine = (a: Access) => (a.staff ? or(isNull(notifications.personId), a.personId ? eq(notifications.personId, a.personId) : undefined) : eq(notifications.personId, a.personId ?? -1));

export async function unreadCount(a: Access) {
  const db = await getDb();
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(notifications).where(and(isNull(notifications.readAt), mine(a)));
  return Number(r?.n ?? 0);
}

export async function listNotifications(a: Access) {
  const db = await getDb();
  return db.select().from(notifications).where(mine(a)).orderBy(desc(notifications.createdAt)).limit(100);
}

export async function markAllRead(a: Access) {
  const db = await getDb();
  await db.update(notifications).set({ readAt: new Date() }).where(and(isNull(notifications.readAt), mine(a)));
}

/** Ghi nhật ký hoạt động (ai làm gì). */
export async function logActivity(actor: string, action: string, detail?: string | null, href?: string | null) {
  const db = await getDb();
  await db.insert(activityLog).values({ actor, action, detail: detail ?? null, href: href ?? null });
}

let lastReminderRun = 0;

/**
 * Tạo thông báo nhắc lịch chụp: trước 24 giờ và trước 2 giờ. Gửi Chủ/Quản trị và người phụ trách.
 * Gọi khi mở MTK Manager; mỗi máy chủ chạy tối đa 5 phút/lần. Không tạo trùng (so theo đường dẫn + người nhận).
 */
export async function runReminders() {
  const nowMs = Date.now();
  if (nowMs - lastReminderRun < 5 * 60_000) return;
  lastReminderRun = nowMs;
  const prefs = (await getSetting("notify")) ?? {};
  if (prefs.reminder === false) return;
  const db = await getDb();
  const today = todayYmd();
  const rows = await db
    .select({ id: tasks.id, date: tasks.dueDate, time: tasks.dueTime, bookingId: bookings.id, title: bookings.title, assigneeId: bookings.assigneeId })
    .from(tasks)
    .innerJoin(bookings, eq(bookings.id, tasks.bookingId))
    .where(and(isNotNull(tasks.dueDate), gte(tasks.dueDate, today), lte(tasks.dueDate, addDays(today, 1)), isNull(bookings.cancelledAt), sql`${tasks.status} <> 'cancelled'`));
  const wanted: { personId: number | null; title: string; href: string }[] = [];
  for (const r of rows) {
    const start = Date.parse(`${r.date}T${(r.time ?? "08:00").slice(0, 5)}:00+07:00`);
    const left = start - nowMs;
    if (!(left > 0 && left <= 24 * 3600_000)) continue;
    const win = left <= 2 * 3600_000 ? 2 : 24;
    const when = `${(r.time ?? "").slice(0, 5) || "cả ngày"} ${r.date!.slice(8, 10)}/${r.date!.slice(5, 7)}`;
    const title = win === 2 ? `Sắp chụp (còn dưới 2 giờ): ${r.title} · ${when}` : `Nhắc lịch chụp ngày mai: ${r.title} · ${when}`;
    const href = `/lich-chup/${r.bookingId}?nhac=${r.id.slice(0, 8)}-${win}`;
    wanted.push({ personId: null, title, href });
    if (r.assigneeId) wanted.push({ personId: r.assigneeId, title, href });
  }
  if (!wanted.length) return;
  const have = await db
    .select({ href: notifications.href, personId: notifications.personId })
    .from(notifications)
    .where(and(eq(notifications.type, "reminder"), inArray(notifications.href, [...new Set(wanted.map((w) => w.href))])));
  const seen = new Set(have.map((h) => `${h.href}|${h.personId ?? ""}`));
  const fresh = wanted.filter((w) => !seen.has(`${w.href}|${w.personId ?? ""}`));
  if (fresh.length) await db.insert(notifications).values(fresh.map((w) => ({ type: "reminder", ...w })));
}

let lastCareRun = 0;

/** Mỗi tuần một thông báo: có bao nhiêu khách cưới cũ nên chăm sóc lại. Mỗi máy chủ chạy tối đa 1 giờ/lần. */
export async function runCareReminders() {
  const nowMs = Date.now();
  if (nowMs - lastCareRun < 3600_000) return;
  lastCareRun = nowMs;
  const prefs = (await getSetting("notify")) ?? {};
  if (prefs.care === false) return;
  const { listCareDue } = await import("./care");
  const due = await listCareDue();
  if (!due.length) return;
  const today = todayYmd();
  const week = startOfWeek(today);
  const href = `/khach-hang?muc=cham-soc&tuan=${week}`;
  const db = await getDb();
  const [have] = await db.select({ id: notifications.id }).from(notifications).where(and(eq(notifications.type, "care"), eq(notifications.href, href))).limit(1);
  if (have) return;
  const tet = due.filter((d) => d.kind === "tet").length;
  const title = `Có ${due.length} khách cưới cũ nên chăm sóc lại${tet ? ` (${tet} khách mời chụp gia đình dịp Tết)` : ""}`;
  await db.insert(notifications).values({ type: "care", title, href, personId: null });
}
