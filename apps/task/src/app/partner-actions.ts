"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAccess } from "@/lib/v2/access";
import { isValidYmd } from "@/lib/dates";
import { parseMoney } from "@/lib/money";
import { addPartnerItem, createPartner, deletePartner, deletePartnerItem, updatePartner } from "@/lib/partners";

async function flash(message: string) {
  const store = await cookies();
  store.set("mtk_flash", encodeURIComponent(message), { path: "/", maxAge: 30 });
}

const str = (max: number) =>
  z
    .union([z.string(), z.null()])
    .optional()
    .transform((s) => (s ?? "").trim().slice(0, max));

const PartnerSchema = z.object({
  id: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
  shopName: str(120).pipe(z.string().min(1, "Nhập tên tiệm / đối tác")),
  contactName: str(120),
  phone: str(40),
  collabType: str(120),
  rateTraditional: z.union([z.string(), z.null()]).optional().transform((v) => parseMoney(v ?? "")),
  rateReportage: z.union([z.string(), z.null()]).optional().transform((v) => parseMoney(v ?? "")),
  terms: str(500),
  notes: str(2000),
});

export type PartnerFormState = { error?: string } | null;

export async function savePartnerAction(_prev: PartnerFormState, fd: FormData): Promise<PartnerFormState> {
  await requireAccess({ staff: true });
  const parsed = PartnerSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dữ liệu chưa hợp lệ" };
  const { id, ...v } = parsed.data;
  let target = id;
  if (id) {
    await updatePartner(id, v);
    await flash("Đã lưu thông tin đối tác");
  } else {
    target = await createPartner(v);
    await flash(`Đã thêm đối tác ${v.shopName}`);
  }
  revalidatePath("/", "layout");
  redirect(`/doi-tac/${target}`);
}

export async function deletePartnerAction(fd: FormData) {
  await requireAccess({ staff: true });
  const id = String(fd.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  await deletePartner(id);
  await flash("Đã xoá đối tác");
  revalidatePath("/", "layout");
  redirect("/doi-tac");
}

const ItemSchema = z.object({
  partnerId: z.string().uuid(),
  itemType: z.enum(["shoot", "extra"]),
  description: str(300).pipe(z.string().min(1, "Nhập nội dung")),
  amount: z.string().transform((v) => parseMoney(v)).pipe(z.number().int().positive("Nhập số tiền")),
  workDate: z
    .string()
    .optional()
    .transform((v) => (isValidYmd(v) ? v : null)),
});

export async function addPartnerItemAction(_prev: PartnerFormState, fd: FormData): Promise<PartnerFormState> {
  await requireAccess({ staff: true });
  const parsed = ItemSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dữ liệu chưa hợp lệ" };
  await addPartnerItem(parsed.data);
  await flash(parsed.data.itemType === "shoot" ? "Đã thêm công chụp" : "Đã thêm phụ phí");
  revalidatePath("/", "layout");
  return null;
}

export async function deletePartnerItemAction(fd: FormData) {
  await requireAccess({ staff: true });
  const id = Number(fd.get("id"));
  if (!id) return;
  await deletePartnerItem(id);
  await flash("Đã xoá dòng");
  revalidatePath("/", "layout");
}
