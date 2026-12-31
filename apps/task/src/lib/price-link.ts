/**
 * Link báo giá gửi khách nằm trên website: mtkphotography.io.vn/gia/2027/
 * Trang đó có sẵn tên + logo nên gửi qua Messenger, Zalo sẽ hiện khung xem trước, rồi tự mở /bang-gia/... của app.
 * Đuôi link bỏ chữ "bao-gia-" ở đầu cho ngắn, trừ khi đuôi ngắn trùng với một báo giá khác.
 */
const PREFIX = "bao-gia-";

export function shortPriceCode(slug: string, allSlugs: string[]): string {
  const short = slug.startsWith(PREFIX) ? slug.slice(PREFIX.length) : slug;
  return short && (short === slug || !allSlugs.includes(short)) ? short : slug;
}

export function priceLink(site: string, slug: string, allSlugs: string[]): string {
  return `${site}/gia/${shortPriceCode(slug, allSlugs)}/`;
}

/** Đuôi link khách mở có thể là đuôi đầy đủ hoặc đuôi ngắn: thử lần lượt. */
export const slugCandidates = (code: string) => [code, PREFIX + code];
