import { getCollection, type CollectionEntry } from "astro:content";

/** "Trung Hiếu & Phương Thảo" → "trung-hieu-phuong-thao" */
export const toSlug = (t: string) =>
  t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

export type Album = CollectionEntry<"albums"> & { slug: string };

/**
 * Tất cả album, mới nhất trước. Link (slug) lấy theo TÊN album, không theo tên file,
 * nên đổi tên album trong trang quản trị thì link đổi theo.
 * Trùng tên, hoặc trùng với tên file của album khác, thì dùng tên file.
 */
export async function getAlbums(): Promise<Album[]> {
  const albums = (await getCollection("albums")).sort((a, b) => +b.data.date - +a.data.date);
  const count = new Map<string, number>();
  for (const a of albums) { const s = toSlug(a.data.title); count.set(s, (count.get(s) ?? 0) + 1); }
  const ids = new Set(albums.map((a) => a.id));
  return albums.map((a) => {
    const s = toSlug(a.data.title);
    const ok = s && count.get(s) === 1 && (s === a.id || !ids.has(s));
    return { ...a, slug: ok ? s : a.id };
  });
}
