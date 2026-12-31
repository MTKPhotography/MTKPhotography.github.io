import "server-only";
import type { UiPrefs } from "./ui-prefs";
import type { ContractSetting } from "./contract-template";
import type { CareTemplate } from "./care-template";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { settings } from "@/db/schema";

export type GoogleTokens = {
  refreshToken: string;
  accessToken?: string;
  /** epoch ms */
  expiresAt?: number;
  email?: string;
  /** Đã cho phép gửi email bằng Gmail (quyền gmail.send) */
  canSendMail?: boolean;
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

/** Tài khoản Admin đăng nhập bằng mật khẩu (song song với Google). */
export type AdminLogin = { username: string; hash: string; updatedAt: string };
/** Đếm số lần nhập sai để tạm khoá khi bị dò mật khẩu. */
export type LoginFails = { count: number; since: number };

/** Tài khoản nhận tiền, dùng để tạo mã VietQR. */
export type BankSetting = { bin: string; accountNo: string; accountName: string };

/** Khoá sổ: không ghi / sửa / huỷ khoản tiền từ tháng này trở về trước. YYYY-MM */
export type BooksSetting = { lockedThrough?: string };
/** Nhiều tài khoản nhận VietQR, một tài khoản mặc định. */
export type BankAccount = BankSetting & { id: string; isDefault: boolean };
/** Thuế VAT: rate (%), included = giá đã gồm VAT, taxCode in trên hoá đơn */
export type TaxSetting = { rate: number; included: boolean; taxCode?: string };
export type StudioSetting = { name: string; address?: string; phone?: string; logo?: string };
/** Bật/tắt từng loại thông báo trong MTK Manager */
export type NotifyPrefs = Record<string, boolean>;

/** Các lần nhập lịch cũ từ file: mã file → giá cũ của show có sẵn đã được sửa giá, để hoàn tác được. */
export type OldShowsLog = Record<string, { title: string; at: string; by: string; prices: Record<string, { from: number; to: number }> }>;

type SettingMap = {
  oldShows: OldShowsLog;
  books: BooksSetting;
  banks: BankAccount[];
  tax: TaxSetting;
  studio: StudioSetting;
  contract: Partial<ContractSetting>;
  care: Partial<CareTemplate>;
  notify: NotifyPrefs;
  convertV2: { done: boolean; at: string };
  convertV2Report: unknown;
  bank: BankSetting;
  admin: AdminLogin;
  loginFails: LoginFails;
  google: GoogleTokens;
  calendar: CalendarSettings;
  sync: SyncState;
  ui: UiPrefs;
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
