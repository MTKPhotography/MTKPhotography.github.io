/**
 * Chuyển dữ liệu CRM cũ sang cấu trúc mới (Khách hàng, Lịch chụp, Kanban, Giao dịch...).
 *
 * - Chạy một lần, đánh dấu bằng settings key "convertV2". Mỗi dòng mới có legacy_key riêng,
 *   nên lỡ chạy lại cũng không nhân đôi.
 * - Không xoá, không sửa dữ liệu cũ (chỉ gắn thêm booking_id vào buổi chụp và lương).
 * - Chạy trong một transaction. Sau khi chép xong, đối chiếu số liệu cũ và mới;
 *   lệch thì báo lỗi và huỷ toàn bộ (không lưu gì).
 *
 * File này không dùng "server-only" vì còn được gọi từ script migrate lúc build.
 */
import { eq, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as s from "./schema";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyDb = PgDatabase<PgQueryResultHKT, typeof s, any>;

const VN = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" });
const ymd = (d: Date) => VN.format(d);

export const DEFAULT_MILESTONES = [
  { name: "Liên hệ", color: "#71717a", isDelivered: false },
  { name: "Đã đặt lịch", color: "#d6b27a", isDelivered: false },
  { name: "Đã chụp", color: "#8b5cf6", isDelivered: false },
  { name: "Đang chỉnh sửa", color: "#d97706", isDelivered: false },
  { name: "Đã giao", color: "#10b981", isDelivered: true },
];

/** Nhóm việc cũ được coi là việc lặt vặt (không phải buổi chụp). */
const TODO_GROUPS = ["hậu kỳ", "giao ảnh"];

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function newBookingCode() {
  let c = "";
  for (let i = 0; i < 8; i++) c += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return c;
}

export const digits = (p: string | null | undefined) => (p ?? "").replace(/\D/g, "");

export type ConvertReport = {
  ranAt: string;
  counts: Record<string, number>;
  checks: { name: string; before: number; after: number; ok: boolean }[];
};

/** Tạo 5 milestone mặc định nếu chưa có. */
export async function ensureMilestones(db: AnyDb) {
  const have = await db.select({ id: s.milestones.id }).from(s.milestones).limit(1);
  if (have.length) return;
  await db.insert(s.milestones).values(DEFAULT_MILESTONES.map((m, i) => ({ ...m, sortOrder: i })));
}

export async function convertV2IfNeeded(db: AnyDb): Promise<ConvertReport | null> {
  const [flag] = await db.select().from(s.settings).where(eq(s.settings.key, "convertV2"));
  if (flag) {
    await ensureMilestones(db);
    return null;
  }
  const report = await db.transaction(async (tx) => {
    const r = await convert(tx as unknown as AnyDb);
    await tx.insert(s.settings).values({ key: "convertV2", value: { done: true, at: r.ranAt } }).onConflictDoNothing();
    await tx
      .insert(s.settings)
      .values({ key: "convertV2Report", value: r })
      .onConflictDoUpdate({ target: s.settings.key, set: { value: r } });
    return r;
  });
  return report;
}

async function convert(db: AnyDb): Promise<ConvertReport> {
  await ensureMilestones(db);
  const ms = await db.select().from(s.milestones).orderBy(s.milestones.sortOrder);
  const M = { contact: ms[0].id, booked: ms[1].id, shot: ms[2].id, delivered: (ms.find((m) => m.isDelivered) ?? ms[ms.length - 1]).id };

  const [allTasks, groups, contracts, shoots, pays, partners, items, payrollRows, expenseRows, albums, packages] = await Promise.all([
    db.select().from(s.tasks),
    db.select().from(s.taskGroups),
    db.select().from(s.contracts),
    db.select().from(s.shoots),
    db.select().from(s.paymentLogs),
    db.select().from(s.partnerContracts),
    db.select().from(s.partnerLineItems),
    db.select().from(s.payrolls),
    db.select().from(s.expenses),
    db.select().from(s.albums),
    db.select().from(s.servicePackages),
  ]);
  const taskById = new Map(allTasks.map((t) => [t.id, t]));
  const groupName = new Map(groups.map((g) => [g.id, g.name.toLowerCase()]));
  const shootTaskIds = new Set(shoots.map((x) => x.taskId).filter(Boolean) as string[]);
  const convertedWebTaskIds = new Set(contracts.map((c) => c.sourceTaskId).filter(Boolean) as string[]);
  const itemByTask = new Map(items.filter((i) => i.taskId).map((i) => [i.taskId!, i]));

  // ---------------- số liệu TRƯỚC khi chuyển ----------------
  const before = {
    cashInByMonth: new Map<string, number>(),
    cashOut: 0,
    outstanding: 0,
    unpaidPayroll: 0,
  };
  const addIn = (date: string, amount: number) => {
    const k = date.slice(0, 7);
    before.cashInByMonth.set(k, (before.cashInByMonth.get(k) ?? 0) + amount);
  };
  /** Ngày ghi nhận khoản thu cũ: thu của show đối tác tính theo ngày làm show, còn lại theo ngày thu. */
  const payDate = (p: s.PaymentLog) => {
    const t = p.taskId ? taskById.get(p.taskId) : undefined;
    return t?.dueDate ?? ymd(p.paidAt);
  };
  for (const p of pays) addIn(payDate(p), p.amount);
  const studioPaidTasks = allTasks.filter(
    (t) => t.kind === "studio" && t.price > 0 && t.paidAt && t.status !== "cancelled" && !shootTaskIds.has(t.id),
  );
  for (const t of studioPaidTasks) addIn(t.dueDate ?? ymd(t.paidAt!), t.price);
  for (const p of payrollRows) if (p.status === "paid") before.cashOut += p.amount;
  for (const e of expenseRows) before.cashOut += e.amount;
  for (const p of payrollRows) if (p.status === "unpaid") before.unpaidPayroll += p.amount;
  const paidByContract = new Map<string, number>();
  for (const p of pays) if (p.targetType === "client_contract") paidByContract.set(p.targetId, (paidByContract.get(p.targetId) ?? 0) + p.amount);
  for (const c of contracts) if (c.status !== "cancelled") before.outstanding += c.totalAmount - (paidByContract.get(c.id) ?? 0);
  for (const t of allTasks)
    if (t.kind === "studio" && t.price > 0 && !t.paidAt && t.status !== "cancelled" && !shootTaskIds.has(t.id) && t.source !== "web") before.outstanding += t.price;
  for (const pc of partners) {
    const owed = items.filter((i) => i.partnerId === pc.id).reduce((a, i) => a + i.amount, 0);
    const got = pays.filter((p) => p.targetType === "partner_contract" && p.targetId === pc.id).reduce((a, p) => a + p.amount, 0);
    before.outstanding += owed - got;
  }

  // ---------------- Khách hàng ----------------
  const clientByKey = new Map<string, string>();
  const contactPhones = new Map<string, Set<string>>();
  async function getClient(key: string, name: string, contacts: { name: string; phone?: string | null; email?: string | null }[]) {
    const existing = clientByKey.get(key);
    if (existing) {
      // Thêm người liên hệ mới (nếu chưa có SĐT này) vào khách đã có.
      const known = contactPhones.get(existing)!;
      for (const c of contacts) {
        const d = digits(c.phone);
        if (!c.name.trim() || (d && known.has(d))) continue;
        if (known.size >= 10) break;
        await db.insert(s.clientContacts).values({ clientId: existing, name: c.name.trim(), phone: c.phone || null, email: c.email || null, sortOrder: known.size });
        known.add(d || `name:${c.name}`);
      }
      return existing;
    }
    const [row] = await db
      .insert(s.clients)
      .values({ name: name.trim() || "Khách chưa đặt tên", legacyKey: key })
      .onConflictDoUpdate({ target: s.clients.legacyKey, set: { name: sql`${s.clients.name}` } })
      .returning({ id: s.clients.id });
    clientByKey.set(key, row.id);
    const known = new Set<string>();
    contactPhones.set(row.id, known);
    const list = contacts.filter((c) => c.name.trim()).slice(0, 10);
    if (!list.length) list.push({ name: name.trim() || "Liên hệ chính" });
    for (const [i, c] of list.entries()) {
      await db.insert(s.clientContacts).values({ clientId: row.id, name: c.name.trim(), phone: c.phone || null, email: c.email || null, isPrimary: i === 0, sortOrder: i });
      known.add(digits(c.phone) || `name:${c.name}`);
    }
    return row.id;
  }
  const personKey = (phone: string | null | undefined, fallback: string) => (digits(phone).length >= 9 ? `phone:${digits(phone)}` : fallback);

  // ---------------- Lịch chụp ----------------
  const bookingIdByKey = new Map<string, string>();
  let boardOrder = 0;
  async function addBooking(key: string, v: Omit<typeof s.bookings.$inferInsert, "code" | "legacyKey">) {
    const [row] = await db
      .insert(s.bookings)
      .values({ ...v, code: newBookingCode(), legacyKey: key, boardOrder: boardOrder++ })
      .onConflictDoUpdate({ target: s.bookings.legacyKey, set: { title: v.title } })
      .returning({ id: s.bookings.id });
    bookingIdByKey.set(key, row.id);
    return row.id;
  }
  const linkSession = (taskId: string, bookingId: string) => db.update(s.tasks).set({ bookingId }).where(eq(s.tasks.id, taskId));

  const counts: Record<string, number> = { clients: 0, bookings: 0, sessions: 0, todos: 0, requests: 0, transactionsIn: 0, transactionsOut: 0, invoices: 0 };
  const bookingPrice = new Map<string, { price: number; cancelled: boolean; done: boolean; hasDate: boolean }>();

  // 1) Hợp đồng
  const contractBooking = new Map<string, string>();
  for (const c of contracts) {
    const cs = shoots.filter((x) => x.contractId === c.id).sort((a, b) => a.sortOrder - b.sortOrder);
    const sessionTasks = cs.map((x) => (x.taskId ? taskById.get(x.taskId) : undefined)).filter(Boolean) as s.Task[];
    const contacts: { name: string; phone?: string | null }[] = [{ name: c.clientName, phone: c.phone }];
    for (const t of sessionTasks) {
      if (t.brideName) contacts.push({ name: t.brideName, phone: t.bridePhone });
      if (t.groomName) contacts.push({ name: t.groomName, phone: t.groomPhone });
    }
    const clientId = await getClient(personKey(c.phone, `contract:${c.id}`), c.clientName, contacts);
    const done = c.status === "done" || (sessionTasks.length > 0 && sessionTasks.every((t) => t.status === "done" || t.status === "cancelled"));
    const first = cs.find((x) => x.photoId);
    const id = await addBooking(`contract:${c.id}`, {
      title: c.packageName ? `${c.packageName} · ${c.clientName}` : c.clientName,
      clientId,
      milestoneId: M.contact,
      packageId: c.packageId,
      packageName: c.packageName,
      price: c.totalAmount,
      assigneeId: first?.photoId ?? null,
      crewFee: cs.reduce((a, x) => a + x.photoFee + x.makeupFee + x.videoFee, 0),
      notes: [c.code ? `Hợp đồng cũ ${c.code}` : null, c.notes].filter(Boolean).join("\n") || null,
      kind: "studio",
      cancelledAt: c.status === "cancelled" ? c.updatedAt : null,
      createdAt: c.createdAt,
    });
    contractBooking.set(c.id, id);
    for (const t of sessionTasks) {
      await linkSession(t.id, id);
      counts.sessions++;
    }
    bookingPrice.set(id, { price: c.totalAmount, cancelled: c.status === "cancelled", done, hasDate: sessionTasks.some((t) => t.dueDate) || cs.some((x) => x.shootDate) });
  }

  // 2) Đối tác → khách hàng
  const partnerClient = new Map<string, string>();
  for (const pc of partners) {
    const id = await getClient(`partner:${pc.id}`, pc.shopName, [{ name: pc.contactName || pc.shopName, phone: pc.phone }]);
    partnerClient.set(pc.id, id);
    if (pc.notes || pc.terms) await db.update(s.clients).set({ notes: [pc.collabType, pc.terms, pc.notes].filter(Boolean).join("\n") }).where(eq(s.clients.id, id));
    // Đơn giá đối tác → gói chụp
    for (const [label, rate] of [["Truyền thống", pc.rateTraditional || pc.defaultShootRate], ["Phóng sự", pc.rateReportage]] as const) {
      if (rate > 0 && !packages.some((p) => p.name === `${pc.shopName} · ${label}`)) {
        await db.insert(s.servicePackages).values({ name: `${pc.shopName} · ${label}`, defaultPrice: rate, sortOrder: 100, durationMinutes: 480 });
      }
    }
  }

  // 3) Công việc lẻ
  const todoTasks: s.Task[] = [];
  for (const t of allTasks) {
    if (shootTaskIds.has(t.id)) continue;
    if (t.source === "web") {
      if (convertedWebTaskIds.has(t.id)) continue;
      await db
        .insert(s.bookingRequests)
        .values({
          name: t.customerName || t.title.replace(/^Tư vấn khách:\s*/, "").split(" · ")[0] || "Khách website",
          phone: t.phone,
          wantedDate: t.dueDate,
          wantedTime: t.dueTime,
          message: [t.title, t.description].filter(Boolean).join("\n"),
          status: t.status === "done" ? "accepted" : t.status === "cancelled" ? "declined" : "pending",
          legacyKey: `task:${t.id}`,
          createdAt: t.createdAt,
        })
        .onConflictDoNothing();
      counts.requests++;
      continue;
    }
    const g = t.groupId ? groupName.get(t.groupId) ?? "" : "";
    const hasCustomer = Boolean(t.customerName || t.phone || t.brideName || t.groomName || t.partnerId);
    const isTodo = t.kind !== "partner" && t.price === 0 && (TODO_GROUPS.some((x) => g.includes(x)) || (!hasCustomer && t.source !== "calendar"));
    if (isTodo) {
      todoTasks.push(t);
      continue;
    }
    let clientId: string | null = null;
    if (t.kind === "partner" && t.partnerId) clientId = partnerClient.get(t.partnerId) ?? null;
    else if (hasCustomer) {
      const contacts = [
        t.customerName ? { name: t.customerName, phone: t.phone } : null,
        t.brideName ? { name: t.brideName, phone: t.bridePhone } : null,
        t.groomName ? { name: t.groomName, phone: t.groomPhone } : null,
      ].filter(Boolean) as { name: string; phone?: string | null }[];
      const name = t.customerName || [t.brideName, t.groomName].filter(Boolean).join(" & ");
      clientId = await getClient(personKey(t.phone || t.bridePhone || t.groomPhone, `task:${t.id}`), name, contacts);
    }
    const item = itemByTask.get(t.id);
    // Show đối tác: tiền nằm ở dòng công nợ tiệm. Không có dòng đó (chưa gắn tiệm / đã huỷ) thì giá ghi vào ghi chú.
    const price = t.kind === "partner" ? (item?.amount ?? 0) : t.price;
    const lostPrice = t.kind === "partner" && !item && t.price > 0 ? `Đơn giá cũ: ${t.price.toLocaleString("vi-VN")} đ` : null;
    const id = await addBooking(`task:${t.id}`, {
      title: t.title,
      clientId,
      milestoneId: M.contact,
      price,
      packageName: t.packageKind ? s.PACKAGE_KIND_LABEL[t.packageKind] : null,
      assigneeId: t.assigneeId,
      crewFee: t.crewFee,
      notes: [t.description, lostPrice].filter(Boolean).join("\n") || null,
      kind: t.kind,
      cancelledAt: t.status === "cancelled" ? t.updatedAt : null,
      createdAt: t.createdAt,
    });
    await linkSession(t.id, id);
    counts.sessions++;
    bookingPrice.set(id, { price, cancelled: t.status === "cancelled", done: t.status === "done", hasDate: Boolean(t.dueDate) });
  }
  // Khoản "thêm" của đối tác không gắn show → lịch chụp không ngày
  for (const it of items) {
    if (it.taskId && taskById.has(it.taskId)) continue;
    const id = await addBooking(`partner-item:${it.id}`, {
      title: it.description,
      clientId: partnerClient.get(it.partnerId) ?? null,
      milestoneId: M.contact,
      price: it.amount,
      kind: "partner",
      createdAt: it.createdAt,
    });
    bookingPrice.set(id, { price: it.amount, cancelled: false, done: true, hasDate: Boolean(it.workDate) });
  }

  // 4) Việc lặt vặt
  for (const t of todoTasks) {
    await db
      .insert(s.todos)
      .values({
        title: t.title,
        note: [t.customerName, t.phone, t.description].filter(Boolean).join(" · ") || null,
        dueDate: t.dueDate,
        personId: t.assigneeId,
        doneAt: t.status === "done" || t.status === "cancelled" ? t.updatedAt : null,
        legacyKey: `task:${t.id}`,
        createdAt: t.createdAt,
      })
      .onConflictDoNothing();
    counts.todos++;
  }

  // ---------------- Giao dịch ----------------
  const paidByBooking = new Map<string, number>();
  const addPaid = (b: string | null, amt: number) => b && paidByBooking.set(b, (paidByBooking.get(b) ?? 0) + amt);
  async function addIncome(key: string, v: { amount: number; date: string; bookingId: string | null; clientId: string | null; method?: s.PaymentMethod; note?: string | null; kind?: "deposit" | "payment" }) {
    if (v.amount === 0) return;
    const [tx] = await db
      .insert(s.transactions)
      .values({
        direction: "in",
        source: "booking",
        amount: v.amount,
        occurredOn: v.date,
        method: v.method ?? "transfer",
        kind: v.kind ?? "payment",
        note: v.note ?? null,
        bookingId: v.bookingId,
        clientId: v.clientId,
        legacyKey: key,
      })
      .onConflictDoNothing()
      .returning({ id: s.transactions.id });
    if (!tx) return;
    txKeys.add(key);
    counts.transactionsIn++;
    addPaid(v.bookingId, v.amount);
    incomeForInvoices.push({ id: tx.id, amount: v.amount, date: v.date, bookingId: v.bookingId, clientId: v.clientId, kind: v.kind ?? "payment" });
  }
  const txKeys = new Set<string>();
  const incomeForInvoices: { id: number; amount: number; date: string; bookingId: string | null; clientId: string | null; kind: "deposit" | "payment" }[] = [];
  const clientOfBooking = async (b: string | null) =>
    b ? ((await db.select({ c: s.bookings.clientId }).from(s.bookings).where(eq(s.bookings.id, b)))[0]?.c ?? null) : null;

  // Thu hợp đồng
  for (const p of pays.filter((p) => p.targetType === "client_contract")) {
    const b = contractBooking.get(p.targetId) ?? null;
    const paidSoFar = paidByBooking.get(b ?? "") ?? 0;
    const total = b ? bookingPrice.get(b)?.price ?? 0 : 0;
    await addIncome(`pay:${p.id}`, {
      amount: p.amount,
      date: payDate(p),
      bookingId: b,
      clientId: await clientOfBooking(b),
      method: p.method,
      note: p.note,
      kind: paidSoFar + p.amount < total ? "deposit" : "payment",
    });
  }
  // Show tiệm đã bấm "Đã thanh toán"
  for (const t of studioPaidTasks) {
    const b = bookingIdByKey.get(`task:${t.id}`) ?? null;
    await addIncome(`taskpaid:${t.id}`, { amount: t.price, date: t.dueDate ?? ymd(t.paidAt!), bookingId: b, clientId: await clientOfBooking(b), note: "Đã thanh toán (CRM cũ)" });
  }
  // Thu đối tác: khoản gắn show → show đó; còn lại chia dần cho các show từ cũ đến mới
  for (const pc of partners) {
    const clientId = partnerClient.get(pc.id) ?? null;
    const pcPays = pays.filter((p) => p.targetType === "partner_contract" && p.targetId === pc.id).sort((a, b) => +a.paidAt - +b.paidAt);
    for (const p of pcPays.filter((p) => p.taskId)) {
      const b = bookingIdByKey.get(`task:${p.taskId}`) ?? null;
      await addIncome(`pay:${p.id}`, { amount: p.amount, date: payDate(p), bookingId: b, clientId, method: p.method, note: p.note });
    }
    const queue = items
      .filter((i) => i.partnerId === pc.id)
      .map((i) => {
        const b = (i.taskId && bookingIdByKey.get(`task:${i.taskId}`)) || bookingIdByKey.get(`partner-item:${i.id}`) || null;
        const t = i.taskId ? taskById.get(i.taskId) : undefined;
        return { b, date: i.workDate ?? t?.dueDate ?? ymd(i.createdAt) };
      })
      .filter((x) => x.b)
      .sort((a, b) => a.date.localeCompare(b.date));
    for (const p of pcPays.filter((p) => !p.taskId)) {
      let left = p.amount;
      let part = 0;
      for (const q of queue) {
        if (left <= 0) break;
        const due = (bookingPrice.get(q.b!)?.price ?? 0) - (paidByBooking.get(q.b!) ?? 0);
        if (due <= 0) continue;
        const take = Math.min(due, left);
        await addIncome(`pay:${p.id}:${part++}`, { amount: take, date: ymd(p.paidAt), bookingId: q.b, clientId, method: p.method, note: p.note });
        left -= take;
      }
      if (left > 0) await addIncome(`pay:${p.id}:${part}`, { amount: left, date: ymd(p.paidAt), bookingId: null, clientId, method: p.method, note: [p.note, "Tiệm trả trước"].filter(Boolean).join(" · ") });
    }
  }

  // Khoản thu cũ không còn hợp đồng / tiệm (đã bị xoá): vẫn giữ là tiền đã thu.
  for (const p of pays) {
    const migrated = txKeys.has(`pay:${p.id}`) || txKeys.has(`pay:${p.id}:0`);
    if (!migrated) await addIncome(`pay:${p.id}`, { amount: p.amount, date: payDate(p), bookingId: null, clientId: null, method: p.method, note: p.note });
  }

  // Chi phí
  for (const e of expenseRows) {
    await db
      .insert(s.transactions)
      .values({ direction: "out", source: "expense", kind: "expense", amount: e.amount, occurredOn: e.spentOn, category: e.category, note: e.description, legacyKey: `expense:${e.id}`, createdAt: e.createdAt })
      .onConflictDoNothing();
    counts.transactionsOut++;
  }
  // Lương: gắn lịch chụp, dòng đã trả → giao dịch Lương
  const shootContract = new Map(shoots.map((x) => [x.id, x.contractId]));
  for (const p of payrollRows) {
    const b =
      (p.taskId && bookingIdByKey.get(`task:${p.taskId}`)) ||
      (p.taskId && taskById.get(p.taskId)?.bookingId) ||
      (p.shootId && contractBooking.get(shootContract.get(p.shootId) ?? "")) ||
      null;
    if (b) await db.update(s.payrolls).set({ bookingId: b }).where(eq(s.payrolls.id, p.id));
    if (p.status === "paid") {
      await db
        .insert(s.transactions)
        .values({ direction: "out", source: "payroll", kind: "salary", amount: p.amount, occurredOn: ymd(p.paidAt ?? p.createdAt), note: p.description, payrollId: p.id, bookingId: b, legacyKey: `payroll:${p.id}` })
        .onConflictDoNothing();
      counts.transactionsOut++;
    }
  }

  // Hoá đơn cho các khoản thu cũ
  incomeForInvoices.sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
  const seqByMonth = new Map<string, number>();
  for (const inc of incomeForInvoices) {
    const ym = inc.date.slice(2, 4) + inc.date.slice(5, 7);
    const n = (seqByMonth.get(ym) ?? 0) + 1;
    seqByMonth.set(ym, n);
    await db
      .insert(s.invoices)
      .values({
        number: `HD-${ym}-${String(n).padStart(4, "0")}`,
        transactionId: inc.id,
        bookingId: inc.bookingId,
        clientId: inc.clientId,
        amount: inc.amount,
        kind: inc.kind,
        issuedOn: inc.date,
        legacyKey: `tx:${inc.id}`,
      })
      .onConflictDoNothing();
    counts.invoices++;
  }

  // ---------------- Milestone ----------------
  for (const [b, info] of bookingPrice) {
    const paid = paidByBooking.get(b) ?? 0;
    const milestoneId = info.done && paid >= info.price ? M.delivered : info.done ? M.shot : info.hasDate ? M.booked : M.contact;
    await db.update(s.bookings).set({ milestoneId }).where(eq(s.bookings.id, b));
  }

  // ---------------- Album → khách ----------------
  const contactRows = await db.select({ clientId: s.clientContacts.clientId, phone: s.clientContacts.phone, name: s.clientContacts.name }).from(s.clientContacts);
  for (const a of albums) {
    const d = digits(a.phone);
    const hit =
      (d.length >= 9 && contactRows.find((c) => digits(c.phone) === d)) ||
      (a.customerName && contactRows.find((c) => c.name.toLowerCase() === a.customerName!.toLowerCase()));
    if (hit) await db.update(s.albums).set({ clientId: hit.clientId }).where(eq(s.albums.id, a.id));
  }

  // ---------------- số liệu SAU khi chuyển & đối chiếu ----------------
  const txs = await db.select().from(s.transactions);
  const afterIn = new Map<string, number>();
  let afterOut = 0;
  for (const t of txs) {
    if (t.direction === "in") afterIn.set(t.occurredOn.slice(0, 7), (afterIn.get(t.occurredOn.slice(0, 7)) ?? 0) + t.amount);
    else afterOut += t.amount;
  }
  const bookingRows = await db.select({ id: s.bookings.id, price: s.bookings.price, cancelledAt: s.bookings.cancelledAt }).from(s.bookings);
  const live = new Set(bookingRows.filter((b) => !b.cancelledAt).map((b) => b.id));
  let afterOutstanding = bookingRows.filter((b) => !b.cancelledAt).reduce((a, b) => a + b.price, 0);
  // Khoản thu của lịch chụp đã huỷ không tính (CRM cũ cũng vậy). Khoản thu không gắn lịch chụp
  // chỉ trừ nợ khi là tiền tiệm đối tác trả trước.
  const partnerClientIds = new Set(partnerClient.values());
  for (const t of txs) {
    if (t.direction !== "in") continue;
    if (t.bookingId ? live.has(t.bookingId) : t.clientId && partnerClientIds.has(t.clientId)) afterOutstanding -= t.amount;
  }
  const unpaidAfter = (await db.select().from(s.payrolls)).filter((p) => p.status === "unpaid").reduce((a, p) => a + p.amount, 0);
  const sessionsAfter = (await db.select({ id: s.tasks.id }).from(s.tasks).where(sql`${s.tasks.bookingId} is not null`)).length;
  counts.clients = clientByKey.size;
  counts.bookings = bookingRows.length;

  const checks: ConvertReport["checks"] = [];
  const monthsAll = new Set([...before.cashInByMonth.keys(), ...afterIn.keys()]);
  for (const m of [...monthsAll].sort()) {
    const a = before.cashInByMonth.get(m) ?? 0;
    const b = afterIn.get(m) ?? 0;
    checks.push({ name: `Đã thu ${m}`, before: a, after: b, ok: a === b });
  }
  checks.push({ name: "Tổng chi (lương đã trả + chi phí)", before: before.cashOut, after: afterOut, ok: before.cashOut === afterOut });
  checks.push({ name: "Còn phải thu", before: before.outstanding, after: afterOutstanding, ok: before.outstanding === afterOutstanding });
  checks.push({ name: "Lương chưa trả", before: before.unpaidPayroll, after: unpaidAfter, ok: before.unpaidPayroll === unpaidAfter });
  const sessionsBefore = allTasks.length - todoTasks.length - allTasks.filter((t) => t.source === "web" && !shootTaskIds.has(t.id)).length;
  checks.push({ name: "Số buổi chụp", before: sessionsBefore, after: sessionsAfter, ok: sessionsBefore === sessionsAfter });

  const bad = checks.filter((c) => !c.ok);
  if (bad.length) {
    throw new Error("[convertV2] Số liệu không khớp, huỷ chuyển đổi: " + bad.map((c) => `${c.name}: ${c.before} ≠ ${c.after}`).join("; "));
  }
  return { ranAt: new Date().toISOString(), counts, checks };
}
