// Tìm ảnh theo tên file trong thư mục src/assets/uploads (nơi trang quản trị lưu ảnh).
// Nhờ vậy ảnh luôn được nén và đổi kích thước tự động khi dựng website.
const files = import.meta.glob<{ default: ImageMetadata }>("/src/assets/uploads/*.{jpg,jpeg,png,webp,avif,JPG,JPEG,PNG}", { eager: true });
const byName = new Map<string, ImageMetadata>();
for (const [path, mod] of Object.entries(files)) {
  byName.set(path.split("/").pop()!.toLowerCase(), mod.default);
}
export function img(path?: string | null): ImageMetadata | null {
  if (!path) return null;
  return byName.get(path.split("/").pop()!.toLowerCase()) ?? null;
}
export function mustImg(path: string): ImageMetadata {
  const found = img(path);
  if (!found) throw new Error(`Không tìm thấy ảnh: ${path} (hãy kiểm tra thư mục src/assets/uploads)`);
  return found;
}

/** Ảnh đầu tiên tìm thấy trong danh sách; ảnh lỗi (chưa tải lên) thì bỏ qua và ghi cảnh báo. */
export function firstImg(...paths: (string | null | undefined)[]): ImageMetadata | null {
  for (const p of paths) {
    const found = img(p);
    if (found) return found;
    if (p) console.warn(`Bỏ qua ảnh không tìm thấy: ${p}`);
  }
  return null;
}

/** Các ảnh trong album, bỏ qua ảnh lỗi để một ảnh hỏng không làm hỏng cả website. */
export function albumImages(paths: string[]): ImageMetadata[] {
  return paths.flatMap((p) => {
    const found = img(p);
    if (!found) console.warn(`Bỏ qua ảnh không tìm thấy: ${p}`);
    return found ? [found] : [];
  });
}

/** Ảnh bìa album; thiếu ảnh bìa thì dùng ảnh đầu tiên của album. */
export function albumCover(data: { cover: string; images: string[] }): ImageMetadata {
  const found = firstImg(data.cover, ...data.images);
  if (!found) throw new Error(`Album không có ảnh nào dùng được (ảnh bìa: ${data.cover})`);
  return found;
}

const fileName = (p: string) => p.split("/").pop()!.toLowerCase();

/** Bỏ ảnh trùng; khi byName bật thì xếp theo tên file, hiểu đúng số (MTK00167 trước MTK09758). */
export function orderPaths(paths: string[], byName = true): string[] {
  const seen = new Set<string>();
  const unique = paths.filter((p) => {
    const k = fileName(p);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return byName ? unique.sort((a, b) => fileName(a).localeCompare(fileName(b), "vi", { numeric: true })) : unique;
}
