import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { bookings, clients, tasks } from "@/db/schema";

const UUID = /^[0-9a-f-]{36}$/i;

/** Đường dẫn cũ (Hợp đồng / Công việc / Đối tác) → trang mới tương ứng. */
export async function legacyTarget(kind: "contract" | "task" | "partner", slug: string[] | undefined): Promise<string> {
  const [id, sub] = slug ?? [];
  const db = await getDb();
  if (kind === "contract") {
    if (id === "moi") return "/lich-chup/moi";
    if (id && UUID.test(id)) {
      const [b] = await db.select({ id: bookings.id }).from(bookings).where(eq(bookings.legacyKey, `contract:${id}`));
      if (b) return `/lich-chup/${b.id}${sub === "sua" ? "/sua" : ""}`;
    }
    return "/lich-chup?xem=danh-sach";
  }
  if (kind === "task") {
    if (id === "moi") return "/lich-chup/moi";
    if (id && UUID.test(id)) {
      const [t] = await db.select({ bookingId: tasks.bookingId }).from(tasks).where(eq(tasks.id, id));
      if (t?.bookingId) return `/lich-chup/${t.bookingId}`;
    }
    return "/kanban";
  }
  if (id && UUID.test(id)) {
    const [c] = await db.select({ id: clients.id }).from(clients).where(eq(clients.legacyKey, `partner:${id}`));
    if (c) return `/khach-hang?xem=${c.id}`;
  }
  return "/khach-hang";
}
