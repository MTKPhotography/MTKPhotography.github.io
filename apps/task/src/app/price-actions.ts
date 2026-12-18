"use server";

import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db";
import { requireAccess } from "@/lib/v2/access";
import { priceLists } from "@/db/schema";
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
