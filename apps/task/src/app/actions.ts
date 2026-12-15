"use server";

import { and, eq, inArray, lt } from "drizzle-orm";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db";
import { requireAccess } from "@/lib/v2/access";
import { ALBUM_CATEGORIES, albums, bookings, PACKAGE_KIND_LABEL, PACKAGE_KINDS, partnerContracts, people, taskGroups, tasks, TASK_KINDS, TASK_STATUSES, type NewTask } from "@/db/schema";
import { newAlbumCode, parseDriveFolderId } from "@/lib/album";
import { checkDriveFolder } from "@/lib/drive";
import { endSession } from "@/lib/auth";
import { isValidHm, isValidYmd, todayYmd } from "@/lib/dates";
import { deleteSetting, getCalendarSettings, getSetting, setSetting } from "@/lib/settings";
import { pushTask, removeTaskEvent, syncCalendar } from "@/lib/sync";
import { GoogleNotConnectedError, listCalendars } from "@/lib/google";
import { parseMoney } from "@/lib/money";
import { cleanupTaskMoney, resolvePersonByName, syncTaskMoney } from "@/lib/task-money";

// ---------------- tiện ích ----------------

/** Thông báo ngắn hiển thị sau khi chuyển trang (đọc bởi <Flash />). */
async function flash(message: string) {
  const store = await cookies();
  store.set("mtk_flash", encodeURIComponent(message), { path: "/", maxAge: 30 });
}

const optText = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() ? v.trim() : null));

const optInt = z
  .string()
  .optional()
  .transform((v) => (v && /^\d+$/.test(v) ? Number(v) : null));

const optMoney = z
  .string()
  .optional()
  .transform((v) => (v ? parseMoney(v) : 0));

const TaskForm = z.object({
  title: optText,
  kind: z.enum(TASK_KINDS).default("studio"),
  partnerId: optText.refine((v) => v === null || /^[0-9a-f-]{36}$/i.test(v), "Đối tác không hợp lệ"),
  packageKind: z
    .string()
    .optional()
    .transform((v) => ((PACKAGE_KINDS as readonly string[]).includes(v ?? "") ? (v as (typeof PACKAGE_KINDS)[number]) : null)),
  price: optMoney,
  crewFee: optMoney,
  brideName: optText,
  bridePhone: optText,
  groomName: optText,
  groomPhone: optText,
  brideAddress: optText,
  groomAddress: optText,
  description: optText,
  groupId: optInt,
  assigneeId: optInt,
  dueDate: optText.refine((v) => v === null || isValidYmd(v), "Ngày không hợp lệ"),
  dueTime: optText.refine((v) => v === null || isValidHm(v), "Giờ không hợp lệ"),
  durationMinutes: optInt,
  customerName: optText,
  phone: optText,
  address: optText,
  status: z.enum(TASK_STATUSES).default("todo"),
  priority: z.enum(["normal", "high"]).default("normal"),
});

function formObject(fd: FormData) {
  const obj: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string") obj[k] = v;
  return obj;
}

function revalidateAll() {
  revalidatePath("/", "layout");
}

// ---------------- Công việc ----------------

export type SaveState = { error?: string } | undefined;

export async function saveTask(_prev: SaveState, fd: FormData): Promise<SaveState> {
  await requireAccess({ staff: true });
  const parsed = TaskForm.safeParse(formObject(fd));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dữ liệu chưa hợp lệ" };
  const data = parsed.data;
  const db = await getDb();

  let title = data.title;
  if (data.kind === "partner") {
    if (!data.partnerId) return { error: "Chọn đối tác (tiệm) cho show này" };
    if (!title) {
      const [p] = await db.select({ name: partnerContracts.shopName }).from(partnerContracts).where(eq(partnerContracts.id, data.partnerId));
      title = `${data.packageKind ? PACKAGE_KIND_LABEL[data.packageKind] : "Show"} – ${p?.name ?? "Đối tác"}`;
    }
  } else if (!title) {
    return { error: "Cần nhập tên công việc" };
  }
  // Người phụ trách gõ tay: tìm theo tên, chưa có thì thêm vào danh sách Thợ.
  const assigneeId = fd.has("assigneeName") ? await resolvePersonByName(String(fd.get("assigneeName") ?? "")) : data.assigneeId;

  // "Đã thanh toán": giữ nguyên ngày đã đánh dấu trước đó, chỉ ghi giờ mới khi vừa tích.
  const id = String(fd.get("id") ?? "");
  let paidAt: Date | null = null;
  if (fd.get("paid") === "on") {
    const [old] = id ? await db.select({ paidAt: tasks.paidAt }).from(tasks).where(eq(tasks.id, id)) : [];
    paidAt = old?.paidAt ?? new Date();
  }

  const values: Partial<NewTask> = {
    ...data,
    title,
    paidAt,
    assigneeId,
    partnerId: data.kind === "partner" ? data.partnerId : null,
    packageKind: data.kind === "partner" ? data.packageKind : null,
    dueTime: data.dueDate ? data.dueTime : null,
    updatedAt: new Date(),
  };

  let taskId: string;
  if (id) {
    const [row] = await db.update(tasks).set(values).where(eq(tasks.id, id)).returning({ id: tasks.id });
    if (!row) return { error: "Không tìm thấy công việc này" };
    taskId = row.id;
  } else {
    const source = fd.get("source") === "ai" ? "ai" : "manual";
    const [row] = await db
      .insert(tasks)
      .values({ ...(values as NewTask), source })
      .returning({ id: tasks.id });
    taskId = row.id;
  }

  await syncTaskMoney(taskId);
  const warning = await pushTask(taskId);
  await flash(warning ?? (id ? "Đã lưu thay đổi" : "Đã thêm công việc"));
  revalidateAll();
  const next = String(fd.get("next") || "");
  redirect(next.startsWith("/") ? next : "/viec");
}

