"use server";

import { and, eq, inArray, notInArray } from "drizzle-orm";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db";
import { ITEM_TYPES, itemPhotos, items, rentalItems, rentals, transactions } from "@/db/schema";
import { parseMoney } from "@/lib/money";
import { requireAccess } from "@/lib/v2/access";
import { saveClient } from "@/lib/v2/clients";
import { addExpense, addIncome } from "@/lib/v2/ledger";
import { logActivity } from "@/lib/v2/notify";
import { newRentalCode, rentalMoney, reservedQty, vnLocal } from "@/lib/v2/stock";

async function flash(msg: string) {
  const store = await cookies();
  store.set("mtk_flash", encodeURIComponent(msg), { path: "/", maxAge: 30 });
}
const done = async (msg: string) => {
  revalidatePath("/", "layout");
  await flash(msg);
};

// ---------------- Món đồ ----------------

const PHOTO = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/;
const ItemSchema = z.object({
  id: z.number().int().nullable(),
  name: z.string().trim().min(1, "Nhập tên món đồ").max(120),
  code: z.string().trim().max(40),
  type: z.enum(ITEM_TYPES),
  description: z.string().max(2000),
  quantity: z.number().int().min(0).max(10000),
  rentable: z.boolean(),
  rentPrice: z.number().int().min(0).max(1_000_000_000),
  keepPhotoIds: z.array(z.number().int()).max(6),
  newPhotos: z.array(z.string().max(400_000).regex(PHOTO, "Ảnh không hợp lệ")).max(6),
});
export type ItemPayload = z.infer<typeof ItemSchema>;

export async function saveItemAction(payload: ItemPayload): Promise<{ error?: string; id?: number }> {
  const a = await requireAccess({ staff: true });
  const parsed = ItemSchema.safeParse(payload);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dữ liệu chưa đúng" };
  const v = parsed.data;
  if (v.keepPhotoIds.length + v.newPhotos.length > 6) return { error: "Tối đa 6 ảnh mỗi món" };
  const db = await getDb();
  const values = { name: v.name, code: v.code || null, type: v.type, description: v.description.trim() || null, quantity: v.quantity, rentable: v.rentable, rentPrice: v.rentPrice };
  let id = v.id;
  if (id) await db.update(items).set(values).where(eq(items.id, id));
  else [{ id }] = await db.insert(items).values(values).returning({ id: items.id });
  await db.delete(itemPhotos).where(and(eq(itemPhotos.itemId, id!), v.keepPhotoIds.length ? notInArray(itemPhotos.id, v.keepPhotoIds) : undefined));
  for (const [i, url] of v.newPhotos.entries()) {
    const [, mime, data] = url.match(/^data:(image\/\w+);base64,(.*)$/)!;
    await db.insert(itemPhotos).values({ itemId: id!, mime, data, sortOrder: v.keepPhotoIds.length + i });
  }
  await logActivity(a.name, v.id ? "Sửa món đồ" : "Thêm món đồ", v.name, "/kho-do");
  await done(v.id ? "Đã lưu món đồ" : "Đã thêm món đồ");
  return { id: id! };
}

export async function deleteItemAction(id: number) {
  await requireAccess({ staff: true });
  const db = await getDb();
  // Ẩn thay vì xoá để đơn thuê cũ vẫn giữ tên món đồ
  await db.update(items).set({ active: false }).where(eq(items.id, id));
  await done("Đã xoá món đồ khỏi kho");
}

// ---------------- Đơn thuê ----------------

const RentalSchema = z.object({
  id: z.number().int().nullable(),
  pickupAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
  returnAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
  lines: z.array(z.object({ itemId: z.number().int(), qty: z.number().int().min(1).max(1000) })).min(1, "Chọn ít nhất một món đồ").max(50),
  clientId: z.string().uuid().nullable(),
  newClient: z.object({ name: z.string().trim().max(120), phone: z.string().max(30) }).nullable(),
  price: z.number().int().min(0).max(1_000_000_000),
  deposit: z.number().int().min(0).max(1_000_000_000),
  note: z.string().max(2000),
});
export type RentalPayload = z.infer<typeof RentalSchema>;

