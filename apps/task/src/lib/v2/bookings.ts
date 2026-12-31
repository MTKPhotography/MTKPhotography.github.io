import "server-only";
import { and, asc, desc, eq, gte, ilike, inArray, isNotNull, isNull, lte, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  albums,
  bookingAddOns,
  bookings,
  clientContacts,
  clients,
  milestones,
  payrolls,
  people,
  servicePackages,
  tasks,
  teams,
  transactions,
  type Booking,
  type Milestone,
  type Task,
} from "@/db/schema";
import { newBookingCode } from "@/db/convert-v2";
import { pushTask, removeTaskEvent } from "@/lib/sync";
import { applyDeliveredRule, bookingTotals } from "./ledger";

export type Session = { id?: string; date: string | null; time: string | null; endTime: string | null; address: string | null; brideAddress?: string | null; groomAddress?: string | null };

export type BoardCard = {
  id: string;
  code: string;
  title: string;
  milestoneId: number | null;
  boardOrder: number;
  clientName: string | null;
  date: string | null;
  time: string | null;
  endTime: string | null;
  address: string | null;
  total: number;
  paid: number;
  assignee: { id: number; name: string; color: string | null } | null;
  kind: string;
  sessions: number;
};

export async function listMilestones(): Promise<Milestone[]> {
  const db = await getDb();
  return db.select().from(milestones).orderBy(asc(milestones.sortOrder), asc(milestones.id));
}