/** Lưu một bản nháp do AI tạo ra (từ trang Nhập nhanh). */
export async function createFromDraft(draft: Record<string, string>): Promise<{ id?: string; error?: string; warning?: string }> {
  await requireAccess({ staff: true });
  const parsed = TaskForm.safeParse(draft);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dữ liệu chưa hợp lệ" };
  const { title, ...data } = parsed.data;
  if (!title) return { error: "Cần nhập tên công việc" };
  const db = await getDb();
  const [row] = await db
    .insert(tasks)
    .values({ ...data, title, kind: "studio", partnerId: null, dueTime: data.dueDate ? data.dueTime : null, source: "ai" })
    .returning({ id: tasks.id });
  const warning = await pushTask(row.id);
  revalidateAll();
  return { id: row.id, warning: warning ?? undefined };
}

export async function setTaskStatus(id: string, status: (typeof TASK_STATUSES)[number]) {
  await requireAccess({ staff: true });
  if (!TASK_STATUSES.includes(status)) return;
  const db = await getDb();
  await db.update(tasks).set({ status, updatedAt: new Date() }).where(eq(tasks.id, id));
  await syncTaskMoney(id);
  await pushTask(id);
  revalidateAll();
}

/** Bấm "Đã thanh toán" / bỏ đánh dấu trên một show: cộng hoặc bỏ khỏi doanh thu tháng. */
export async function setTaskPaid(id: string, paid: boolean) {
  await requireAccess({ staff: true });
  const db = await getDb();
  await db.update(tasks).set({ paidAt: paid ? new Date() : null, updatedAt: new Date() }).where(eq(tasks.id, id));
  await syncTaskMoney(id);
  await flash(paid ? "Đã ghi nhận thanh toán, cộng vào doanh thu tháng" : "Đã chuyển về Chưa thanh toán");
  revalidateAll();
}

/** Đánh dấu "Xong" mọi việc quá hạn còn mở (vd: buổi chụp cũ kéo về từ lịch). */
export async function markOverdueDone() {
  await requireAccess({ staff: true });
  const db = await getDb();
  const rows = await db
    .update(tasks)
    .set({ status: "done", updatedAt: new Date() })
    .where(and(lt(tasks.dueDate, todayYmd()), inArray(tasks.status, ["todo", "doing"])))
    .returning({ id: tasks.id });
  for (const r of rows) await syncTaskMoney(r.id);
  await flash(`Đã đánh dấu xong ${rows.length} việc quá hạn`);
  revalidateAll();
}

export async function deleteTask(id: string) {
  await requireAccess({ staff: true });
  const db = await getDb();
  await cleanupTaskMoney(id);
  const [row] = await db.delete(tasks).where(eq(tasks.id, id)).returning({ gcalEventId: tasks.gcalEventId });
  if (row) await removeTaskEvent(row.gcalEventId);
  await flash("Đã xoá công việc");
  revalidateAll();
  redirect("/viec");
}

// ---------------- Nhóm việc ----------------

export async function addGroup(fd: FormData) {
  await requireAccess({ staff: true });
  const name = String(fd.get("name") ?? "").trim();
  const color = String(fd.get("color") ?? "#7d6443");
  if (!name) return;
  const db = await getDb();
  const all = await db.select({ id: taskGroups.id }).from(taskGroups);
  await db.insert(taskGroups).values({ name, color, sortOrder: all.length });
  revalidateAll();
}

