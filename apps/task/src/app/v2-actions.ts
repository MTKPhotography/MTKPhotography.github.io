"use server";

import { and, asc, eq, inArray } from "drizzle-orm";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db";
import { addOns, albums, bookingRequests, bookings, clientContacts, milestones, servicePackages, todos, transactions } from "@/db/schema";
import { isValidHm, isValidYmd, todayYmd } from "@/lib/dates";
import { requireAccess } from "@/lib/v2/access";
import { cancelBooking, moveBooking, saveBooking } from "@/lib/v2/bookings";
import { saveClient, setClientStatus } from "@/lib/v2/clients";
import { addIncome, bookingTotals, cancelTransaction, isLocked } from "@/lib/v2/ledger";
import { logActivity, markAllRead, notify } from "@/lib/v2/notify";

async function flash(message: string) {
  const store = await cookies();
  store.set("mtk_flash", encodeURIComponent(message), { path: "/", maxAge: 30 });
}

const done = (msg?: string) => {
  revalidatePath("/", "layout");
  return msg ? flash(msg) : Promise.resolve();
};

// ---------------- Lịch chụp ----------------

const ymd = z.string().refine(isValidYmd, "Ngày không hợp lệ");
const hm = z.string().refine(isValidHm, "Giờ không hợp lệ");
const BookingSchema = z.object({
  id: z.string().uuid().nullable(),
  title: z.string().trim().min(1, "Nhập tiêu đề lịch chụp").max(200),
  clientId: z.string().uuid().nullable(),
  newClient: z
    .object({ name: z.string().trim().max(120), phone: z.string().max(30).nullable(), email: z.string().max(120).nullable() })
    .nullable(),
  milestoneId: z.number().int().nullable(),
  packageId: z.number().int().nullable(),
  price: z.number().int().min(0).max(10_000_000_000),
  assigneeId: z.number().int().nullable(),
  teamId: z.number().int().nullable(),
  crewFee: z.number().int().min(0).max(10_000_000_000),
  notes: z.string().max(5000).nullable(),
  kind: z.enum(["studio", "partner"]),
  sessions: z
    .array(
      z.object({
        id: z.string().uuid().optional(),
        date: ymd.nullable(),
        time: hm.nullable(),
        endTime: hm.nullable(),
        address: z.string().max(300).nullable(),
        brideAddress: z.string().max(300).nullable().optional(),
        groomAddress: z.string().max(300).nullable().optional(),
      }),
    )
    .max(20),
  extras: z
    .array(z.object({ addOnId: z.number().int().nullable(), name: z.string().max(120), qty: z.number().int().min(1).max(100), price: z.number().int().min(0), cost: z.number().int().min(0) }))
    .max(30),
});
export type BookingPayload = z.infer<typeof BookingSchema>;

export async function saveBookingAction(payload: BookingPayload): Promise<{ id?: string; error?: string }> {
  const a = await requireAccess({ staff: true });
  const parsed = BookingSchema.safeParse(payload);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dữ liệu chưa đúng" };
  const v = parsed.data;
  let clientId = v.clientId;
  if (!clientId && v.newClient?.name) {
    clientId = await saveClient(null, v.newClient.name, [{ name: v.newClient.name, phone: v.newClient.phone, email: v.newClient.email, isPrimary: true }]);
  }
  try {
    const { id, warning } = await saveBooking(v.id, { ...v, clientId });
    await logActivity(a.name, v.id ? "Sửa lịch chụp" : "Tạo lịch chụp", v.title, `/lich-chup/${id}`);
    if (v.assigneeId && !v.id) await notify("assigned", `Bạn được giao buổi chụp: ${v.title}`, `/lich-chup/${id}`, v.assigneeId);
    await done(warning ?? (v.id ? "Đã lưu lịch chụp" : "Đã tạo lịch chụp"));
    return { id };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Không lưu được" };
  }
}

