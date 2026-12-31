"use server";

import { and, eq, isNotNull } from "drizzle-orm";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db";
import { requireAccess } from "@/lib/v2/access";
import { priceLists, type PriceSheet } from "@/db/schema";
import { slugify, uniqueSlug } from "@/lib/price-lists";

async function flash(message: string) {
  const store = await cookies();
  store.set("mtk_flash", encodeURIComponent(message), { path: "/", maxAge: 30 });
}

const str = z.string().optional().default("").transform((s) => s.trim());

const PackageSchema = z.object({
  name: str,
  price: str,
  items: z.array(z.string()).default([]).transform((a) => a.map((s) => s.trim()).filter(Boolean)),
  note: str,
  featured: z.boolean().optional().default(false),
});

const PriceListSchema = z.object({
  id: z.number().int().positive(),
  name: str.pipe(z.string().min(1, "Nhập tên bảng giá")),
  slug: str,
  intro: str,
  packages: z.array(PackageSchema).max(30),
  notes: str,
  published: z.boolean(),
});

export type PriceListActionResult = { error?: string };

export async function savePriceListAction(raw: unknown): Promise<PriceListActionResult> {
  await requireAccess({ staff: true });
  const parsed = PriceListSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dữ liệu chưa hợp lệ" };
  const v = parsed.data;
  const packages = v.packages
    .filter((p) => p.name || p.price || p.items.length)
    .map((p) => ({ name: p.name, price: p.price, items: p.items, ...(p.note ? { note: p.note } : {}), ...(p.featured ? { featured: true } : {}) }));
  if (packages.some((p) => !p.name)) return { error: "Gói nào cũng cần có tên" };
  const slug = await uniqueSlug(slugify(v.slug || v.name), v.id);
  const db = await getDb();
  const updated = await db
    .update(priceLists)
    .set({ name: v.name, slug, intro: v.intro, packages, notes: v.notes, published: v.published, updatedAt: new Date() })
    .where(eq(priceLists.id, v.id))
    .returning({ id: priceLists.id });
  if (!updated.length) return { error: "Không tìm thấy bảng giá này" };
  await flash(`Đã lưu bảng giá ${v.name}`);
  revalidatePath("/", "layout");
  redirect("/bao-gia");
}

const lineList = z.array(z.string().max(2000)).max(100).transform((a) => a.map((s) => s.trim()).filter(Boolean));
const BlockSchema = z.object({ name: str, price: str, sub: str, tag: str, items: lineList });
const SheetSchema = z.object({
  id: z.number().int().positive(),
  name: str.pipe(z.string().min(1, "Nhập tên bảng giá")),
  slug: str,
  intro: str,
  sheet: z.object({
    brand: str,
    heading: str,
    sections: z
      .array(z.object({ kind: z.enum(["packages", "fees", "terms"]), title: str, note: str, blocks: z.array(BlockSchema).max(30) }))
      .max(30),
  }),
});

export type SavedSheet = { name: string; slug: string; intro: string; sheet: PriceSheet };

/** Lưu bảng giá dạng trang. Ô để trống được bỏ đi; trả lại bản đã lưu để trang sửa hiện đúng như khách thấy. */
export async function savePriceSheetAction(raw: unknown): Promise<{ error: string } | { saved: SavedSheet }> {
  await requireAccess({ staff: true });
  const parsed = SheetSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dữ liệu chưa hợp lệ" };
  const v = parsed.data;
  const sections = v.sheet.sections
    .map((s) => ({ ...s, blocks: s.blocks.filter((b) => b.name || b.price || b.items.length) }))
    .filter((s) => s.title || s.blocks.length);
  if (sections.some((s) => s.kind === "packages" && s.blocks.some((b) => !b.name))) return { error: "Gói nào cũng cần có tên" };
  const saved: SavedSheet = {
    name: v.name,
    slug: await uniqueSlug(slugify(v.slug || v.name), v.id),
    intro: v.intro,
    sheet: { ...v.sheet, sections },
  };
  const db = await getDb();
  const updated = await db
    .update(priceLists)
    .set({ ...saved, updatedAt: new Date() })
    .where(and(eq(priceLists.id, v.id), isNotNull(priceLists.sheet)))
    .returning({ id: priceLists.id });
  if (!updated.length) return { error: "Không tìm thấy bảng giá này" };
  revalidatePath("/", "layout");
  return { saved };
}

export async function createPriceListAction(fd: FormData) {
  await requireAccess({ staff: true });
  const name = String(fd.get("name") ?? "").trim();
  if (!name) return;
  const db = await getDb();
  const all = await db.select({ id: priceLists.id }).from(priceLists);
  const [row] = await db
    .insert(priceLists)
    .values({ name, slug: await uniqueSlug(name), sortOrder: all.length })
    .returning({ id: priceLists.id });
  revalidatePath("/", "layout");
  redirect(`/bao-gia/${row.id}`);
}

export async function deletePriceListAction(fd: FormData) {
  await requireAccess({ staff: true });
  const id = Number(fd.get("id"));
  if (!id) return;
  const db = await getDb();
  await db.delete(priceLists).where(eq(priceLists.id, id));
  await flash("Đã xoá bảng giá");
  revalidatePath("/", "layout");
  redirect("/bao-gia");
}
