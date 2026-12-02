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
