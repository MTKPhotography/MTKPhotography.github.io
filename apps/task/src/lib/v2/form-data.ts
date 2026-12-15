import "server-only";
import { and, asc, eq, gte, isNotNull, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { addOns, availability, bookings, people, servicePackages, tasks, teamMembers, teams, timeOff } from "@/db/schema";
import { addDays, todayYmd } from "@/lib/dates";
import { getSetting } from "@/lib/settings";
import { clientOptions } from "./clients";
import { listMilestones } from "./bookings";
import { rulesFor } from "./finance";

/** Mọi thứ form Tạo / Sửa lịch chụp cần. */
export async function bookingFormData() {
  const db = await getDb();
  const from = addDays(todayYmd(), -30);
  const [clients, packages, extras, staff, teamRows, members, ms, avail, off, busy, tax] = await Promise.all([
    clientOptions(),
    db.select().from(servicePackages).where(eq(servicePackages.active, true)).orderBy(asc(servicePackages.sortOrder), asc(servicePackages.id)),
    db.select().from(addOns).where(eq(addOns.active, true)).orderBy(asc(addOns.sortOrder)),
    db.select().from(people).where(eq(people.active, true)).orderBy(asc(people.name)),
    db.select().from(teams).orderBy(asc(teams.name)),
    db.select().from(teamMembers),
    listMilestones(),
    db.select().from(availability),
    db.select().from(timeOff).where(gte(timeOff.toDate, from)),
    db
      .select({ id: tasks.id, bookingId: tasks.bookingId, date: tasks.dueDate, time: tasks.dueTime, duration: tasks.durationMinutes, title: bookings.title, assigneeId: bookings.assigneeId })
      .from(tasks)
      .innerJoin(bookings, eq(bookings.id, tasks.bookingId))
      .where(and(isNotNull(tasks.dueDate), gte(tasks.dueDate, from), isNull(bookings.cancelledAt), sql`${tasks.status} <> 'cancelled'`)),
    getSetting("tax"),
  ]);
  const rules = await rulesFor(todayYmd().slice(0, 7));
  return {
    clients,
    packages: packages.map((p) => ({ id: p.id, name: p.name, price: p.defaultPrice, duration: p.durationMinutes, location: p.defaultLocation, locationMode: p.locationMode, addOnIds: p.addOnIds })),
    addOns: extras.map((x) => ({ id: x.id, name: x.name, price: x.price, cost: x.cost, maxQty: x.maxQty, unit: x.unit })),
    staff: staff.map((p) => ({ id: p.id, name: p.name, internal: p.internal, perShoot: rules.get(p.id)?.perShoot ?? 0 })),
    teams: teamRows.map((t) => ({ id: t.id, name: t.name, members: members.filter((m) => m.teamId === t.id).map((m) => m.personId) })),
    milestones: ms.map((m) => ({ id: m.id, name: m.name, color: m.color })),
    availability: avail.map((a) => ({ personId: a.personId, weekday: a.weekday, enabled: a.enabled, start: a.start, end: a.end })),
    timeOff: off.map((o) => ({ personId: o.personId, from: o.fromDate, to: o.toDate })),
    busy: busy.map((b) => ({ ...b, date: b.date! })),
    vat: tax ?? { rate: 0, included: true },
  };
}
export type BookingFormData = Awaited<ReturnType<typeof bookingFormData>>;
