import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { settings } from "@/db/schema";

export type GoogleTokens = {
  refreshToken: string;
  accessToken?: string;
  /** epoch ms */
  expiresAt?: number;
  email?: string;
};

export type CalendarSettings = {
  /** Lịch để đồng bộ. Mặc định "primary". */
  calendarId: string;
  calendarName?: string;
  enabled: boolean;
};

export type SyncState = {
  /** ISO: lần lấy sự kiện thành công gần nhất (dùng cho updatedMin). */
  lastPullAt?: string;
  lastResult?: string;
  lastError?: string;
};

type SettingMap = {
  google: GoogleTokens;
  calendar: CalendarSettings;
  sync: SyncState;
};

export async function getSetting<K extends keyof SettingMap>(key: K): Promise<SettingMap[K] | null> {
  const db = await getDb();
  const rows = await db.select().from(settings).where(eq(settings.key, key)).limit(1);
  return (rows[0]?.value as SettingMap[K]) ?? null;
}

export async function setSetting<K extends keyof SettingMap>(key: K, value: SettingMap[K]) {
  const db = await getDb();
  await db
    .insert(settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: settings.key, set: { value } });
}

export async function deleteSetting(key: keyof SettingMap) {
  const db = await getDb();
  await db.delete(settings).where(eq(settings.key, key));
}

export async function getCalendarSettings(): Promise<CalendarSettings> {
  return (await getSetting("calendar")) ?? { calendarId: "primary", enabled: true };
}
