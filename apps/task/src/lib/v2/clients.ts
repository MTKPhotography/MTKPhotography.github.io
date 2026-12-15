import "server-only";
import { and, asc, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { albums, bookings, clientContacts, clients, tasks, transactions } from "@/db/schema";
import { todayYmd } from "@/lib/dates";
import { bookingTotals } from "./ledger";

export type ClientRow = {
  id: string;
  name: string;
  status: "active" | "archived";
  createdAt: Date;
  contactCount: number;
  primary: { name: string; phone: string | null; email: string | null } | null;
};

export async function listClients(opts: { q?: string; status?: "active" | "archived"; milestoneId?: number } = {}): Promise<ClientRow[]> {
  const db = await getDb();
  const conds = [eq(clients.status, opts.status ?? "active")];
  if (opts.q?.trim()) {
    const q = `%${opts.q.trim()}%`;
    const digits = opts.q.replace(/\D/g, "");
    const hit = db
      .select({ id: clientContacts.clientId })
      .from(clientContacts)
      .where(or(ilike(clientContacts.name, q), ilike(clientContacts.email, q), digits.length >= 3 ? ilike(clientContacts.phone, `%${digits}%`) : undefined));
    conds.push(or(ilike(clients.name, q), inArray(clients.id, hit))!);
  }
  if (opts.milestoneId) {
    conds.push(inArray(clients.id, db.select({ id: sql<string>`${bookings.clientId}` }).from(bookings).where(eq(bookings.milestoneId, opts.milestoneId))));
  }
  const rows = await db.select().from(clients).where(and(...conds)).orderBy(desc(clients.createdAt));
  if (!rows.length) return [];
  const contacts = await db
    .select()
    .from(clientContacts)
    .where(inArray(clientContacts.clientId, rows.map((r) => r.id)))
    .orderBy(desc(clientContacts.isPrimary), asc(clientContacts.sortOrder));
  return rows.map((r) => {
    const mine = contacts.filter((c) => c.clientId === r.id);
    const p = mine[0];
    return { id: r.id, name: r.name, status: r.status, createdAt: r.createdAt, contactCount: mine.length, primary: p ? { name: p.name, phone: p.phone, email: p.email } : null };
  });
}

export async function clientOptions() {
  const db = await getDb();
  const rows = await db.select({ id: clients.id, name: clients.name }).from(clients).where(eq(clients.status, "active")).orderBy(asc(clients.name));
  const contacts = await db.select({ clientId: clientContacts.clientId, phone: clientContacts.phone, isPrimary: clientContacts.isPrimary }).from(clientContacts);
  return rows.map((r) => ({ ...r, phone: contacts.find((c) => c.clientId === r.id && c.isPrimary)?.phone ?? contacts.find((c) => c.clientId === r.id)?.phone ?? null }));
}

export async function getClientDetail(id: string) {
  const db = await getDb();
  const [c] = await db.select().from(clients).where(eq(clients.id, id));
  if (!c) return null;
  const [contacts, bks, albumRows, txs] = await Promise.all([
    db.select().from(clientContacts).where(eq(clientContacts.clientId, id)).orderBy(desc(clientContacts.isPrimary), asc(clientContacts.sortOrder)),
    db.select().from(bookings).where(eq(bookings.clientId, id)).orderBy(desc(bookings.createdAt)),
    db.select().from(albums).where(eq(albums.clientId, id)).orderBy(desc(albums.createdAt)),
    db.select({ amount: transactions.amount }).from(transactions).where(and(eq(transactions.clientId, id), eq(transactions.direction, "in"))),
  ]);
  const ids = bks.map((b) => b.id);
  const sess = ids.length ? await db.select().from(tasks).where(inArray(tasks.bookingId, ids)).orderBy(asc(tasks.dueDate), asc(tasks.dueTime)) : [];
  const totals = await bookingTotals(ids);
  const today = todayYmd();
  const list = bks.map((b) => {
    const s = sess.filter((t) => t.bookingId === b.id);
    const first = s.find((t) => t.dueDate && t.dueDate >= today) ?? s[0];
    const t = totals.get(b.id) ?? { total: b.price, paid: 0 };
    return { ...b, date: first?.dueDate ?? null, time: first?.dueTime ?? null, address: first?.address ?? null, total: t.total, paid: t.paid };
  });
  const live = list.filter((b) => !b.cancelledAt);
  const upcoming = live.filter((b) => b.date && b.date >= today).sort((a, b) => a.date!.localeCompare(b.date!));
  const past = list.filter((b) => !upcoming.includes(b));
  return {
    client: c,
    contacts,
    upcoming,
    past,
    albums: albumRows,
    stats: {
      bookings: live.length,
      next: upcoming[0] ?? null,
      paid: txs.reduce((a, t) => a + t.amount, 0),
      total: live.reduce((a, b) => a + b.total, 0),
    },
  };
}

export type ContactInput = { id?: number; name: string; email: string | null; phone: string | null; isPrimary: boolean };

export async function saveClient(id: string | null, name: string, contacts: ContactInput[]) {
  const db = await getDb();
  const list = contacts.filter((c) => c.name.trim()).slice(0, 10);
  if (!list.length) throw new Error("Cần ít nhất một người liên hệ.");
  if (!list.some((c) => c.isPrimary)) list[0].isPrimary = true;
  const finalName = name.trim() || list.find((c) => c.isPrimary)!.name.trim();
  let clientId = id;
  if (id) await db.update(clients).set({ name: finalName }).where(eq(clients.id, id));
  else [{ id: clientId }] = await db.insert(clients).values({ name: finalName }).returning({ id: clients.id });
  const old = await db.select({ id: clientContacts.id }).from(clientContacts).where(eq(clientContacts.clientId, clientId!));
  const keep = new Set(list.map((c) => c.id).filter(Boolean));
  for (const o of old) if (!keep.has(o.id)) await db.delete(clientContacts).where(eq(clientContacts.id, o.id));
  for (const [i, c] of list.entries()) {
    const v = { clientId: clientId!, name: c.name.trim(), email: c.email?.trim() || null, phone: c.phone?.replace(/[^\d+]/g, "") || null, isPrimary: c.isPrimary, sortOrder: i };
    if (c.id && old.some((o) => o.id === c.id)) await db.update(clientContacts).set(v).where(eq(clientContacts.id, c.id));
    else await db.insert(clientContacts).values(v);
  }
  return clientId!;
}

export async function setClientStatus(id: string, status: "active" | "archived") {
  const db = await getDb();
  await db.update(clients).set({ status }).where(eq(clients.id, id));
}
