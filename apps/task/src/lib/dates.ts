/** Mọi ngày giờ trong app tính theo giờ Việt Nam. */
export const APP_TZ = "Asia/Ho_Chi_Minh";
/** Việt Nam không đổi giờ theo mùa: luôn UTC+7. */
export const APP_OFFSET = "+07:00";

const ymdFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: APP_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const hmFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: APP_TZ,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** YYYY-MM-DD của một thời điểm, theo giờ Việt Nam. */
export function toYmd(d: Date): string {
  return ymdFmt.format(d);
}

/** HH:MM của một thời điểm, theo giờ Việt Nam. */
export function toHm(d: Date): string {
  return hmFmt.format(d);
}

export function todayYmd(): string {
  return toYmd(new Date());
}

/** Cộng ngày cho chuỗi YYYY-MM-DD (tính toán thuần lịch, không lệch múi giờ). */
export function addDays(ymd: string, days: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/** Thứ trong tuần của YYYY-MM-DD: 0 = Chủ nhật ... 6 = Thứ bảy. */
export function weekday(ymd: string): number {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Thứ hai đầu tuần chứa ngày này. */
export function startOfWeek(ymd: string): string {
  const wd = weekday(ymd);
  return addDays(ymd, wd === 0 ? -6 : 1 - wd);
}

export function diffDays(a: string, b: string): number {
  const [ya, ma, da] = a.split("-").map(Number);
  const [yb, mb, db] = b.split("-").map(Number);
  const pa = Date.UTC(ya, ma - 1, da);
  const pb = Date.UTC(yb, mb - 1, db);
  return Math.round((pa - pb) / 86_400_000);
}

const WEEKDAYS_SHORT = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const WEEKDAYS_LONG = ["Chủ nhật", "Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy"];

export function weekdayShort(ymd: string) {
  return WEEKDAYS_SHORT[weekday(ymd)];
}
export function weekdayLong(ymd: string) {
  return WEEKDAYS_LONG[weekday(ymd)];
}

/** "10/12" hoặc "10/12/2027" nếu khác năm hiện tại. */
export function shortDate(ymd: string, today = todayYmd()): string {
  const [y, m, d] = ymd.split("-");
  const base = `${Number(d)}/${Number(m)}`;
  return y === today.slice(0, 4) ? base : `${base}/${y}`;
}

/** Nhãn thân thiện: Hôm nay, Ngày mai, Hôm qua, T4 10/12... */
export function friendlyDate(ymd: string, today = todayYmd()): string {
  const diff = diffDays(ymd, today);
  if (diff === 0) return "Hôm nay";
  if (diff === 1) return "Ngày mai";
  if (diff === -1) return "Hôm qua";
  return `${weekdayShort(ymd)} ${shortDate(ymd, today)}`;
}

/** Ghép ngày + giờ VN thành Date (UTC). */
export function vnDateTime(ymd: string, hm: string): Date {
  return new Date(`${ymd}T${hm}:00${APP_OFFSET}`);
}

export function isValidYmd(s: unknown): s is string {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
}

export function isValidHm(s: unknown): s is string {
  return typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
}

export const MONTH_NAMES = [
  "Tháng 1", "Tháng 2", "Tháng 3", "Tháng 4", "Tháng 5", "Tháng 6",
  "Tháng 7", "Tháng 8", "Tháng 9", "Tháng 10", "Tháng 11", "Tháng 12",
];
