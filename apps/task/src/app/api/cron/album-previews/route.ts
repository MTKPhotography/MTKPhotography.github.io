import { createHash } from "node:crypto";
import { asc } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db";
import { albums, type Album } from "@/db/schema";
import { isAlbumOpen } from "@/lib/album";
import { shortPriceCode } from "@/lib/price-link";
import { listPriceLists, priceListDescription, priceListTitle } from "@/lib/price-lists";
import { listPhotos, photoUrl, type DrivePhoto } from "@/lib/drive-photos";

/**
 * Website gọi lúc build (và GitHub Actions gọi mỗi 15 phút) để tạo trang riêng cho từng album:
 * /xem-anh/MTK-XXXXXX/ có sẵn tên album + ảnh bìa, để gửi link qua Messenger/Zalo hiện đẹp.
 * Kèm danh sách báo giá (tên + đuôi link, không có giá tiền) để tạo trang /gia/... cũng có khung xem trước.
 * Chỉ trả khi có Authorization: Bearer CRON_SECRET.
 */
export const maxDuration = 60;

/** Ảnh bìa: cùng quy tắc với trang xem ảnh (file "cover"/"bia", không có thì ảnh ngang đầu tiên). */
function pickCover(photos: DrivePhoto[]) {
  return photos.find((p) => /^(cover|bia|anh-bia)\b/i.test(p.name)) ?? photos.find((p) => p.w && p.h && p.w / p.h >= 1.2) ?? photos[0] ?? null;
}

const EYEBROW: Record<string, string> = {
  cuoi: "Album ngày cưới",
  prewedding: "Album Pre-wedding",
  "gia-dinh": "Album gia đình",
  "su-kien": "Album sự kiện",
};
const fmtYmd = (s: string | null) => {
  const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s ?? "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
};

async function preview(a: Album, key: string | undefined) {
  const description = [EYEBROW[a.category] ?? "Album ảnh", fmtYmd(a.shootDate)].filter(Boolean).join(" · ");
  const base = { code: a.code, title: a.title, description, locked: Boolean(a.pin), coverId: null as string | null, coverUrl: null as string | null };
  if (a.pin || !key) return base; // album có PIN: không đưa ảnh bìa ra ngoài
  try {
    const photos = await listPhotos(a.driveFolderId, key);
    const c = pickCover(photos);
    if (!c) return base;
    return {
      ...base,
      // giống Google Photos: số ảnh đứng đầu dòng mô tả
      description: [`${photos.length} ảnh`, description].join(" · "),
      coverId: c.id,
      coverUrl: photoUrl(c, 1600),
    };
  } catch {
    return base;
  }
}

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const db = await getDb();
  const rows = (await db.select().from(albums).orderBy(asc(albums.createdAt))).filter(isAlbumOpen);
  const key = process.env.GOOGLE_API_KEY;
  const out: Awaited<ReturnType<typeof preview>>[] = [];
  for (let i = 0; i < rows.length; i += 6) out.push(...(await Promise.all(rows.slice(i, i + 6).map((a) => preview(a, key)))));
  const lists = await listPriceLists();
  const slugs = lists.map((p) => p.slug);
  const prices = lists.map((p) => ({ code: shortPriceCode(p.slug, slugs), slug: p.slug, title: priceListTitle(p), description: priceListDescription(p) }));
  // Mã tóm tắt: đổi khi có album, báo giá mới/đổi tên/đổi ảnh bìa → website build lại. Không chứa link ảnh (link Drive đổi theo thời gian).
  const hash = createHash("sha256")
    .update(JSON.stringify([out.map((a) => [a.code, a.title, a.description, a.locked, a.coverId]), prices]))
    .digest("hex")
    .slice(0, 16);
  return NextResponse.json({ hash, albums: out, prices }, { headers: { "Cache-Control": "no-store" } });
}
