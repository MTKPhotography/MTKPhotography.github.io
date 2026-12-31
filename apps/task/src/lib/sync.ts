import "server-only";
import { and, eq, isNull, like } from "drizzle-orm";
import { getDb } from "@/db";
import { bookings, milestones, people, taskGroups, tasks, teams, type Task } from "@/db/schema";
import { newBookingCode } from "@/db/convert-v2";
import { addDays, APP_TZ, toHm, toYmd, todayYmd, vnDateTime } from "./dates";
import {
  deleteEvent,
  GoogleApiError,
  GoogleNotConnectedError,
  googleConfigured,
  insertEvent,
  listEvents,
  updateEvent,
  type GCalEvent,
  type GCalEventInput,
} from "./google";
import { getCalendarSettings, getSetting, setSetting } from "./settings";
import { extractPhone, formatPhone, guessGroupId } from "./text";

const DEFAULT_DURATION = 60;
const TASK_ID_PROP = "mtkTaskId";

async function calendarReady() {
  if (!googleConfigured()) return null;
  const google = await getSetting("google");
  if (!google?.refreshToken) return null;
  const cal = await getCalendarSettings();
  return cal.enabled ? cal : null;
}

async function recordError(err: unknown) {
  const sync = (await getSetting("sync")) ?? {};
  await setSetting("sync", { ...sync, lastError: err instanceof Error ? err.message : String(err) });
}

// ---------------- Đẩy task lên Google Calendar ----------------

export async function eventBodyFor(task: Task): Promise<GCalEventInput> {
  const db = await getDb();
  const [group] = task.groupId
    ? await db.select().from(taskGroups).where(eq(taskGroups.id, task.groupId))
    : [];
  const [person] = task.assigneeId
    ? await db.select().from(people).where(eq(people.id, task.assigneeId))
    : [];
  // Buổi của lịch chụp: lấy mã lịch chụp và team phụ trách (khi giao cho cả team)
  const [bk] = task.bookingId
    ? await db.select({ code: bookings.code, teamId: bookings.teamId }).from(bookings).where(eq(bookings.id, task.bookingId))
    : [];
  const [team] = !person && bk?.teamId ? await db.select({ name: teams.name }).from(teams).where(eq(teams.id, bk.teamId)) : [];

  const lines: string[] = [];
  if (task.customerName) lines.push(`Khách: ${task.customerName}`);
  if (task.phone) lines.push(`SĐT: ${formatPhone(task.phone)}`);
  if (task.brideName || task.bridePhone) lines.push(`Cô dâu: ${[task.brideName, task.bridePhone && formatPhone(task.bridePhone)].filter(Boolean).join(" · ")}`);
  if (task.brideAddress) lines.push(`Nhà cô dâu: ${task.brideAddress}`);
  if (task.groomName || task.groomPhone) lines.push(`Chú rể: ${[task.groomName, task.groomPhone && formatPhone(task.groomPhone)].filter(Boolean).join(" · ")}`);
  if (task.groomAddress) lines.push(`Nhà chú rể: ${task.groomAddress}`);
  if (person) lines.push(`Phụ trách: ${person.name}`);
  else if (team) lines.push(`Phụ trách: ${team.name}`);
  if (bk) lines.push(`Mã lịch chụp: ${bk.code}`);
  if (group) lines.push(`Nhóm: ${group.name}`);
  if (task.description) lines.push("", task.description);
  lines.push("", "— MTK Manager");

  const date = task.dueDate!;
  let start: GCalEventInput["start"];
  let end: GCalEventInput["end"];
  if (task.dueTime) {
    const s = vnDateTime(date, task.dueTime);
    const e = new Date(s.getTime() + (task.durationMinutes ?? DEFAULT_DURATION) * 60_000);
    start = { dateTime: s.toISOString(), timeZone: APP_TZ };
    end = { dateTime: e.toISOString(), timeZone: APP_TZ };
  } else {
    start = { date };
    end = { date: addDays(date, 1) };
  }

  return {
    summary: task.status === "cancelled" ? `[Huỷ] ${task.title}` : task.title,
    description: lines.join("\n"),
    location: task.address ?? "",
    start,
    end,
    extendedProperties: { private: { [TASK_ID_PROP]: task.id } },
  };
}

/** Các buổi chụp thuộc show nhập từ lịch cũ (trang Nhập lịch cũ) và chưa có trên Google Calendar. */
async function importedTaskIds() {
  const db = await getDb();
  const rows = await db
    .select({ id: tasks.id })
    .from(tasks)
    .innerJoin(bookings, eq(bookings.id, tasks.bookingId))
    .where(and(like(bookings.legacyKey, "lich-cu:%"), isNull(tasks.gcalEventId)));
  return new Set(rows.map((r) => r.id));
}

/**
 * Đồng bộ một task lên lịch: tạo / cập nhật / xoá sự kiện tương ứng.
 * Không bao giờ ném lỗi ra ngoài: lưu task vẫn thành công dù Google lỗi.
 * Trả về thông báo lỗi (nếu có) để hiển thị.
 */
