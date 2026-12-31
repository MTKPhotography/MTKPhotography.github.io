/**
 * Danh sách album đang mở, lấy từ MTK Manager lúc build website, để mỗi album có một trang riêng
 * /xem-anh/MTK-XXXXXX/ với tên album + ảnh bìa (Messenger, Zalo đọc khi gửi link).
 *
 * Cần 2 biến môi trường lúc build (GitHub Actions lấy từ Secrets):
 *   MTK_CRM_URL      vd. https://crm.mtkphotography.io.vn (bỏ trống thì dùng taskUrl trong site.json)
 *   MTK_CRON_SECRET  trùng với CRON_SECRET trên Vercel
 * Thiếu secret hoặc MTK Manager lỗi thì trả danh sách rỗng: website vẫn build, chỉ không có trang riêng.
 */
import path from "node:path";
import sharp from "sharp";
import site from "../data/site.json";

export type AlbumPreview = {
  code: string;
  title: string;
  description: string;
  locked: boolean;
  coverId: string | null;
  coverUrl: string | null;
};

type Result = { hash: string; albums: AlbumPreview[] };

const CODE_RE = /^MTK-[A-Z0-9]{4,12}$/;
let cached: Promise<Result> | null = null;

async function load(): Promise<Result> {
  const secret = process.env.MTK_CRON_SECRET || "";
  const base = (process.env.MTK_CRM_URL || site.taskUrl || "").replace(/\/$/, "");
  if (!secret || !base) {
    console.warn("[xem-anh] Chưa có MTK_CRON_SECRET / MTK_CRM_URL: bỏ qua trang riêng từng album.");
    return { hash: "", albums: [] };
  }
  try {
    const res = await fetch(`${base}/api/cron/album-previews`, {
      headers: { Authorization: `Bearer ${secret}` },
      signal: AbortSignal.timeout(90_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as Result;
    const albums = (data.albums || []).filter((a) => a && CODE_RE.test(a.code));
    console.log(`[xem-anh] ${albums.length} album có trang riêng.`);
    return { hash: String(data.hash || ""), albums };
  } catch (e) {
    console.warn("[xem-anh] Không lấy được danh sách album từ MTK Manager:", (e as Error).message);
    return { hash: "", albums: [] };
  }
}

/** Gọi MTK Manager một lần cho cả lần build. */
export function albumPreviews(): Promise<Result> {
  cached ??= load();
  return cached;
}

/** Cỡ ảnh xem trước khi gửi link (Messenger, Zalo, Facebook). */
export const OG_W = 1200, OG_H = 630;

let studio: Promise<Buffer> | null = null;
/** Ảnh chung của studio (nền tối + logo): cho album có mã PIN, trang xem ảnh chung, hoặc khi tải ảnh bìa lỗi. */
export function studioImage(): Promise<Buffer> {
  studio ??= (async () => {
    const logo = await sharp(path.resolve(process.cwd(), "src/assets/uploads/logo-light.png"))
      .resize({ height: 150, width: 760, fit: "inside" })
      .toBuffer();
    return sharp({ create: { width: OG_W, height: OG_H, channels: 3, background: "#100f0e" } })
      .composite([{ input: logo, gravity: "center" }])
      .jpeg({ quality: 85, mozjpeg: true })
      .toBuffer();
  })();
  return studio;
}
