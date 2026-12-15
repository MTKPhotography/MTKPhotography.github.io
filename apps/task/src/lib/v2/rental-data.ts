import "server-only";
import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { itemPhotos, items, rentalItems, rentals } from "@/db/schema";
import { clientOptions } from "./clients";

/** Dữ liệu form đơn thuê: đồ cho thuê, các đơn đang giữ đồ, khách. */
export async function rentalFormData() {
  const db = await getDb();
  const [list, photos, res, clients] = await Promise.all([
    db.select().from(items).where(and(eq(items.active, true), eq(items.rentable, true))).orderBy(asc(items.name)),
    db.select({ id: itemPhotos.id, itemId: itemPhotos.itemId }).from(itemPhotos).orderBy(asc(itemPhotos.sortOrder), asc(itemPhotos.id)),
    db
      .select({ rentalId: rentals.id, itemId: rentalItems.itemId, qty: rentalItems.qty, from: rentals.pickupAt, to: rentals.returnAt })
      .from(rentalItems)
      .innerJoin(rentals, eq(rentals.id, rentalItems.rentalId))
      .where(inArray(rentals.status, ["booked", "out"])),
    clientOptions(),
  ]);
  return {
    items: list.map((i) => ({ id: i.id, name: i.name, code: i.code, quantity: i.quantity, rentPrice: i.rentPrice, photoId: photos.find((p) => p.itemId === i.id)?.id ?? null })),
    reservations: res.map((r) => ({ ...r, from: r.from.getTime(), to: r.to.getTime() })),
    clients,
  };
}