export async function saveRentalAction(payload: RentalPayload): Promise<{ error?: string; id?: number }> {
  const a = await requireAccess({ staff: true });
  const parsed = RentalSchema.safeParse(payload);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dữ liệu chưa đúng" };
  const v = parsed.data;
  const from = vnLocal(v.pickupAt);
  const to = vnLocal(v.returnAt);
  if (!(to > from)) return { error: "Ngày trả phải sau ngày nhận" };
  const db = await getDb();
  const stock = await db.select().from(items).where(inArray(items.id, v.lines.map((l) => l.itemId)));
  const busy = await reservedQty(from, to, v.id ?? undefined);
  for (const l of v.lines) {
    const it = stock.find((s) => s.id === l.itemId);
    if (!it) return { error: "Món đồ không còn trong kho" };
    const free = it.quantity - (busy.get(it.id) ?? 0);
    if (l.qty > free) return { error: `${it.name}: chỉ còn ${Math.max(0, free)} trong thời gian này` };
  }
  let clientId = v.clientId;
  if (!clientId && v.newClient?.name) clientId = await saveClient(null, v.newClient.name, [{ name: v.newClient.name, phone: v.newClient.phone || null, email: null, isPrimary: true }]);
  const values = { clientId, pickupAt: from, returnAt: to, price: v.price, deposit: v.deposit, note: v.note.trim() || null };
  let id = v.id;
  if (id) await db.update(rentals).set(values).where(eq(rentals.id, id));
  else [{ id }] = await db.insert(rentals).values({ ...values, code: newRentalCode() }).returning({ id: rentals.id });
  await db.delete(rentalItems).where(eq(rentalItems.rentalId, id!));
  await db.insert(rentalItems).values(v.lines.map((l) => ({ rentalId: id!, itemId: l.itemId, qty: l.qty })));
  await logActivity(a.name, v.id ? "Sửa đơn thuê" : "Tạo đơn thuê", null, `/kho-do/thue/${id}`);
  await done(v.id ? "Đã lưu đơn thuê" : "Đã tạo đơn thuê, đồ đã được giữ");
  return { id: id! };
}

export async function setRentalStatusAction(id: number, status: "booked" | "out" | "returned" | "cancelled") {
  const a = await requireAccess({ staff: true });
  const db = await getDb();
  await db.update(rentals).set({ status }).where(eq(rentals.id, id));
  const label = { booked: "Giữ đồ lại", out: "Đã giao đồ", returned: "Đã nhận lại đồ", cancelled: "Huỷ đơn thuê" }[status];
  await logActivity(a.name, label, null, `/kho-do/thue/${id}`);
  await done(label);
}

/** Thu tiền thuê / nhận cọc / hoàn cọc. */
export async function rentalMoneyAction(fd: FormData) {
  const a = await requireAccess({ staff: true });
  const id = Number(fd.get("id"));
  const what = String(fd.get("what"));
  const amount = parseMoney(String(fd.get("amount") ?? ""));
  if (!id || amount <= 0) return flash("Nhập số tiền");
  const db = await getDb();
  const [r] = await db.select().from(rentals).where(eq(rentals.id, id));
  if (!r) return;
  const method = fd.get("method") === "cash" ? "cash" : "transfer";
  if (what === "rent") {
    await addIncome({ amount, rentalId: id, clientId: r.clientId, source: "rental", method, note: `Tiền thuê ${r.code}` });
  } else if (what === "deposit") {
    // Gắn đơn thuê sau khi ghi, để tiền cọc không có hoá đơn
    const tx = await addIncome({ amount, rentalId: null, clientId: r.clientId, source: "deposit_hold", method, note: `Nhận cọc ${r.code}` });
    if (tx) await db.update(transactions).set({ rentalId: id }).where(eq(transactions.id, tx.id));
  } else if (what === "refund") {
    const held = (await rentalMoney([id])).get(id)?.held ?? 0;
    if (amount > held) return flash(`Đang giữ cọc ${held.toLocaleString("vi-VN")} ₫, không hoàn quá số này`);
    const tx = await addExpense({ amount, source: "deposit_hold", note: `Hoàn cọc ${r.code}` });
    if (tx) await db.update(transactions).set({ rentalId: id, kind: "payment" }).where(eq(transactions.id, tx.id));
    if (amount === held) await db.update(rentals).set({ depositReturnedAt: new Date() }).where(eq(rentals.id, id));
  } else return;
  await logActivity(a.name, what === "rent" ? "Thu tiền thuê" : what === "deposit" ? "Nhận cọc giữ đồ" : "Hoàn cọc", `${r.code} · ${amount.toLocaleString("vi-VN")} ₫`, `/kho-do/thue/${id}`);
  await done(what === "rent" ? "Đã thu tiền thuê và lập hoá đơn" : what === "deposit" ? "Đã ghi nhận cọc (không tính vào Đã thu)" : "Đã hoàn cọc");
}