export async function updateGroup(fd: FormData) {
  await requireAccess({ staff: true });
  const id = Number(fd.get("id"));
  const name = String(fd.get("name") ?? "").trim();
  const color = String(fd.get("color") ?? "#7d6443");
  if (!id || !name) return;
  const db = await getDb();
  await db.update(taskGroups).set({ name, color }).where(eq(taskGroups.id, id));
  revalidateAll();
}

export async function deleteGroup(fd: FormData) {
  await requireAccess({ staff: true });
  const id = Number(fd.get("id"));
  const db = await getDb();
  await db.delete(taskGroups).where(eq(taskGroups.id, id));
  revalidateAll();
}

// ---------------- Người phụ trách ----------------

export async function addPerson(fd: FormData) {
  await requireAccess({ staff: true });
  const name = String(fd.get("name") ?? "").trim();
  if (!name) return;
  const db = await getDb();
  await db.insert(people).values({
    name,
    role: String(fd.get("role") ?? "").trim() || null,
    phone: String(fd.get("phone") ?? "").trim() || null,
  });
  revalidateAll();
}

export async function updatePerson(fd: FormData) {
  await requireAccess({ staff: true });
  const id = Number(fd.get("id"));
  const name = String(fd.get("name") ?? "").trim();
  if (!id || !name) return;
  const db = await getDb();
  await db
    .update(people)
    .set({
      name,
      role: String(fd.get("role") ?? "").trim() || null,
      phone: String(fd.get("phone") ?? "").trim() || null,
      active: fd.get("active") === "on",
    })
    .where(eq(people.id, id));
  revalidateAll();
}

export async function deletePerson(fd: FormData) {
  await requireAccess({ staff: true });
  const id = Number(fd.get("id"));
  const db = await getDb();
  await db.delete(people).where(eq(people.id, id));
  revalidateAll();
}

// ---------------- Google Calendar ----------------

export async function chooseCalendar(fd: FormData) {
  await requireAccess({ staff: true });
  const calendarId = String(fd.get("calendarId") ?? "primary");
  const current = await getCalendarSettings();
  let calendarName: string | undefined;
  try {
    calendarName = (await listCalendars()).find((c) => c.id === calendarId)?.summary;
  } catch {
    /* không sao, chỉ để hiển thị tên */
  }
  if (calendarId !== current.calendarId) {
    // Đổi lịch: bỏ liên kết cũ, lần đồng bộ tới sẽ tạo lại trên lịch mới.
    const db = await getDb();
    await db.update(tasks).set({ gcalEventId: null, gcalSyncedAt: null });
    await setSetting("sync", {});
  }
  await setSetting("calendar", { calendarId, calendarName, enabled: fd.get("enabled") === "on" });
  await flash("Đã lưu cài đặt lịch");
  revalidateAll();
}

export async function syncNow(): Promise<{ message: string; ok: boolean }> {
  await requireAccess({ staff: true });
  try {
    const r = await syncCalendar();
    revalidateAll();
    return {
      ok: true,
      message: `Đồng bộ xong: thêm ${r.created}, cập nhật ${r.updated}, huỷ ${r.cancelled}, đẩy lên ${r.pushed}.`,
    };
  } catch (err) {
    if (err instanceof GoogleNotConnectedError) {
      return { ok: false, message: "Chưa kết nối Google Calendar. Vào Cài đặt để kết nối." };
    }
    return { ok: false, message: err instanceof Error ? err.message : "Đồng bộ lỗi" };
  }
}

