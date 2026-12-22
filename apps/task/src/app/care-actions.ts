"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db";
import { careLogs, clients } from "@/db/schema";
import { CARE_DEFAULTS } from "@/lib/care-template";
import { GmailNotAllowedError, GoogleNotConnectedError, sendGmail } from "@/lib/google";
import { getSetting, setSetting } from "@/lib/settings";
import { requireAccess } from "@/lib/v2/access";
import { logActivity } from "@/lib/v2/notify";

const uuid = z.string().uuid();
const wave = z.string().regex(/^(tet-\d{4}|(6m|12m):[0-9a-f-]{36})$/);
const PATH = "/khach-hang";

async function clientName(id: string) {
  const db = await getDb();
  const [c] = await db.select({ name: clients.name }).from(clients).where(eq(clients.id, id));
  return c?.name ?? null;
}

async function log(clientId: string, w: string, result: "contacted" | "skipped", note: string | null, actor: string) {
  const db = await getDb();
  await db
    .insert(careLogs)
    .values({ clientId, wave: w, result, note, actor })
    .onConflictDoUpdate({ target: [careLogs.clientId, careLogs.wave], set: { result, note, actor, createdAt: new Date() } });
}

/** Ghi "Đã nhắn" hoặc "Bỏ qua đợt này". */
export async function markCareAction(clientId: string, w: string, result: "contacted" | "skipped", note?: string): Promise<{ error?: string }> {
  const a = await requireAccess({ staff: true });
  if (!uuid.safeParse(clientId).success || !wave.safeParse(w).success) return { error: "Dữ liệu chưa đúng" };
  const name = await clientName(clientId);
  if (!name) return { error: "Không tìm thấy khách" };
  await log(clientId, w, result, note?.slice(0, 300) || null, a.name);
  await logActivity(a.name, result === "contacted" ? "Chăm sóc lại khách" : "Bỏ qua chăm sóc", name, `${PATH}?xem=${clientId}`);
  revalidatePath("/", "layout");
  return {};
}

export async function undoCareAction(id: number) {
  await requireAccess({ staff: true });
  const db = await getDb();
  await db.delete(careLogs).where(eq(careLogs.id, id));
  revalidatePath("/", "layout");
}

export async function setCareOptOutAction(clientId: string, optOut: boolean) {
  const a = await requireAccess({ staff: true });
  if (!uuid.safeParse(clientId).success) return;
  const db = await getDb();
  const [c] = await db.update(clients).set({ careOptOut: optOut }).where(eq(clients.id, clientId)).returning({ name: clients.name });
  if (c) await logActivity(a.name, optOut ? "Tắt chăm sóc lại" : "Bật chăm sóc lại", c.name, `${PATH}?xem=${clientId}`);
  revalidatePath("/", "layout");
}

export async function saveCareTemplateAction(fd: FormData) {
  const a = await requireAccess({ staff: true });
  const value: Record<string, string> = {};
  for (const k of Object.keys(CARE_DEFAULTS) as (keyof typeof CARE_DEFAULTS)[]) {
    const t = String(fd.get(k) ?? "").trim().slice(0, k.endsWith("Subject") ? 200 : 3000);
    if (t && t !== CARE_DEFAULTS[k]) value[k] = t;
  }
  await setSetting("care", value);
  await logActivity(a.name, "Sửa mẫu tin chăm sóc", "Khách hàng", `${PATH}?muc=cham-soc`);
  revalidatePath("/", "layout");
}

/** Gửi email chăm sóc qua Gmail đã kết nối, rồi ghi "Đã nhắn". */
export async function sendCareEmailAction(clientId: string, w: string, to: string, subject: string, text: string): Promise<{ error?: string }> {
  const a = await requireAccess({ staff: true });
  if (!uuid.safeParse(clientId).success || !wave.safeParse(w).success) return { error: "Dữ liệu chưa đúng" };
  if (!z.string().email().safeParse(to.trim()).success) return { error: "Email của khách chưa đúng" };
  if (!subject.trim() || !text.trim()) return { error: "Nhập tiêu đề và nội dung thư" };
  const name = await clientName(clientId);
  if (!name) return { error: "Không tìm thấy khách" };
  const studio = await getSetting("studio");
  const sign = [studio?.name || "MTK Fotography", studio?.phone && `ĐT/Zalo: ${studio.phone}`, studio?.address].filter(Boolean).join("\n");
  try {
    await sendGmail({ to: to.trim(), subject: subject.trim().slice(0, 200), text: `${text.trim().slice(0, 5000)}\n\n--\n${sign}`, fromName: studio?.name || "MTK Fotography" });
  } catch (e) {
    if (e instanceof GmailNotAllowedError) return { error: e.message };
    if (e instanceof GoogleNotConnectedError) return { error: "Chưa kết nối Google. Vào Cài đặt › Tài khoản để kết nối, rồi bấm \"Cho phép gửi email\"." };
    console.error("[care-email]", e);
    return { error: "Gmail chưa gửi được thư, bạn thử lại sau ít phút nhé." };
  }
  await log(clientId, w, "contacted", `Email tới ${to.trim()}`, a.name);
  await logActivity(a.name, "Gửi email chăm sóc", name, `${PATH}?xem=${clientId}`);
  revalidatePath("/", "layout");
  return {};
}

