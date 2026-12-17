/**
 * Ảnh xem trước khi gửi link album: /xem-anh/MTK-XXXXXX/cover.jpg (1200×630, cỡ Messenger/Zalo/Facebook dùng).
 * Tạo lúc build từ ảnh bìa trên Google Drive. Album có mã PIN, hoặc tải ảnh lỗi, thì dùng ảnh chung của studio
 * (nền tối + logo), để người chưa có mã không thấy ảnh của khách.
 */
import type { APIRoute } from "astro";
import sharp from "sharp";
import { albumPreviews, studioImage, OG_W as W, OG_H as H, type AlbumPreview } from "../../../lib/album-previews";

export async function getStaticPaths() {
  const { albums } = await albumPreviews();
  return albums.map((a) => ({ params: { code: a.code }, props: { album: a } }));
}

async function coverImage(a: AlbumPreview): Promise<Buffer | null> {
  if (a.locked || !a.coverUrl) return null;
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(a.coverUrl, { headers: { Referer: "https://mtkphotography.io.vn/" }, signal: AbortSignal.timeout(30_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      return await sharp(buf)
        .rotate() // xoay theo EXIF
        .resize(W, H, { fit: "cover", position: sharp.strategy.attention })
        .jpeg({ quality: 85, mozjpeg: true, chromaSubsampling: "4:4:4" })
        .toBuffer();
    } catch (e) {
      if (i === 2) console.warn(`[xem-anh] ${a.code}: không tải được ảnh bìa (${(e as Error).message}), dùng ảnh chung.`);
      else await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
    }
  }
  return null;
}

export const GET: APIRoute = async ({ props }) => {
  const album = (props as { album: AlbumPreview }).album;
  const body = (await coverImage(album)) ?? (await studioImage());
  return new Response(new Uint8Array(body), { headers: { "Content-Type": "image/jpeg" } });
};