export async function pushTask(taskId: string): Promise<string | null> {
  try {
    const cal = await calendarReady();
    if (!cal) return null;
    const db = await getDb();
    const [task] = await db.select().from(tasks).where(eq(tasks.id, taskId));
    if (!task) return null;
    // Việc lặt vặt cũ (không thuộc lịch chụp, nay ở "Việc cần làm") không tạo sự kiện mới.
    if (!task.bookingId && !task.gcalEventId) return null;
    // Việc đã huỷ mà chưa có trên lịch thì không tạo mới.
    if (task.status === "cancelled" && !task.gcalEventId) return null;

    // Show nhập từ lịch cũ chỉ nằm trong MTK Manager, không tạo sự kiện mới.
    if (!task.gcalEventId && (await importedTaskIds()).has(task.id)) return null;

    // Không có hạn -> không cần sự kiện trên lịch.
    if (!task.dueDate) {
      if (task.gcalEventId) {
        await deleteEvent(cal.calendarId, task.gcalEventId);
        await db.update(tasks).set({ gcalEventId: null, gcalSyncedAt: null }).where(eq(tasks.id, task.id));
      }
      return null;
    }

    const body = await eventBodyFor(task);
    let event: GCalEvent;
    if (task.gcalEventId) {
      try {
        event = await updateEvent(cal.calendarId, task.gcalEventId, body);
      } catch (err) {
        if (err instanceof GoogleApiError && (err.status === 404 || err.status === 410)) {
          event = await insertEvent(cal.calendarId, body);
        } else throw err;
      }
    } else {
      event = await insertEvent(cal.calendarId, body);
    }
    await db
      .update(tasks)
      .set({
        gcalEventId: event.id,
        // Lấy mốc muộn hơn giữa giờ Google và giờ sửa task, để lệch đồng hồ vài giây không gây đẩy lặp lại.
        gcalSyncedAt: new Date(Math.max(event.updated ? Date.parse(event.updated) : Date.now(), task.updatedAt.getTime())),
      })
      .where(eq(tasks.id, task.id));
    return null;
  } catch (err) {
    if (err instanceof GoogleNotConnectedError) return null;
    await recordError(err);
    return "Đã lưu, nhưng chưa đẩy được lên Google Calendar. App sẽ thử lại khi đồng bộ.";
  }
}

export async function removeTaskEvent(gcalEventId: string | null) {
  if (!gcalEventId) return;
  try {
    const cal = await calendarReady();
    if (cal) await deleteEvent(cal.calendarId, gcalEventId);
  } catch (err) {
    await recordError(err);
  }
}

// ---------------- Lấy sự kiện từ Google Calendar về ----------------

function eventTiming(ev: GCalEvent) {
  if (ev.start?.date) {
    return { dueDate: ev.start.date, dueTime: null, durationMinutes: null };
  }
  if (ev.start?.dateTime) {
    const s = new Date(ev.start.dateTime);
    const e = ev.end?.dateTime ? new Date(ev.end.dateTime) : null;
    return {
      dueDate: toYmd(s),
      dueTime: toHm(s),
      durationMinutes: e ? Math.max(0, Math.round((e.getTime() - s.getTime()) / 60_000)) : null,
    };
  }
  return null;
}

function cleanSummary(summary: string | undefined) {
  return (summary ?? "(Không tiêu đề)").replace(/^\[Huỷ\]\s*/, "").trim() || "(Không tiêu đề)";
}

export type SyncResult = { created: number; updated: number; cancelled: number; pushed: number };