const endOf = (t: Pick<Task, "dueTime" | "durationMinutes">) => {
  if (!t.dueTime) return null;
  const [h, m] = t.dueTime.split(":").map(Number);
  const total = h * 60 + m + (t.durationMinutes ?? 60);
  return `${String(Math.floor(total / 60) % 24).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
};

/**
 * Lịch chụp cho Kanban / Lịch / danh sách.
 * month: chỉ lấy lịch có buổi trong tháng (lịch chưa có ngày luôn hiện).
 */
export async function listBookingCards(opts: { month?: string; from?: string; to?: string; assigneeId?: number; q?: string; includeCancelled?: boolean; clientId?: string } = {}): Promise<BoardCard[]> {
  const db = await getDb();
  const conds = [];
  if (!opts.includeCancelled) conds.push(isNull(bookings.cancelledAt));
  if (opts.assigneeId) conds.push(eq(bookings.assigneeId, opts.assigneeId));
  if (opts.clientId) conds.push(eq(bookings.clientId, opts.clientId));
  if (opts.q?.trim()) {
    const q = `%${opts.q.trim()}%`;
    conds.push(or(ilike(bookings.title, q), ilike(bookings.code, q), ilike(clients.name, q), ilike(bookings.packageName, q)));
  }
  const rows = await db
    .select({ b: bookings, clientName: clients.name, person: { id: people.id, name: people.name, color: people.color } })
    .from(bookings)
    .leftJoin(clients, eq(clients.id, bookings.clientId))
    .leftJoin(people, eq(people.id, bookings.assigneeId))
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(asc(bookings.boardOrder), desc(bookings.createdAt));
  const ids = rows.map((r) => r.b.id);
  if (!ids.length) return [];
  const sess = await db
    .select()
    .from(tasks)
    .where(inArray(tasks.bookingId, ids))
    .orderBy(asc(tasks.dueDate), asc(tasks.dueTime));
  const byBooking = new Map<string, Task[]>();
  for (const t of sess) {
    const list = byBooking.get(t.bookingId!) ?? [];
    list.push(t);
    byBooking.set(t.bookingId!, list);
  }
  const totals = await bookingTotals(ids);
  const from = opts.month ? `${opts.month}-01` : opts.from;
  const to = opts.month ? `${opts.month}-31` : opts.to;
  const cards: BoardCard[] = [];
  for (const r of rows) {
    const list = (byBooking.get(r.b.id) ?? []).filter((t) => t.status !== "cancelled" || r.b.cancelledAt);
    const dated = list.filter((t) => t.dueDate);
    if (from || to) {
      // Có ngày: phải có buổi nằm trong khoảng. Chưa có ngày: luôn hiện.
      if (dated.length && !dated.some((t) => (!from || t.dueDate! >= from) && (!to || t.dueDate! <= to))) continue;
    }
    const first = (from ? dated.find((t) => t.dueDate! >= from) : undefined) ?? dated[0] ?? list[0];
    const tt = totals.get(r.b.id) ?? { total: r.b.price, paid: 0 };
    cards.push({
      id: r.b.id,
      code: r.b.code,
      title: r.b.title,
      milestoneId: r.b.milestoneId,
      boardOrder: r.b.boardOrder,
      clientName: r.clientName,
      date: first?.dueDate ?? null,
      time: first?.dueTime ?? null,
      endTime: first ? endOf(first) : null,
      address: first?.address ?? first?.brideAddress ?? null,
      total: tt.total,
      paid: tt.paid,
      assignee: r.person?.id ? r.person : null,
      kind: r.b.kind,
      sessions: list.length,
    });
  }
  return cards;
}

/** Từng buổi chụp trong khoảng ngày (cho lịch tháng). */
export async function listSessions(from: string, to: string, assigneeId?: number) {
  const db = await getDb();
  const rows = await db
    .select({
      id: tasks.id,
      date: tasks.dueDate,
      time: tasks.dueTime,
      duration: tasks.durationMinutes,
      address: tasks.address,
      bookingId: bookings.id,
      title: bookings.title,
      milestoneId: bookings.milestoneId,
      clientName: clients.name,
      assigneeId: bookings.assigneeId,
    })
    .from(tasks)
    .innerJoin(bookings, eq(bookings.id, tasks.bookingId))
    .leftJoin(clients, eq(clients.id, bookings.clientId))
    .where(
      and(
        isNotNull(tasks.dueDate),
        gte(tasks.dueDate, from),
        lte(tasks.dueDate, to),
        isNull(bookings.cancelledAt),
        sql`${tasks.status} <> 'cancelled'`,
        assigneeId ? eq(bookings.assigneeId, assigneeId) : undefined,
      ),
    )
    .orderBy(asc(tasks.dueDate), asc(tasks.dueTime));
  return rows.map((r) => ({ ...r, endTime: endOf({ dueTime: r.time, durationMinutes: r.duration }) }));
}

export async function getBooking(id: string) {
  const db = await getDb();
  const [b] = await db.select().from(bookings).where(eq(bookings.id, id));
  if (!b) return null;
  const [client, contacts, sessions, extras, txs, albumRows, payrollRows, person, team, pkg] = await Promise.all([
    b.clientId ? db.select().from(clients).where(eq(clients.id, b.clientId)).then((r) => r[0] ?? null) : null,
    b.clientId ? db.select().from(clientContacts).where(eq(clientContacts.clientId, b.clientId)).orderBy(asc(clientContacts.sortOrder)) : [],
    db.select().from(tasks).where(eq(tasks.bookingId, id)).orderBy(asc(tasks.dueDate), asc(tasks.dueTime)),
    db.select().from(bookingAddOns).where(eq(bookingAddOns.bookingId, id)),
    db.select().from(transactions).where(eq(transactions.bookingId, id)).orderBy(asc(transactions.occurredOn), asc(transactions.id)),
    db.select().from(albums).where(eq(albums.bookingId, id)),
    db.select().from(payrolls).where(eq(payrolls.bookingId, id)),
    b.assigneeId ? db.select().from(people).where(eq(people.id, b.assigneeId)).then((r) => r[0] ?? null) : null,
    b.teamId ? db.select().from(teams).where(eq(teams.id, b.teamId)).then((r) => r[0] ?? null) : null,
    b.packageId ? db.select().from(servicePackages).where(eq(servicePackages.id, b.packageId)).then((r) => r[0] ?? null) : null,
  ]);
  const extraTotal = extras.reduce((a, e) => a + e.price * e.qty, 0);
  const extraCost = extras.reduce((a, e) => a + e.cost * e.qty, 0);
  const paid = txs.filter((t) => t.direction === "in").reduce((a, t) => a + t.amount, 0);
  return {
    booking: b,
    client,
    contacts,
    sessions: sessions.map((t) => ({ ...t, endTime: endOf(t) })),
    extras,
    txs,
    albums: albumRows,
    payrolls: payrollRows,
    person,
    team,
    pkg,
    total: b.price + extraTotal,
    extraCost,
    paid,
  };
}

export type BookingInput = {
  title: string;
  clientId: string | null;
  milestoneId: number | null;
  packageId: number | null;
  price: number;
  assigneeId: number | null;
  teamId: number | null;
  crewFee: number;
  notes: string | null;
  kind: "studio" | "partner";
  sessions: Session[];
  extras: { addOnId: number | null; name: string; qty: number; price: number; cost: number }[];
};

function minutesBetween(a: string | null, b: string | null) {
  if (!a || !b) return null;
  const [ah, am] = a.split(":").map(Number);
  const [bh, bm] = b.split(":").map(Number);
  const d = bh * 60 + bm - (ah * 60 + am);
  return d > 0 ? d : null;
}

async function clientSummary(clientId: string | null) {
  if (!clientId) return { customerName: null, phone: null };
  const db = await getDb();
  const [c] = await db.select({ name: clients.name }).from(clients).where(eq(clients.id, clientId));
  const [p] = await db
    .select({ phone: clientContacts.phone })
    .from(clientContacts)
    .where(eq(clientContacts.clientId, clientId))
    .orderBy(desc(clientContacts.isPrimary), asc(clientContacts.sortOrder))
    .limit(1);
  return { customerName: c?.name ?? null, phone: p?.phone ?? null };
}

/** Tạo hoặc sửa lịch chụp (kèm buổi chụp và dịch vụ thêm). Trả về id. */
export async function saveBooking(id: string | null, v: BookingInput): Promise<{ id: string; warning: string | null }> {
  const db = await getDb();
  const [pkg] = v.packageId ? await db.select().from(servicePackages).where(eq(servicePackages.id, v.packageId)) : [];
  const ms = await listMilestones();
  const values = {
    title: v.title.trim(),
    clientId: v.clientId,
    milestoneId: v.milestoneId ?? ms[0]?.id ?? null,
    packageId: v.packageId,
    packageName: pkg?.name ?? null,
    price: v.price,
    assigneeId: v.assigneeId,
    teamId: v.teamId,
    crewFee: v.crewFee,
    notes: v.notes,
    kind: v.kind,
    updatedAt: new Date(),
  };
  let bookingId = id;
  let before: Booking | undefined;
  if (id) {
    [before] = await db.select().from(bookings).where(eq(bookings.id, id));
    await db.update(bookings).set(values).where(eq(bookings.id, id));
  } else {
    const [{ max }] = await db.select({ max: sql<number>`coalesce(max(${bookings.boardOrder}), 0)::int` }).from(bookings);
    const [row] = await db
      .insert(bookings)
      .values({ ...values, code: newBookingCode(), boardOrder: Number(max) + 1 })
      .returning({ id: bookings.id });
    bookingId = row.id;
  }
  const bid = bookingId!;

  // Buổi chụp
  const who = await clientSummary(v.clientId);
  const existing = await db.select().from(tasks).where(eq(tasks.bookingId, bid));
  const keep = new Set(v.sessions.map((x) => x.id).filter(Boolean));
  const removed = existing.filter((t) => !keep.has(t.id));
  let warning: string | null = null;
  for (const t of removed) {
    await removeTaskEvent(t.gcalEventId);
    await db.delete(tasks).where(eq(tasks.id, t.id));
  }
  for (const s of v.sessions) {
    const data = {
      title: values.title,
      dueDate: s.date,
      dueTime: s.time,
      durationMinutes: minutesBetween(s.time, s.endTime) ?? pkg?.durationMinutes ?? 60,
      address: s.address,
      brideAddress: s.brideAddress ?? null,
      groomAddress: s.groomAddress ?? null,
      customerName: who.customerName,
      phone: who.phone,
      assigneeId: v.assigneeId,
      kind: v.kind,
      price: 0,
      updatedAt: new Date(),
      bookingId: bid,
    };
    let taskId = s.id;
    if (taskId && existing.some((t) => t.id === taskId)) await db.update(tasks).set(data).where(eq(tasks.id, taskId));
    else [{ id: taskId }] = await db.insert(tasks).values({ ...data, source: "manual" }).returning({ id: tasks.id });
    warning = (await pushTask(taskId!)) ?? warning;
  }

  // Dịch vụ thêm
  await db.delete(bookingAddOns).where(eq(bookingAddOns.bookingId, bid));
  if (v.extras.length) await db.insert(bookingAddOns).values(v.extras.map((e) => ({ ...e, bookingId: bid })));

  const delivered = new Set(ms.filter((m) => m.isDelivered).map((m) => m.id));
  await applyDeliveredRule(bid, Boolean(before?.milestoneId && delivered.has(before.milestoneId)), Boolean(values.milestoneId && delivered.has(values.milestoneId)));
  await syncBookingPayroll(bid);
  return { id: bid, warning };
}

/** Kéo thẻ trên Kanban: đổi cột + vị trí. Áp quy tắc Đã giao. */
export async function moveBooking(id: string, milestoneId: number, orderedIds: string[]) {
  const db = await getDb();
  const [b] = await db.select().from(bookings).where(eq(bookings.id, id));
  if (!b) return;
  const ms = await listMilestones();
  const delivered = new Set(ms.filter((m) => m.isDelivered).map((m) => m.id));
  await db.update(bookings).set({ milestoneId, updatedAt: new Date() }).where(eq(bookings.id, id));
  for (const [i, bid] of orderedIds.entries()) await db.update(bookings).set({ boardOrder: i }).where(eq(bookings.id, bid));
  await applyDeliveredRule(id, Boolean(b.milestoneId && delivered.has(b.milestoneId)), delivered.has(milestoneId));
  await syncBookingPayroll(id);
}

/**
 * Lương buổi chụp: khi lịch chụp đã qua cột thứ 3 (Đã chụp) trở đi, có người phụ trách và tiền công,
 * tạo 1 khoản lương chưa trả. Lùi lại / huỷ / bỏ người phụ trách: xoá khoản chưa trả do MTK Manager tự tạo.
 * Lương chuyển từ CRM cũ (theo buổi / theo việc) giữ nguyên.
 */
export async function syncBookingPayroll(id: string) {
  const db = await getDb();
  const [b] = await db.select().from(bookings).where(eq(bookings.id, id));
  if (!b) return;
  const ms = await listMilestones();
  const pos = ms.findIndex((m) => m.id === b.milestoneId);
  const rows = await db.select().from(payrolls).where(eq(payrolls.bookingId, id));
  const auto = rows.filter((r) => !r.shootId && !r.taskId);
  const legacy = rows.length - auto.length;
  const want = !b.cancelledAt && b.assigneeId && b.crewFee > 0 && pos >= 2 && legacy === 0;
  const [first] = await db.select({ d: tasks.dueDate }).from(tasks).where(eq(tasks.bookingId, id)).orderBy(asc(tasks.dueDate)).limit(1);
  const month = (first?.d ?? new Date().toISOString().slice(0, 10)).slice(0, 7);
  const unpaid = auto.filter((r) => r.status === "unpaid");
  if (!want) {
    for (const r of unpaid) await db.delete(payrolls).where(eq(payrolls.id, r.id));
    return;
  }
  if (auto.some((r) => r.status === "paid")) return;
  const values = { personId: b.assigneeId, role: "photo" as const, bookingId: id, month, description: `Lương buổi chụp · ${b.title}`, amount: b.crewFee };
  if (unpaid[0]) await db.update(payrolls).set(values).where(eq(payrolls.id, unpaid[0].id));
  else await db.insert(payrolls).values(values);
}

export async function cancelBooking(id: string, cancel: boolean) {
  const db = await getDb();
  await db.update(bookings).set({ cancelledAt: cancel ? new Date() : null, updatedAt: new Date() }).where(eq(bookings.id, id));
  const sess = await db.select({ id: tasks.id }).from(tasks).where(eq(tasks.bookingId, id));
  for (const t of sess) {
    await db.update(tasks).set({ status: cancel ? "cancelled" : "todo", updatedAt: new Date() }).where(eq(tasks.id, t.id));
    await pushTask(t.id);
  }
  await syncBookingPayroll(id);
}

/** Lịch chụp gần nhất của một khách (cho trang khách hàng). */
export async function bookingsOfClient(clientId: string) {
  return listBookingCards({ clientId, includeCancelled: true });
}

export async function searchBookings(q: string) {
  return listBookingCards({ q });
}
