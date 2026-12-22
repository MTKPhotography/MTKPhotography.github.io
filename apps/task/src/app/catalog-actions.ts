"use server";

import { and, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { addOns, availability, LOCATION_MODES, servicePackages, timeOff } from "@/db/schema";
import { isValidHm, isValidYmd } from "@/lib/dates";
import { parseMoney } from "@/lib/money";
import { requireAccess } from "@/lib/v2/access";
import { logActivity } from "@/lib/v2/notify";

async function done(msg: string) {
  revalidatePath("/", "layout");
  const store = await cookies();
  store.set("mtk_flash", encodeURIComponent(msg), { path: "/", maxAge: 30 });
}
const str = (fd: FormData, k: string, max = 300) => String(fd.get(k) ?? "").trim().slice(0, max);
const int = (fd: FormData, k: string, min: number, max: number, def: number) => {
  const n = Math.round(Number(fd.get(k)));
  return Number.isFinite(n) && fd.get(k) !== "" && fd.get(k) !== null ? Math.min(max, Math.max(min, n)) : def;
};

// ---------------- Gói chụp ----------------

export async function savePackageAction(fd: FormData) {
  const a = await requireAccess({ staff: true });
  const id = Number(fd.get("id")) || null;
  const name = str(fd, "name", 120);
  if (!name) return done("Nhập tên gói");
  const mode = str(fd, "locationMode", 20);
  const v = {
    name,
    description: str(fd, "description", 2000) || null,
    defaultPrice: parseMoney(String(fd.get("defaultPrice") ?? "")),
    durationMinutes: int(fd, "durationMinutes", 15, 24 * 60, 60),
    locationMode: ((LOCATION_MODES as readonly string[]).includes(mode) ? mode : "single") as (typeof LOCATION_MODES)[number],
    defaultLocation: str(fd, "defaultLocation", 300) || null,
    splittable: fd.get("splittable") === "on",
    careFollowUp: (["yes", "no"].includes(String(fd.get("careFollowUp"))) ? fd.get("careFollowUp") : "auto") as "auto" | "yes" | "no",
    showOnBooking: fd.get("showOnBooking") === "on",
    customerPicksTime: fd.get("customerPicksTime") === "on",
    minNoticeDays: int(fd, "minNoticeDays", 0, 365, 1),
    maxAdvanceDays: int(fd, "maxAdvanceDays", 1, 730, 365),
    addOnIds: fd.getAll("addOnIds").map(Number).filter((n) => Number.isInteger(n) && n > 0),
    active: fd.get("active") !== "off",
  };
  const db = await getDb();
  if (id) await db.update(servicePackages).set(v).where(eq(servicePackages.id, id));
  else {
    const all = await db.select({ id: servicePackages.id }).from(servicePackages);
    await db.insert(servicePackages).values({ ...v, sortOrder: all.length });
  }
  await logActivity(a.name, id ? "Sửa gói chụp" : "Thêm gói chụp", name, "/lich-chup?section=goi-chup");
  await done(id ? "Đã lưu gói chụp" : "Đã thêm gói chụp");
}

export async function deletePackageAction(id: number) {
  await requireAccess({ staff: true });
  const db = await getDb();
  // Lịch chụp cũ vẫn giữ tên gói, chỉ mất liên kết.
  await db.delete(servicePackages).where(eq(servicePackages.id, id));
  await done("Đã xoá gói chụp");
}

// ---------------- Dịch vụ thêm ----------------

export async function saveAddOnAction(fd: FormData) {
  await requireAccess({ staff: true });
  const id = Number(fd.get("id")) || null;
  const name = str(fd, "name", 120);
  if (!name) return done("Nhập tên dịch vụ");
  const v = {
    name,
    description: str(fd, "description", 1000) || null,
    price: parseMoney(String(fd.get("price") ?? "")),
    cost: parseMoney(String(fd.get("cost") ?? "")),
    maxQty: int(fd, "maxQty", 1, 100, 1),
    extraMinutes: int(fd, "extraMinutes", 0, 600, 0),
    unit: str(fd, "unit", 20) || "lần",
    itemId: Number(fd.get("itemId")) || null,
    active: fd.get("active") !== "off",
  };
  const db = await getDb();
  if (id) await db.update(addOns).set(v).where(eq(addOns.id, id));
  else {
    const all = await db.select({ id: addOns.id }).from(addOns);
    await db.insert(addOns).values({ ...v, sortOrder: all.length });
  }
  await done(id ? "Đã lưu dịch vụ thêm" : "Đã thêm dịch vụ");
}

export async function deleteAddOnAction(id: number) {
  await requireAccess({ staff: true });
  const db = await getDb();
  await db.delete(addOns).where(eq(addOns.id, id));
  await done("Đã xoá dịch vụ thêm");
}

// ---------------- Lịch làm việc ----------------

/** Lưu giờ làm hằng tuần của một người (7 dòng, T2..CN). */
export async function saveAvailabilityAction(fd: FormData) {
  await requireAccess({ staff: true });
  const personId = Number(fd.get("personId"));
  if (!personId) return;
  const rows = [1, 2, 3, 4, 5, 6, 7].map((wd) => {
    const start = str(fd, `start${wd}`, 5);
    const end = str(fd, `end${wd}`, 5);
    return { personId, weekday: wd, enabled: fd.get(`on${wd}`) === "on", start: isValidHm(start) ? start : "09:00", end: isValidHm(end) ? end : "17:00" };
  });
  if (rows.some((r) => r.enabled && r.end <= r.start)) return done("Giờ kết thúc phải sau giờ bắt đầu");
  const db = await getDb();
  await db.delete(availability).where(eq(availability.personId, personId));
  await db.insert(availability).values(rows);
  await done("Đã lưu lịch làm việc");
}

export async function addTimeOffAction(fd: FormData) {
  await requireAccess({ staff: true });
  const personId = Number(fd.get("personId"));
  const from = str(fd, "from", 10);
  const to = str(fd, "to", 10) || from;
  if (!personId || !isValidYmd(from) || !isValidYmd(to) || to < from) return done("Chọn người và khoảng ngày hợp lệ");
  const db = await getDb();
  await db.insert(timeOff).values({ personId, fromDate: from, toDate: to, note: str(fd, "note", 200) || null });
  await done("Đã thêm ngày nghỉ");
}

export async function deleteTimeOffAction(id: number) {
  await requireAccess({ staff: true });
  const db = await getDb();
  await db.delete(timeOff).where(and(eq(timeOff.id, id)));
  await done("Đã xoá ngày nghỉ");
}
