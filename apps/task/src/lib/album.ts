import { randomInt } from "node:crypto";
import type { Album, AlbumCategory } from "@/db/schema";

export const CATEGORY_LABEL: Record<AlbumCategory, string> = {
  cuoi: "Cưới / ăn hỏi",
  prewedding: "Pre-wedding",
  "gia-dinh": "Gia đình",
  "chan-dung": "Chân dung / cá nhân",
  "su-kien": "Sự kiện",
  khac: "Khác",
};

// Bỏ 0/O, 1/I/L để khách gõ không nhầm.
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

/** Mã album gửi khách, vd: MTK-7KQ4XP (~887 triệu khả năng, khó đoán). */
export function newAlbumCode() {
  let s = "";
  for (let i = 0; i < 6; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return `MTK-${s}`;
}

/** Chuẩn hoá mã khách gõ: chữ hoa, bỏ khoảng trắng; "mtk7kq4xp" -> "MTK-7KQ4XP". */
export function normalizeCode(raw: string) {
  const s = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!s) return "";
  return s.startsWith("MTK") ? `MTK-${s.slice(3)}` : s;
}

/** Lấy ID thư mục từ link Google Drive (hoặc chính ID nếu dán ID). */
export function parseDriveFolderId(input: string): string | null {
  const v = input.trim();
  const m = v.match(/\/folders\/([\w-]{10,})/) ?? v.match(/[?&]id=([\w-]{10,})/);
  if (m) return m[1];
  return /^[\w-]{10,}$/.test(v) ? v : null;
}

export function albumExpiresAt(a: Pick<Album, "createdAt" | "keepDays">) {
  return new Date(a.createdAt.getTime() + a.keepDays * 86_400_000);
}

export function isAlbumOpen(a: Pick<Album, "createdAt" | "keepDays" | "active">) {
  return a.active && albumExpiresAt(a).getTime() > Date.now();
}

/**
 * Địa chỉ trang xem ảnh trên website để gửi khách: /xem-anh/MTK-XXXXXX/
 * Trang này có sẵn tên album + ảnh bìa nên gửi qua Messenger, Zalo sẽ hiện khung xem trước.
 * Website tạo trang này khoảng 15–20 phút sau khi có album mới; trước đó link vẫn mở được ảnh
 * (website tự chuyển sang /xem-anh/?k=MTK-XXXXXX), chỉ chưa có ảnh bìa. Link cũ dạng ?k= vẫn dùng được.
 */
export function albumLink(code: string) {
  const site = (process.env.SITE_ORIGINS ?? "https://mtkphotography.io.vn").split(",")[0].trim().replace(/\/$/, "");
  return `${site}/xem-anh/${encodeURIComponent(code)}/`;
}

/** Link dạng cũ /xem-anh/?k=MTK-XXXXXX: luôn mở được, nhưng khung xem trước chỉ có logo studio. */
export function albumLinkLegacy(code: string) {
  const site = (process.env.SITE_ORIGINS ?? "https://mtkphotography.io.vn").split(",")[0].trim().replace(/\/$/, "");
  return `${site}/xem-anh/?k=${encodeURIComponent(code)}`;
}

/** Website đã có trang riêng (có ảnh bìa) cho album này chưa. "unknown" khi không kiểm tra được. */
export async function albumPageStatus(code: string): Promise<"ready" | "pending" | "unknown"> {
  try {
    const res = await fetch(albumLink(code), { method: "HEAD", cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(2500) });
    if (res.status === 200) return "ready";
    if (res.status === 404) return "pending";
    return "unknown";
  } catch {
    return "unknown";
  }
}

/** Danh sách tên ảnh (bỏ đuôi) cách nhau dấu phẩy: dán vào Lightroom → Library Filter → Text → Filename → Contains. */
export function lightroomList(files: string[]) {
  return files.map((f) => f.replace(/\.[^.]+$/, "")).join(",");
}