/** Kéo thẻ Kanban sang cột khác / đổi vị trí. */
export async function moveBookingAction(id: string, milestoneId: number, orderedIds: string[]) {
  const a = await requireAccess();
  if (!a.staff) {
    // Photographer chỉ được kéo lịch của mình.
    const db = await getDb();
    const [b] = await db.select({ assigneeId: bookings.assigneeId }).from(bookings).where(eq(bookings.id, id));
    if (!b || b.assigneeId !== a.personId) return { error: "Bạn chỉ chuyển được lịch chụp của mình." };
  }
  const db = await getDb();
  const [before] = await db.select({ title: bookings.title }).from(bookings).where(eq(bookings.id, id));
  const [m] = await db.select().from(milestones).where(eq(milestones.id, milestoneId));
  const t0 = (await bookingTotals([id])).get(id);
  await moveBooking(id, milestoneId, z.array(z.string().uuid()).max(500).parse(orderedIds));
  const t1 = (await bookingTotals([id])).get(id);
  await logActivity(a.name, `Chuyển sang ${m?.name ?? "cột khác"}`, before?.title, `/lich-chup/${id}`);
  const gained = (t1?.paid ?? 0) - (t0?.paid ?? 0);
  revalidatePath("/", "layout");
  return { gained };
}

/** Đổi milestone từ trang chi tiết (form). */
export async function setBookingMilestoneAction(fd: FormData) {
  const id = z.string().uuid().parse(fd.get("id"));
  const milestoneId = Number(fd.get("milestoneId"));
  if (!milestoneId) return;
  const r = await moveBookingAction(id, milestoneId, []);
  if (r?.error) await flash(r.error);
  else if (r?.gained) await flash(`${r.gained > 0 ? "Đã giao: cộng" : "Đã trừ"} ${Math.abs(r.gained).toLocaleString("vi-VN")} ₫ ${r.gained > 0 ? "vào" : "khỏi"} Đã thu`);
  else await flash("Đã đổi milestone");
}

export async function cancelBookingAction(id: string, cancel: boolean) {
  const a = await requireAccess({ staff: true });
  await cancelBooking(id, cancel);
  await logActivity(a.name, cancel ? "Huỷ lịch chụp" : "Khôi phục lịch chụp", null, `/lich-chup/${id}`);
  await done(cancel ? "Đã huỷ lịch chụp" : "Đã khôi phục lịch chụp");
}

/** Đánh dấu Đã đặt cọc / Đã thanh toán: ghi khoản thu + hoá đơn. */
export async function recordBookingPayment(fd: FormData) {
  const a = await requireAccess({ staff: true });
  const bookingId = z.string().uuid().parse(fd.get("bookingId"));
  const kind = fd.get("kind") === "deposit" ? "deposit" : "payment";
  const amount = Number(String(fd.get("amount") ?? "").replace(/\D/g, ""));
  const date = String(fd.get("date") || todayYmd());
  const method = fd.get("method") === "cash" ? "cash" : "transfer";
  if (!amount || !isValidYmd(date)) {
    await flash("Nhập số tiền và ngày hợp lệ");
    return;
  }
  if (await isLocked(date)) {
    await flash("Tháng này đã khoá sổ, khoản tiền được ghi vào hôm nay");
  }
  const db = await getDb();
  const [b] = await db.select({ clientId: bookings.clientId, title: bookings.title }).from(bookings).where(eq(bookings.id, bookingId));
  await addIncome({ amount, date, bookingId, clientId: b?.clientId ?? null, kind, method, note: kind === "deposit" ? "Đặt cọc" : "Thanh toán" });
  await logActivity(a.name, kind === "deposit" ? "Ghi đặt cọc" : "Ghi thanh toán", `${b?.title} · ${amount.toLocaleString("vi-VN")} ₫`, `/lich-chup/${bookingId}`);
  await done(kind === "deposit" ? "Đã ghi đặt cọc và lập hoá đơn" : "Đã ghi thanh toán và lập hoá đơn");
}

