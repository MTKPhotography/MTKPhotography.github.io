import "server-only";
import { asc, desc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { bookings, clients } from "@/db/schema";

/** Danh sách khách và lịch chụp để gắn vào album. */
export async function albumOptions() {
  const db = await getDb();
  const [c, b] = await Promise.all([
    db.select({ id: clients.id, name: clients.name }).from(clients).where(eq(clients.status, "active")).orderBy(asc(clients.name)),
    db.select({ id: bookings.id, title: bookings.title, clientId: bookings.clientId }).from(bookings).where(isNull(bookings.cancelledAt)).orderBy(desc(bookings.createdAt)).limit(500),
  ]);
  return { clients: c, bookings: b };
}
