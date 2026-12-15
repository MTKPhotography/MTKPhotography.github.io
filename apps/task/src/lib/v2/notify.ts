import "server-only";
import { and, desc, eq, isNull, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { activityLog, notifications } from "@/db/schema";
import { getSetting } from "@/lib/settings";
import type { Access } from "./access";

export const NOTIFY_TYPES = {
  booking_request: "Khách gửi yêu cầu đặt lịch",
  album_selected: "Khách gửi ảnh đã chọn",
  assigned: "Được giao buổi chụp",
  reminder: "Nhắc lịch chụp (trước 24 giờ và 2 giờ)",
  payroll: "Lương",
} as const;
export type NotifyType = keyof typeof NOTIFY_TYPES;

/** Tạo thông báo trong CRM (nếu loại này đang bật). personId trống = gửi Chủ / Quản trị. */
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
