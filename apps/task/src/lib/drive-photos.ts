import "server-only";

/** Đọc danh sách ảnh trong thư mục Google Drive của album (thư mục đã chia sẻ "Bất kỳ ai có đường liên kết"). */

const DRIVE = "https://www.googleapis.com/drive/v3/files";
const SITE_REFERER = `${(process.env.SITE_ORIGINS ?? "https://mtkphotography.io.vn").split(",")[0].trim().replace(/\/$/, "")}/`;

type DriveFile = { id: string; name: string; mimeType: string; thumbnailLink?: string; imageMediaMetadata?: { width?: number; height?: number; rotation?: number } };
export type DrivePhoto = { id: string; name: string; group: string; w?: number; h?: number; thumb: string | null };

/** Đọc ảnh trong thư mục (kể cả thư mục con), giống trang xem ảnh. */
export async function listPhotos(folderId: string, key: string, signal?: AbortSignal): Promise<DrivePhoto[]> {
  const out: DrivePhoto[] = [];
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
      const res = await fetch(url, { cache: "no-store", headers: { Referer: SITE_REFERER }, signal });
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

/** Link hình của một ảnh trên Drive, cạnh dài tối đa `size` px. */
export function photoUrl(p: Pick<DrivePhoto, "id" | "thumb">, size: number) {
  return p.thumb ? `${p.thumb}=s${size}` : `https://drive.google.com/thumbnail?id=${encodeURIComponent(p.id)}&sz=w${size}`;
}

/** Hình của các ảnh khách đã chọn, tra theo tên file. `dup`: album có nhiều ảnh cùng tên này. */
export type PickThumb = { small: string; large: string; dup: boolean };

/** Không đọc được Drive (hoặc quá lâu) thì trả về null, trang vẫn dùng được với tên file. */
export async function pickThumbs(folderId: string, files: string[]): Promise<Record<string, PickThumb> | null> {
  const key = process.env.GOOGLE_API_KEY;
  if (!key || !files.length) return null;
  try {
    const want = new Set(files);
    const out: Record<string, PickThumb> = {};
    for (const p of await listPhotos(folderId, key, AbortSignal.timeout(15_000))) {
      if (!want.has(p.name)) continue;
      if (Object.hasOwn(out, p.name)) out[p.name].dup = true;
      else out[p.name] = { small: photoUrl(p, 480), large: photoUrl(p, 1600), dup: false };
    }
    return out;
  } catch {
    return null;
  }
}