export async function disconnectGoogle() {
  await requireAccess({ staff: true });
  const tokens = await getSetting("google");
  if (tokens?.refreshToken) {
    // Thu hồi quyền phía Google (không bắt buộc thành công).
    await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(tokens.refreshToken)}`, {
      method: "POST",
    }).catch(() => {});
  }
  await deleteSetting("google");
  await flash("Đã ngắt kết nối Google Calendar");
  revalidateAll();
}

export async function logout() {
  await endSession();
  redirect("/login");
}

// ---------------- Album giao ảnh ----------------

const AlbumForm = z.object({
  title: z.string().trim().min(1, "Cần nhập tên album").max(160),
  subtitle: optText,
  category: z.enum(ALBUM_CATEGORIES).default("cuoi"),
  shootDate: optText.refine((v) => v === null || isValidYmd(v), "Ngày chụp không hợp lệ"),
  drive: z.string().trim().min(1, "Cần dán link thư mục Google Drive"),
  customerName: optText,
  phone: optText,
  keepDays: z.coerce.number().int().min(1, "Số ngày lưu trữ tối thiểu là 1").max(3650),
  allowSelect: z.string().optional().transform((v) => v === "on"),
  allowDownload: z.string().optional().transform((v) => v === "on"),
  active: z.string().optional().transform((v) => v === "on"),
  clientId: z.string().optional().transform((v) => (v && /^[0-9a-f-]{36}$/i.test(v) ? v : null)),
  bookingId: z.string().optional().transform((v) => (v && /^[0-9a-f-]{36}$/i.test(v) ? v : null)),
  pin: z
    .string()
    .optional()
    .transform((v) => v?.trim() || null)
    .refine((v) => v === null || /^\d{4,8}$/.test(v), "Mã PIN gồm 4–8 chữ số"),
});

export type AlbumSaveState = { error?: string; values?: Record<string, string> } | undefined;

export async function saveAlbum(_prev: AlbumSaveState, fd: FormData): Promise<AlbumSaveState> {
  await requireAccess({ staff: true });
  const raw = formObject(fd);
  // Trả lại chữ đã nhập để form không bị xoá trắng khi báo lỗi.
  const fail = (error: string) => ({ error, values: raw });
  const parsed = AlbumForm.safeParse(raw);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Dữ liệu chưa hợp lệ");
  const { drive, ...data } = parsed.data;
  const driveFolderId = parseDriveFolderId(drive);
  if (!driveFolderId) return fail("Link Google Drive chưa đúng. Dán link thư mục dạng drive.google.com/drive/folders/…");
  const check = await checkDriveFolder(driveFolderId);
  if (check && !check.ok) return fail(check.error);

  const db = await getDb();
  const id = String(fd.get("id") ?? "");
  // Chọn lịch chụp mà chưa chọn khách: lấy khách của lịch chụp
  if (data.bookingId && !data.clientId) {
    const [b] = await db.select({ clientId: bookings.clientId }).from(bookings).where(eq(bookings.id, data.bookingId));
    data.clientId = b?.clientId ?? null;
  }
  const values = { ...data, maxSelect: null, driveFolderId, updatedAt: new Date() };
  let albumId: string;
  if (id) {
    const [row] = await db.update(albums).set(values).where(eq(albums.id, id)).returning({ id: albums.id });
    if (!row) return fail("Không tìm thấy album này");
    albumId = row.id;
  } else {
    let row: { id: string } | undefined;
    for (let i = 0; i < 5 && !row; i++) {
      [row] = await db
        .insert(albums)
        .values({ ...values, code: newAlbumCode() })
        .onConflictDoNothing({ target: albums.code })
        .returning({ id: albums.id });
    }
    if (!row) return fail("Chưa tạo được mã album, bạn bấm lưu lại nhé");
    albumId = row.id;
  }
  await flash(id ? "Đã lưu album" : "Đã tạo album. Copy link gửi khách nhé!");
  revalidateAll();
  redirect(`/album/${albumId}`);
}

export async function deleteAlbum(id: string) {
  await requireAccess({ staff: true });
  const db = await getDb();
  await db.delete(albums).where(eq(albums.id, id));
  await flash("Đã xoá album (ảnh trên Google Drive vẫn còn nguyên)");
  revalidateAll();
  redirect("/album");
}

// ---------------- Đăng nhập bằng mật khẩu Admin ----------------

export type AdminPwState = { ok?: string; error?: string } | undefined;

export async function saveAdminLogin(_prev: AdminPwState, fd: FormData): Promise<AdminPwState> {
  await requireAccess({ staff: true });
  const username = String(fd.get("username") ?? "").trim();
  const password = String(fd.get("password") ?? "");
  const confirm = String(fd.get("confirm") ?? "");
  if (username.length < 3 || username.length > 40) return { error: "Tên đăng nhập cần 3–40 ký tự." };
  if (password.length < 8) return { error: "Mật khẩu cần ít nhất 8 ký tự." };
  if (password.length > 200) return { error: "Mật khẩu quá dài." };
  if (password !== confirm) return { error: "Hai lần nhập mật khẩu chưa khớp." };
  const { hashPassword } = await import("@/lib/password");
  await setSetting("admin", { username, hash: await hashPassword(password), updatedAt: new Date().toISOString() });
  await deleteSetting("loginFails");
  revalidatePath("/cai-dat");
  return { ok: "Đã lưu. Từ giờ bạn đăng nhập được bằng tên và mật khẩu này." };
}

export async function removeAdminLogin() {
  await requireAccess({ staff: true });
  await deleteSetting("admin");
  revalidatePath("/cai-dat");
}
