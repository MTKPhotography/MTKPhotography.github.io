import { createHash } from "node:crypto";
import { asc } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db";
import { albums, type Album } from "@/db/schema";
import { isAlbumOpen } from "@/lib/album";

/**
 * Website gọi lúc build (và GitHub Actions gọi mỗi 15 phút) để tạo trang riêng cho từng album:
 * /xem-anh/MTK-XXXXXX/ có sẵn tên album + ảnh bìa, để gửi link qua Messenger/Zalo hiện đẹp.
 * Chỉ trả khi có Authorization: Bearer CRON_SECRET.
 */
export const maxDuration = 60;

const DRIVE = "https://www.googleapis.com/drive/v3/files";
type DriveFile = { id: string; name: string; mimeType: string; thumbnailLink?: string; imageMediaMetadata?: { width?: number; height?: number; rotation?: number } };
type Photo = { id: string; name: string; group: string; w?: number; h?: number; thumb: string | null };

/** Đọc ảnh trong thư mục (kể cả thư mục con), giống trang xem ảnh. */
async function listPhotos(folderId: string, key: string): Promise<Photo[]> {
  const out: Photo[] = [];
  const queue = [{ id: folderId, group: "" }];
  const seen = new Set<string>();
  while (queue.length) {
    const { id, group } = queue.shift()!;
    if (seen.has(id)) continue;
    seen.add(id);
    let token = "";
    do {
      const q = encodeURIComponent(`'${id}' in parents and trashed=false`);
      const url =
        `${DRIVE}?q=${q}&key=${encodeURIComponent(key)}&pageSize=1000&orderBy=name` +
        `&fields=nextPageToken,files(id,name,mimeType,thumbnailLink,imageMediaMetadata(width,height,rotation))` +
        `&supportsAllDrives=true&includeItemsFromAllDrives=true` +
        (token ? `&pageToken=${encodeURIComponent(token)}` : "");
      // Mã Google API của studio chỉ cho phép gọi từ website, nên gửi kèm địa chỉ website (Referer)
      const res = await fetch(url, { cache: "no-store", headers: { Referer: SITE_REFERER } });
      if (!res.ok) throw new Error(`drive ${res.status}`);
      const j = (await res.json()) as { files?: DriveFile[]; nextPageToken?: string };
      for (const f of j.files ?? []) {
        if (f.mimeType === "application/vnd.google-apps.folder") queue.push({ id: f.id, group: group || f.name });
        else if (f.mimeType.startsWith("image/")) {
          const m = f.imageMediaMetadata ?? {};
          let [w, h] = [m.width, m.height];
          if (m.rotation === 1 || m.rotation === 3) [w, h] = [h, w];
          out.push({ id: f.id, name: f.name, group, w, h, thumb: f.thumbnailLink ? f.thumbnailLink.replace(/=s\d+[^/]*$/, "") : null });
        }
      }
      token = j.nextPageToken ?? "";
    } while (token);
  }
  const coll = new Intl.Collator("vi", { numeric: true, sensitivity: "base" });
  return out.sort((a, b) => coll.compare(a.group, b.group) || coll.compare(a.name, b.name));
}

const SITE_REFERER = `${(process.env.SITE_ORIGINS ?? "https://mtkphotography.io.vn").split(",")[0].trim().replace(/\/$/, "")}/`;

/** Ảnh bìa: cùng quy tắc với trang xem ảnh (file "cover"/"bia", không có thì ảnh ngang đầu tiên). */
function pickCover(photos: Photo[]) {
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
      coverUrl: c.thumb ? `${c.thumb}=s1600` : `https://drive.google.com/thumbnail?id=${encodeURIComponent(c.id)}&sz=w1600`,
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
  // Mã tóm tắt: đổi khi có album mới/đổi tên/đổi ảnh bìa → website build lại. Không chứa link ảnh (link Drive đổi theo thời gian).
  const hash = createHash("sha256")
    .update(JSON.stringify(out.map((a) => [a.code, a.title, a.description, a.locked, a.coverId])))
    .digest("hex")
    .slice(0, 16);
  return NextResponse.json({ hash, albums: out }, { headers: { "Cache-Control": "no-store" } });
}