export async function cancelTransactionAction(id: number) {
  const a = await requireAccess({ staff: true });
  const db = await getDb();
  const [t] = await db.select().from(transactions).where(eq(transactions.id, id));
  await cancelTransaction(id);
  await logActivity(a.name, "Huỷ khoản tiền", t ? `${t.amount.toLocaleString("vi-VN")} ₫ ngày ${t.occurredOn}` : null);
  await done(t && (await isLocked(t.occurredOn)) ? "Tháng đã khoá: đã ghi khoản đảo vào hôm nay" : "Đã huỷ khoản tiền");
}

// ---------------- Milestone ----------------

const MilestoneList = z
  .array(z.object({ id: z.number().int().nullable(), name: z.string().trim().min(1).max(40), color: z.string().regex(/^#[0-9a-f]{6}$/i), isDelivered: z.boolean() }))
  .min(2)
  .max(10);

export async function saveMilestonesAction(list: z.infer<typeof MilestoneList>) {
  const a = await requireAccess({ staff: true });
  const v = MilestoneList.parse(list);
  if (v.filter((m) => m.isDelivered).length !== 1) return { error: "Chọn đúng một cột là \"Đã giao\"." };
  const db = await getDb();
  const old = await db.select().from(milestones).orderBy(asc(milestones.sortOrder));
  const keep = new Set(v.map((m) => m.id).filter(Boolean));
  const removed = old.filter((m) => !keep.has(m.id));
  for (const [i, m] of v.entries()) {
    if (m.id) await db.update(milestones).set({ name: m.name, color: m.color, isDelivered: m.isDelivered, sortOrder: i }).where(eq(milestones.id, m.id));
    else await db.insert(milestones).values({ name: m.name, color: m.color, isDelivered: m.isDelivered, sortOrder: i });
  }
  if (removed.length) {
    const [first] = await db.select().from(milestones).orderBy(asc(milestones.sortOrder)).limit(1);
    for (const r of removed) {
      await db.update(bookings).set({ milestoneId: first.id }).where(eq(bookings.milestoneId, r.id));
      await db.delete(milestones).where(eq(milestones.id, r.id));
    }
  }
  await logActivity(a.name, "Sửa milestone Kanban");
  await done("Đã lưu milestone");
  return {};
}

// ---------------- Khách hàng ----------------

const ClientSchema = z.object({
  id: z.string().uuid().nullable(),
  name: z.string().max(120),
  contacts: z
    .array(z.object({ id: z.number().int().optional(), name: z.string().max(120), email: z.string().max(120).nullable(), phone: z.string().max(30).nullable(), isPrimary: z.boolean() }))
    .min(1)
    .max(10),
});

export async function saveClientAction(payload: z.infer<typeof ClientSchema>): Promise<{ id?: string; error?: string }> {
  const a = await requireAccess({ staff: true });
  const parsed = ClientSchema.safeParse(payload);
  if (!parsed.success) return { error: "Thông tin khách chưa đúng" };
  if (!parsed.data.contacts.some((c) => c.name.trim())) return { error: "Nhập họ tên ít nhất một người liên hệ" };
  try {
    const id = await saveClient(parsed.data.id, parsed.data.name, parsed.data.contacts);
    await logActivity(a.name, parsed.data.id ? "Sửa khách hàng" : "Thêm khách hàng", parsed.data.name, `/khach-hang?xem=${id}`);
    await done(parsed.data.id ? "Đã lưu khách hàng" : "Đã thêm khách hàng");
    return { id };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Không lưu được" };
  }
}

export async function setClientStatusAction(id: string, status: "active" | "archived") {
  await requireAccess({ staff: true });
  await setClientStatus(id, status);
  await done(status === "archived" ? "Đã lưu trữ khách hàng" : "Đã đưa khách về Đang hoạt động");
}

// ---------------- Việc cần làm ----------------

export async function addTodoAction(fd: FormData) {
  const a = await requireAccess();
  const title = String(fd.get("title") ?? "").trim().slice(0, 200);
  const due = String(fd.get("due") ?? "");
  if (!title) return;
  const db = await getDb();
  await db.insert(todos).values({ title, dueDate: isValidYmd(due) ? due : null, personId: a.staff ? null : a.personId });
  revalidatePath("/");
}

export async function toggleTodoAction(id: number, isDone: boolean) {
  await requireAccess();
  const db = await getDb();
  await db.update(todos).set({ doneAt: isDone ? new Date() : null }).where(eq(todos.id, id));
  revalidatePath("/");
}

export async function deleteTodoAction(id: number) {
  await requireAccess();
  const db = await getDb();
  await db.delete(todos).where(eq(todos.id, id));
  revalidatePath("/");
}

// ---------------- Yêu cầu booking (khách gửi từ website) ----------------

const onlyDigits = (p: string | null | undefined) => (p ?? "").replace(/\D/g, "");

/** Chấp nhận: tìm khách theo SĐT (chưa có thì tạo), tạo lịch chụp ở milestone đầu tiên. */
export async function acceptRequestAction(id: string) {
  const a = await requireAccess({ staff: true });
  const db = await getDb();
  const [r] = await db.select().from(bookingRequests).where(eq(bookingRequests.id, id));
  if (!r || r.status !== "pending") return;
  let clientId: string | null = null;
  const d = onlyDigits(r.phone);
  if (d.length >= 8) {
    const contacts = await db.select({ clientId: clientContacts.clientId, phone: clientContacts.phone }).from(clientContacts);
    clientId = contacts.find((c) => onlyDigits(c.phone).endsWith(d.slice(-9)))?.clientId ?? null;
  }
  if (!clientId) clientId = await saveClient(null, r.name, [{ name: r.name, phone: r.phone, email: r.email, isPrimary: true }]);
  const [pkg] = r.packageId ? await db.select().from(servicePackages).where(eq(servicePackages.id, r.packageId)) : [];
  const ids = r.addOns.map((x) => x.id);
  const extraRows = ids.length ? await db.select().from(addOns).where(inArray(addOns.id, ids)) : [];
  const [first] = await db.select().from(milestones).orderBy(asc(milestones.sortOrder)).limit(1);
  const endTime = r.wantedTime && pkg?.durationMinutes ? (() => {
    const [h, m] = r.wantedTime!.split(":").map(Number);
    const t = Math.min(h * 60 + m + pkg.durationMinutes, 23 * 60 + 59);
    return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
  })() : null;
  const { id: bookingId } = await saveBooking(null, {
    title: r.packageName || pkg?.name || `Lịch chụp ${r.name}`,
    clientId,
    milestoneId: first?.id ?? null,
    packageId: pkg?.id ?? null,
    price: pkg?.defaultPrice ?? 0,
    assigneeId: null,
    teamId: null,
    crewFee: 0,
    notes: r.message ? `Khách nhắn: ${r.message}` : null,
    kind: "studio",
    sessions: r.wantedDate ? [{ date: r.wantedDate, time: r.wantedTime && isValidHm(r.wantedTime) ? r.wantedTime : null, endTime, address: pkg?.defaultLocation ?? null }] : [],
    extras: r.addOns.map((x) => {
      const row = extraRows.find((e) => e.id === x.id);
      return { addOnId: row ? x.id : null, name: row?.name ?? x.name, qty: x.qty, price: row?.price ?? 0, cost: row?.cost ?? 0 };
    }),
  });
  await db.update(bookingRequests).set({ status: "accepted", bookingId }).where(and(eq(bookingRequests.id, id), eq(bookingRequests.status, "pending")));
  await logActivity(a.name, "Chấp nhận yêu cầu booking", r.name, `/lich-chup/${bookingId}`);
  await done("Đã tạo khách hàng và lịch chụp từ yêu cầu");
}

export async function declineRequestAction(id: string) {
  const a = await requireAccess({ staff: true });
  const db = await getDb();
  await db.update(bookingRequests).set({ status: "declined" }).where(and(eq(bookingRequests.id, id), eq(bookingRequests.status, "pending")));
  await logActivity(a.name, "Từ chối yêu cầu booking", null, "/lich-chup?section=yeu-cau");
  await done("Đã từ chối yêu cầu");
}

// ---------------- Thông báo ----------------

export async function markAllReadAction() {
  const a = await requireAccess();
  await markAllRead(a);
  revalidatePath("/", "layout");
}

// ---------------- Album ----------------

export async function setAlbumStageAction(id: string, stage: "not_started" | "selecting" | "editing" | "reviewing" | "done") {
  const a = await requireAccess({ staff: true });
  const db = await getDb();
  const [al] = await db.update(albums).set({ stage, updatedAt: new Date() }).where(eq(albums.id, id)).returning({ title: albums.title });
  const label = { not_started: "Chưa bắt đầu", selecting: "Khách chọn ảnh", editing: "Studio sửa ảnh", reviewing: "Khách duyệt", done: "Hoàn tất" }[stage];
  await logActivity(a.name, `Album sang bước ${label}`, al?.title, `/album/${id}`);
  await done(`Album: ${label}`);
}

// ---------------- Hợp đồng ----------------

/** Lưu Điều 6 (điều khoản riêng) của hợp đồng. */
export async function saveContractTermsAction(id: string, terms: string): Promise<{ error?: string }> {
  const a = await requireAccess({ staff: true });
  if (!z.string().uuid().safeParse(id).success) return { error: "Không tìm thấy lịch chụp" };
  const db = await getDb();
  const [b] = await db
    .update(bookings)
    .set({ contractTerms: terms.trim().slice(0, 8000) || null, updatedAt: new Date() })
    .where(eq(bookings.id, id))
    .returning({ title: bookings.title });
  if (!b) return { error: "Không tìm thấy lịch chụp" };
  await logActivity(a.name, "Sửa điều khoản hợp đồng", b.title, `/in/hop-dong/${id}`);
  revalidatePath(`/in/hop-dong/${id}`);
  return {};
}

/** AI soạn Điều 6 từ thông tin lịch chụp (chưa lưu, chủ studio sửa rồi bấm Lưu). */
export async function draftContractTermsAction(id: string, current: string): Promise<{ text?: string; error?: string }> {
  await requireAccess({ staff: true });
  if (!z.string().uuid().safeParse(id).success) return { error: "Không tìm thấy lịch chụp" };
  const { getBooking } = await import("@/lib/v2/bookings");
  const { AiNotConfiguredError, AiRefusedError, draftContractTerms } = await import("@/lib/ai");
  const d = await getBooking(id);
  if (!d) return { error: "Không tìm thấy lịch chụp" };
  const vnd = (n: number) => `${new Intl.NumberFormat("vi-VN").format(n)} ₫`;
  const info = [
    `Tiêu đề: ${d.booking.title}`,
    `Gói: ${d.pkg?.name ?? d.booking.packageName ?? "Tuỳ chỉnh"} · Giá ${vnd(d.booking.price)} · Tổng ${vnd(d.total)}`,
    ...d.sessions.map(
      (s, i) =>
        `Buổi ${i + 1}: ${s.dueDate ?? "chưa có ngày"} ${s.dueTime ?? ""}${s.endTime ? `–${s.endTime}` : ""} tại ${[s.address, s.brideAddress && `nhà cô dâu ${s.brideAddress}`, s.groomAddress && `nhà chú rể ${s.groomAddress}`].filter(Boolean).join(", ") || "chưa rõ"}`,
    ),
    d.extras.length ? `Dịch vụ thêm: ${d.extras.map((e) => `${e.name} x${e.qty} (${vnd(e.price * e.qty)})`).join("; ")}` : null,
    d.booking.notes ? `Ghi chú: ${d.booking.notes}` : null,
  ]
    .filter(Boolean)
    .join("\n");
  try {
    return { text: await draftContractTerms(info, current) };
  } catch (e) {
    if (e instanceof AiNotConfiguredError) return { error: "Chưa cài API key AI (ANTHROPIC_API_KEY). Thêm key trên Vercel rồi thử lại." };
    if (e instanceof AiRefusedError) return { error: e.message };
    console.error("[contract-terms]", e);
    return { error: "AI đang bận hoặc gặp lỗi, bạn thử lại sau ít phút nhé." };
  }
}
