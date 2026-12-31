import "server-only";
import { asc, inArray, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { getDb } from "@/db";
import { priceLists, type PriceList } from "@/db/schema";
import { asciiText } from "@/lib/money";
import { slugCandidates } from "@/lib/price-link";

/** "Tiệc báo hỷ" -> "tiec-bao-hy" (dùng làm đuôi link gửi khách). */
export function slugify(s: string): string {
  return asciiText(s).toLowerCase().replace(/\s+/g, "-").slice(0, 60) || "bang-gia";
}

export async function listPriceLists(): Promise<PriceList[]> {
  const db = await getDb();
  return db.select().from(priceLists).orderBy(asc(priceLists.sortOrder), asc(priceLists.id));
}

export async function getPriceList(id: number): Promise<PriceList | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  const db = await getDb();
  const [row] = await db.select().from(priceLists).where(eq(priceLists.id, id));
  return row ?? null;
}

/** Nhận cả đuôi đầy đủ (bao-gia-2027) lẫn đuôi ngắn (2027). Trùng đúng chữ thì ưu tiên. */
export async function getPriceListBySlug(slug: string): Promise<PriceList | null> {
  const db = await getDb();
  const rows = await db.select().from(priceLists).where(inArray(priceLists.slug, slugCandidates(slug)));
  return rows.find((r) => r.slug === slug) ?? rows[0] ?? null;
}

/** Đuôi link chưa ai dùng: "dinh-hon", "dinh-hon-2"... (bỏ qua chính bảng giá đang sửa). */
export async function uniqueSlug(base: string, exceptId?: number): Promise<string> {
  const db = await getDb();
  const rows = await db.select({ id: priceLists.id, slug: priceLists.slug }).from(priceLists);
  const taken = new Set(rows.filter((r) => r.id !== exceptId).map((r) => r.slug));
  const root = slugify(base);
  let slug = root;
  for (let i = 2; taken.has(slug); i++) slug = `${root}-${i}`;
  return slug;
}

/** Địa chỉ MTK Manager đang chạy (vd: https://crm.mtkphotography.io.vn), lấy từ yêu cầu hiện tại. */
export async function crmOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "crm.mtkphotography.io.vn";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** Tiêu đề hiện khi gửi link, dùng cho cả trang của app lẫn trang /gia/ trên website. */
export function priceListTitle(row: Pick<PriceList, "name" | "sheet">) {
  return `${row.sheet ? "" : "Bảng giá "}${row.name} · MTK Fotography`;
}
export function priceListDescription(row: Pick<PriceList, "intro"> | null) {
  return row?.intro?.slice(0, 160) || "Bảng giá dịch vụ chụp ảnh của MTK Fotography.";
}