/** Đồng bộ 2 chiều: lấy thay đổi từ lịch về, rồi đẩy các task chưa đồng bộ lên. */
export async function syncCalendar(): Promise<SyncResult> {
  const cal = await calendarReady();
  if (!cal) throw new GoogleNotConnectedError();
  const db = await getDb();
  const state = (await getSetting("sync")) ?? {};
  const startedAt = new Date();
  const result: SyncResult = { created: 0, updated: 0, cancelled: 0, pushed: 0 };

  try {
    const today = todayYmd();
    const events = await listEvents(cal.calendarId, {
      timeMin: vnDateTime(addDays(today, -60), "00:00").toISOString(),
      timeMax: vnDateTime(addDays(today, 400), "00:00").toISOString(),
      // Lấy dư 2 phút để không lọt thay đổi xảy ra ngay lúc đồng bộ lần trước.
      updatedMin: state.lastPullAt
        ? new Date(new Date(state.lastPullAt).getTime() - 120_000).toISOString()
        : undefined,
    });

    const groups = await db.select().from(taskGroups);

    for (const ev of events) {
      const ownId = ev.extendedProperties?.private?.[TASK_ID_PROP];
      let [task] = await db.select().from(tasks).where(eq(tasks.gcalEventId, ev.id));
      if (!task && ownId) {
        [task] = await db.select().from(tasks).where(eq(tasks.id, ownId));
      }
      const evUpdated = ev.updated ? new Date(ev.updated) : new Date();
      // Sự kiện của việc lặt vặt cũ (không thuộc lịch chụp): bỏ qua, không sửa và không tạo lịch chụp trùng.
      if (task && !task.bookingId) continue;

      if (ev.status === "cancelled") {
        // Sự kiện bị xoá trên lịch -> chuyển task sang "Đã huỷ" (không xoá dữ liệu khách).
        if (task && task.status !== "cancelled") {
          await db
            .update(tasks)
            .set({ status: "cancelled", gcalEventId: null, gcalSyncedAt: null, updatedAt: new Date() })
            .where(eq(tasks.id, task.id));
          // Mọi buổi của lịch chụp đều bị xoá trên lịch → huỷ lịch chụp.
          if (task.bookingId) {
            const rest = await db.select({ st: tasks.status }).from(tasks).where(eq(tasks.bookingId, task.bookingId));
            if (rest.every((r) => r.st === "cancelled")) await db.update(bookings).set({ cancelledAt: new Date() }).where(eq(bookings.id, task.bookingId));
          }
          result.cancelled++;
        } else if (task) {
          await db.update(tasks).set({ gcalEventId: null, gcalSyncedAt: null }).where(eq(tasks.id, task.id));
        }
        continue;
      }

      const timing = eventTiming(ev);
      if (!timing) continue;

      if (task) {
        // Bỏ qua thay đổi do chính app vừa đẩy lên.
        if (task.gcalSyncedAt && evUpdated.getTime() <= task.gcalSyncedAt.getTime() + 1000) continue;
        await db
          .update(tasks)
          .set({
            title: cleanSummary(ev.summary),
            ...timing,
            address: ev.location || task.address,
            gcalEventId: ev.id,
            gcalSyncedAt: evUpdated,
            // = thời điểm của sự kiện, để bước đẩy lên phía dưới không đẩy ngược lại.
            updatedAt: evUpdated,
          })
          .where(eq(tasks.id, task.id));
        result.updated++;
      } else {
        const text = `${ev.summary ?? ""}\n${ev.description ?? ""}`;
        // Sự kiện mới trên lịch → một lịch chụp mới (cột "Đã đặt lịch", hoặc "Đã chụp" nếu đã qua).
        const ms = await db.select().from(milestones).orderBy(milestones.sortOrder);
        const past = timing.dueDate < today;
        const [bk] = await db
          .insert(bookings)
          .values({ code: newBookingCode(), title: cleanSummary(ev.summary), milestoneId: (past ? ms[2] : ms[1])?.id ?? ms[0]?.id ?? null, notes: "Lấy từ Google Calendar" })
          .returning({ id: bookings.id });
        await db.insert(tasks).values({
          bookingId: bk.id,
          title: cleanSummary(ev.summary),
          description: ev.description?.replace(/<[^>]+>/g, " ").trim() || null,
          ...timing,
          address: ev.location || null,
          phone: extractPhone(text),
          groupId: guessGroupId(text, groups),
          source: "calendar",
          // Sự kiện đã qua (buổi chụp cũ) thì coi như đã xong, không báo quá hạn.
          status: timing.dueDate < today ? "done" : "todo",
          gcalEventId: ev.id,
          gcalSyncedAt: evUpdated,
          updatedAt: evUpdated,
        });
        result.created++;
      }
    }

    // Đẩy những task có hạn nhưng chưa có trên lịch, hoặc sửa sau lần đồng bộ cuối.
    const pending = await db.select().from(tasks);
    const imported = await importedTaskIds();
    for (const t of pending) {
      if (imported.has(t.id)) continue;
      const needsPush =
        (t.dueDate && !t.gcalEventId && t.status !== "cancelled") ||
        (t.gcalEventId && (!t.gcalSyncedAt || t.updatedAt.getTime() > t.gcalSyncedAt.getTime() + 1000));
      if (needsPush && t.bookingId && t.dueDate && t.dueDate >= addDays(today, -60)) {
        const err = await pushTask(t.id);
        if (!err) result.pushed++;
      }
    }

    await setSetting("sync", {
      lastPullAt: startedAt.toISOString(),
      lastResult: `Thêm ${result.created}, cập nhật ${result.updated}, huỷ ${result.cancelled}, đẩy lên ${result.pushed}`,
    });
    return result;
  } catch (err) {
    await recordError(err);
    throw err;
  }
}

/** Đồng bộ nếu lần trước đã quá `minutes` phút (dùng khi mở app). */
export async function syncIfStale(minutes = 3) {
  const cal = await calendarReady();
  if (!cal) return null;
  const state = await getSetting("sync");
  if (state?.lastPullAt && Date.now() - new Date(state.lastPullAt).getTime() < minutes * 60_000) {
    return null;
  }
  return syncCalendar();
}
