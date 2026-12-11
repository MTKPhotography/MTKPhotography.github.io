/** Tiện ích tiền và ngày giờ, dùng được cả ở server lẫn trình duyệt. */

const vnd = new Intl.NumberFormat("vi-VN");

/** 15000000 -> "15.000.000 ₫" */
export function formatVnd(n: number): string {
  return `${vnd.format(Math.round(n))} ₫`;
}

/** 15000000 -> "15.000.000" (dùng trong ô nhập) */
export function formatNumber(n: number): string {
  return n ? vnd.format(Math.round(n)) : "";
}

/** "15.000.000 ₫", "15tr", "15 triệu", "500k" -> số đồng. Không đọc được thì trả 0. */
export function parseMoney(input: string | number | null | undefined): number {
  if (typeof input === "number") return Number.isFinite(input) ? Math.max(0, Math.round(input)) : 0;
  if (!input) return 0;
  const s = input.toLowerCase().replace(/\s/g, "");
  const unit = /(tr|triệu|trieu)$/.test(s) ? 1_000_000 : /(k|nghìn|nghin|ngàn|ngan)$/.test(s) ? 1_000 : 1;
  if (unit > 1) {
    const num = Number(s.replace(/[^\d,.]/g, "").replace(",", "."));
    return Number.isFinite(num) ? Math.round(num * unit) : 0;
  }
  const digits = s.replace(/\D/g, "");
  return digits ? Number(digits) : 0;
}

const dtFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Ho_Chi_Minh",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** Thời điểm -> "11/12/2026 · 14:05" (giờ Việt Nam) */
export function formatDateTime(d: Date | string): string {
  const parts = Object.fromEntries(dtFmt.formatToParts(new Date(d)).map((p) => [p.type, p.value]));
  return `${parts.day}/${parts.month}/${parts.year} · ${parts.hour}:${parts.minute}`;
}

/** "2026-12-11" -> "11/12/2026" */
export function formatYmd(ymd: string | null | undefined): string {
  if (!ymd) return "";
  const [y, m, d] = ymd.split("-");
  return `${d}/${m}/${y}`;
}

/** Bỏ dấu tiếng Việt, chỉ giữ chữ, số, khoảng trắng (ngân hàng nhận nội dung không dấu). */
export function asciiText(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^A-Za-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Nội dung chuyển khoản: "TT MTK-2612-01 Nguyen Van A", tối đa 50 ký tự. */
export function transferNote(code: string, clientName: string): string {
  return asciiText(`TT ${code.replace(/-/g, "")} ${clientName}`).slice(0, 50).trim();
}
