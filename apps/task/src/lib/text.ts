/** Tìm số điện thoại Việt Nam đầu tiên trong đoạn văn bản. */
export function extractPhone(text: string | null | undefined): string | null {
  if (!text) return null;
  const m = text.match(/(?:\+?84|0)(?:[\s.-]?\d){9,10}/);
  if (!m) return null;
  let digits = m[0].replace(/[^\d+]/g, "");
  if (digits.startsWith("+84")) digits = "0" + digits.slice(3);
  else if (digits.startsWith("84") && digits.length === 11) digits = "0" + digits.slice(2);
  return digits;
}

/** Chỉ giữ số, dùng cho link tel: và Zalo. */
export function phoneDigits(phone: string): string {
  let d = phone.replace(/[^\d+]/g, "");
  if (d.startsWith("+84")) d = "0" + d.slice(3);
  return d;
}

/** 0933281455 -> 0933 281 455 */
export function formatPhone(phone: string): string {
  const d = phoneDigits(phone);
  if (d.length === 10) return `${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7)}`;
  return phone;
}

export function normalize(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d");
}

const GROUP_KEYWORDS: [string[], string][] = [
  [["pre wedding", "prewedding", "pre-wedding", "ngoai canh"], "Pre-wedding"],
  [["ky yeu"], "Kỷ yếu"],
  [["cuoi", "wedding", "le gia tien", "phong su"], "Chụp cưới"],
  [["su kien", "event", "hoi nghi", "khai truong", "sinh nhat"], "Sự kiện"],
  [["hau ky", "chinh sua", "edit", "retouch", "blend"], "Hậu kỳ"],
  [["giao anh", "giao album", "in anh", "tra anh", "gui anh"], "Giao ảnh"],
];

/** Đoán nhóm việc từ tiêu đề/mô tả (dùng cho sự kiện lấy từ Google Calendar). */
export function guessGroupId(
  text: string,
  groups: { id: number; name: string }[],
): number | null {
  const t = normalize(text);
  // Ưu tiên khớp đúng tên nhóm người dùng đặt.
  for (const g of groups) {
    if (t.includes(normalize(g.name))) return g.id;
  }
  for (const [keys, name] of GROUP_KEYWORDS) {
    if (keys.some((k) => t.includes(k))) {
      const g = groups.find((x) => normalize(x.name) === normalize(name));
      if (g) return g.id;
    }
  }
  return null;
}

/** Tìm id theo tên (không phân biệt hoa thường, dấu). */
export function matchByName<T extends { id: number; name: string }>(name: string | null | undefined, items: T[]) {
  if (!name) return null;
  const n = normalize(name.trim());
  if (!n) return null;
  return (
    items.find((i) => normalize(i.name) === n) ??
    items.find((i) => normalize(i.name).includes(n) || n.includes(normalize(i.name))) ??
    null
  );
}

export function mapsUrl(address: string) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}

export function zaloUrl(phone: string) {
  return `https://zalo.me/${phoneDigits(phone)}`;
}
