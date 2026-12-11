import "server-only";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { and, asc, desc, eq, inArray, like, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  contracts,
  paymentLogs,
  payrolls,
  people,
  servicePackages,
  shoots,
  taskGroups,
  tasks,
  type Contract,
  type CrewRole,
  type LocationMode,
  type PaymentLog,
  type PaymentMethod,
  type Payroll,
  type Person,
  type ServicePackage,
  type Shoot,
  type TaskStatus,
} from "@/db/schema";
import { todayYmd } from "./dates";
import { formatVnd } from "./money";
import { pushTask, removeTaskEvent } from "./sync";
import { guessGroupId } from "./text";

// ---------------- Kiểu dữ liệu ----------------

export const ROLE_LABEL: Record<CrewRole | "retouch" | "other", string> = {
  photo: "Photo",
  makeup: "Makeup",
  video: "Quay phim",
  retouch: "Retouch",
  other: "Khác",
};

export type ShootInput = {
  id?: string;
  label: string;
  locationMode: LocationMode;
  date: string;
  time: string;
  durationMinutes: number | null;
  location: string;
  brideLocation: string;
  groomLocation: string;
  photoId: number | null;
  photoFee: number;
  makeupId: number | null;
  makeupFee: number;
  videoId: number | null;
  videoFee: number;
};

export type ContractInput = {
  id?: string;
  clientName: string;
  phone: string;
  packageId: number | null;
  totalAmount: number;
  notes: string;
  sourceTaskId?: string | null;
  deposit?: { amount: number; method: PaymentMethod } | null;
  shoots: ShootInput[];
};

/** Buổi chụp kèm ngày giờ và trạng thái thực tế (lấy theo công việc khi còn liên kết). */
export type ShootView = Shoot & { date: string | null; time: string | null; status: TaskStatus };

export type ContractRow = Contract & {
  paid: number;
  lastPaidAt: Date | null;
  shootCount: number;
  nextDate: string | null;
};

// ---------------- Đọc dữ liệu ----------------

export async function listPackages(onlyActive = false): Promise<ServicePackage[]> {
  const db = await getDb();
  return db
    .select()
    .from(servicePackages)
    .where(onlyActive ? eq(servicePackages.active, true) : undefined)
    .orderBy(asc(servicePackages.sortOrder), asc(servicePackages.id));
}

/** Tổng đã thu và lần thu gần nhất của từng hợp đồng. */
export async function paidTotals(type: "client_contract" | "partner_contract", ids: string[]) {
  const map = new Map<string, { paid: number; lastPaidAt: Date | null }>();
  if (!ids.length) return map;
  const db = await getDb();
  const rows = await db
    .select({
      id: paymentLogs.targetId,
      paid: sql<number>`coalesce(sum(${paymentLogs.amount}), 0)::bigint`,
      last: sql<string | null>`max(${paymentLogs.paidAt})`,
    })
    .from(paymentLogs)
    .where(and(eq(paymentLogs.targetType, type), inArray(paymentLogs.targetId, ids)))
    .groupBy(paymentLogs.targetId);
  for (const r of rows) map.set(r.id, { paid: Number(r.paid), lastPaidAt: r.last ? new Date(r.last) : null });
  return map;
}

export async function listContracts(): Promise<ContractRow[]> {
  const db = await getDb();
  const rows = await db.select().from(contracts).orderBy(desc(contracts.createdAt));
  const ids = rows.map((r) => r.id);
  const totals = await paidTotals("client_contract", ids);
  const shootRows = ids.length
    ? await db
        .select({ contractId: shoots.contractId, date: sql<string | null>`coalesce(${tasks.dueDate}, ${shoots.shootDate})` })
        .from(shoots)
        .leftJoin(tasks, eq(tasks.id, shoots.taskId))
        .where(inArray(shoots.contractId, ids))
    : [];
  const today = todayYmd();
  return rows.map((c) => {
    const mine = shootRows.filter((s) => s.contractId === c.id);
    const upcoming = mine.map((s) => s.date).filter((d): d is string => !!d && d >= today).sort();
    const t = totals.get(c.id);
    return { ...c, paid: t?.paid ?? 0, lastPaidAt: t?.lastPaidAt ?? null, shootCount: mine.length, nextDate: upcoming[0] ?? null };
  });
}

export async function getContract(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = await getDb();
  const [contract] = await db.select().from(contracts).where(eq(contracts.id, id));
  if (!contract) return null;
  const [shootRows, payments, payrollRows] = await Promise.all([
    db
      .select({ shoot: shoots, task: { dueDate: tasks.dueDate, dueTime: tasks.dueTime, status: tasks.status } })
      .from(shoots)
      .leftJoin(tasks, eq(tasks.id, shoots.taskId))
      .where(eq(shoots.contractId, id))
      .orderBy(asc(shoots.sortOrder)),
    db
      .select()
      .from(paymentLogs)
      .where(and(eq(paymentLogs.targetType, "client_contract"), eq(paymentLogs.targetId, id)))
      .orderBy(desc(paymentLogs.paidAt)),
    db
      .select()
      .from(payrolls)
      .innerJoin(shoots, eq(shoots.id, payrolls.shootId))
      .where(eq(shoots.contractId, id)),
  ]);
  const shootViews: ShootView[] = shootRows.map(({ shoot, task }) => ({
    ...shoot,
    date: task?.dueDate ?? shoot.shootDate,
    time: task?.dueTime ?? shoot.shootTime,
    status: task?.status ?? "todo",
  }));
  const paid = payments.reduce((s, p) => s + p.amount, 0);
  return {
    contract,
    shoots: shootViews,
    payments,
    payrolls: payrollRows.map((r) => r.payrolls),
    paid,
  };
}

export type ContractDetail = NonNullable<Awaited<ReturnType<typeof getContract>>>;

/** Hợp đồng đang gắn với một công việc (để hiện liên kết trong trang Công việc). */
export async function contractForTask(taskId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(taskId)) return null;
  const db = await getDb();
  const [row] = await db
    .select({ id: contracts.id, code: contracts.code })
    .from(shoots)
    .innerJoin(contracts, eq(contracts.id, shoots.contractId))
    .where(eq(shoots.taskId, taskId));
  if (row) return row;
  const [src] = await db
    .select({ id: contracts.id, code: contracts.code })
    .from(contracts)
    .where(eq(contracts.sourceTaskId, taskId));
  return src ?? null;
}

// ---------------- Lưu hợp đồng ----------------

async function nextContractCode(): Promise<string> {
  const db = await getDb();
  const today = todayYmd();
  const prefix = `MTK-${today.slice(2, 4)}${today.slice(5, 7)}-`;
  const rows = await db
    .select({ code: contracts.code })
    .from(contracts)
    .where(like(contracts.code, `${prefix}%`));
  const max = rows.reduce((m, r) => Math.max(m, Number(r.code.slice(prefix.length)) || 0), 0);
  return `${prefix}${String(max + 1).padStart(2, "0")}`;
}

function shootAddress(s: ShootInput) {
  if (s.locationMode === "bride_groom") {
    return [s.brideLocation && `Nhà Cô dâu: ${s.brideLocation}`, s.groomLocation && `Nhà Chú rể: ${s.groomLocation}`]
      .filter(Boolean)
      .join(" | ");
  }
  return s.location;
}

export const CREW_ROLES = ["photo", "makeup", "video"] as const;

/** Cột "đã nhận lịch" và "giờ nhận" của từng vai trong bảng shoots. */
export const CONFIRM_KEY = {
  photo: { flag: "crewConfirmedPhoto", at: "crewConfirmedPhotoAt" },
  makeup: { flag: "crewConfirmedMakeup", at: "crewConfirmedMakeupAt" },
  video: { flag: "crewConfirmedVideo", at: "crewConfirmedVideoAt" },
} as const;

type CrewIds = Pick<ShootInput, "photoId" | "makeupId" | "videoId">;
export type CrewConfirmed = Partial<Record<CrewRole, boolean>>;

function crewLine(s: CrewIds, names: Map<number, string>, confirmed: CrewConfirmed = {}) {
  return CREW_ROLES.map((r) => {
    const id = s[`${r}Id`];
    return id ? `${ROLE_LABEL[r]}: ${names.get(id) ?? "?"}${confirmed[r] ? " (Đã nhận)" : ""}` : null;
  })
    .filter(Boolean)
    .join(", ");
}

/** Mô tả của công việc ứng với một buổi chụp (cũng là mô tả sự kiện Google Calendar). */
export function shootTaskDescription(
  contractCode: string,
  packageName: string,
  s: CrewIds,
  names: Map<number, string>,
  confirmed: CrewConfirmed = {},
) {
  const crew = crewLine(s, names, confirmed);
  return [`Hợp đồng ${contractCode}`, `Gói: ${packageName}`, crew && `Ê-kíp: ${crew}`].filter(Boolean).join("\n");
}

export function validateContract(input: ContractInput): string | null {
  if (!input.clientName.trim()) return "Bạn nhập tên khách nhé.";
  if (input.totalAmount < 0) return "Tổng tiền chưa đúng.";
  if (input.deposit && input.deposit.amount > input.totalAmount && input.totalAmount > 0) {
    return "Tiền cọc đang lớn hơn tổng tiền hợp đồng.";
  }
  for (const [i, s] of input.shoots.entries()) {
    const name = `Buổi ${i + 1}`;
    if (s.date && !/^\d{4}-\d{2}-\d{2}$/.test(s.date)) return `${name}: ngày chưa đúng.`;
    if (s.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(s.time)) return `${name}: giờ chưa đúng.`;
    if (s.locationMode === "bride_groom" && (!s.brideLocation.trim() || !s.groomLocation.trim())) {
      return `${name}: phóng sự cưới cần đủ địa chỉ nhà Cô dâu và nhà Chú rể.`;
    }
    for (const r of ["photo", "makeup", "video"] as const) {
      if (s[`${r}Fee`] > 0 && !s[`${r}Id`]) return `${name}: có tiền công ${ROLE_LABEL[r]} nhưng chưa chọn người.`;
    }
  }
  return null;
}

/**
 * Lưu hợp đồng cùng các buổi chụp:
 * - mỗi buổi chụp tạo/sửa một công việc (hiện trong Lịch, đẩy lên Google Calendar),
 * - tiền công thợ thành các dòng lương "Chưa chi" (sửa tiền công thì sửa dòng chưa chi, dòng đã chi giữ nguyên),
 * - tiền cọc lúc tạo thành một đợt thu.
 */
export async function saveContract(input: ContractInput): Promise<{ id: string; warning: string | null }> {
  const db = await getDb();
  const [pkgRows, groups, staff] = await Promise.all([
    input.packageId ? db.select().from(servicePackages).where(eq(servicePackages.id, input.packageId)) : Promise.resolve([]),
    db.select().from(taskGroups),
    db.select({ id: people.id, name: people.name }).from(people),
  ]);
  const pkg = pkgRows[0];
  const names = new Map(staff.map((p) => [p.id, p.name]));
  const code = input.id ? null : await nextContractCode();

  const toPush: string[] = [];
  const toRemoveEvents: (string | null)[] = [];

  const contractId = await db.transaction(async (tx) => {
    // --- hợp đồng ---
    const base = {
      clientName: input.clientName.trim(),
      phone: input.phone.trim() || null,
      packageId: pkg?.id ?? null,
      packageName: pkg?.name ?? "Khác",
      locationMode: pkg?.locationMode ?? "single",
      totalAmount: input.totalAmount,
      notes: input.notes.trim() || null,
      updatedAt: new Date(),
    };
    let id: string;
    let contractCode: string;
    if (input.id) {
      const [row] = await tx
        .update(contracts)
        .set(base)
        .where(eq(contracts.id, input.id))
        .returning({ id: contracts.id, code: contracts.code });
      if (!row) throw new Error("Không tìm thấy hợp đồng này");
      id = row.id;
      contractCode = row.code;
    } else {
      const [row] = await tx
        .insert(contracts)
        .values({ ...base, code: code!, sourceTaskId: input.sourceTaskId ?? null })
        .returning({ id: contracts.id, code: contracts.code });
      id = row.id;
      contractCode = row.code;
      if (input.deposit && input.deposit.amount > 0) {
        await tx.insert(paymentLogs).values({
          targetType: "client_contract",
          targetId: id,
          amount: input.deposit.amount,
          method: input.deposit.method,
          note: "Đặt cọc khi tạo hợp đồng",
        });
      }
      // Việc "Tư vấn khách" đã chốt thành hợp đồng -> Xong.
      if (input.sourceTaskId) {
        await tx.update(tasks).set({ status: "done", updatedAt: new Date() }).where(eq(tasks.id, input.sourceTaskId));
        toPush.push(input.sourceTaskId);
      }
    }

    // --- buổi chụp ---
    const existing = await tx.select().from(shoots).where(eq(shoots.contractId, id));
    const keepIds = new Set(input.shoots.map((s) => s.id).filter(Boolean));
    for (const old of existing.filter((s) => !keepIds.has(s.id))) {
      // Buổi bị bỏ khỏi hợp đồng: xoá việc + lịch, xoá tiền công chưa chi.
      await tx.delete(payrolls).where(and(eq(payrolls.shootId, old.id), eq(payrolls.status, "unpaid")));
      if (old.taskId) {
        const [t] = await tx.delete(tasks).where(eq(tasks.id, old.taskId)).returning({ gcalEventId: tasks.gcalEventId });
        if (t) toRemoveEvents.push(t.gcalEventId);
      }
      await tx.delete(shoots).where(eq(shoots.id, old.id));
    }

    for (const [i, s] of input.shoots.entries()) {
      const prev = existing.find((e) => e.id === s.id);
      const label = s.label.trim();
      const address = shootAddress(s);
      // Thợ giữ nguyên thì giữ trạng thái đã nhận lịch; đổi người thì người mới phải xác nhận lại.
      const keep = (r: CrewRole) => !!prev && prev[`${r}Id`] === s[`${r}Id`] && prev[CONFIRM_KEY[r].flag];
      const confirmed: CrewConfirmed = { photo: keep("photo"), makeup: keep("makeup"), video: keep("video") };
      const taskValues = {
        title: `Chụp ${label || base.packageName} – ${base.clientName}`,
        description: shootTaskDescription(contractCode, base.packageName, s, names, confirmed),
        customerName: base.clientName,
        phone: base.phone,
        address: address || null,
        dueDate: s.date || null,
        dueTime: s.date && s.time ? s.time : null,
        durationMinutes: s.durationMinutes,
        assigneeId: s.photoId ?? s.videoId ?? s.makeupId ?? null,
        groupId: guessGroupId(`${label} ${base.packageName}`, groups),
        updatedAt: new Date(),
      };
      let taskId = prev?.taskId ?? null;
      if (taskId) {
        const [t] = await tx.update(tasks).set(taskValues).where(eq(tasks.id, taskId)).returning({ id: tasks.id });
        if (!t) taskId = null;
      }
      if (!taskId) {
        const [t] = await tx.insert(tasks).values({ ...taskValues, source: "manual" }).returning({ id: tasks.id });
        taskId = t.id;
      }
      toPush.push(taskId);

      const shootValues = {
        contractId: id,
        taskId,
        sortOrder: i,
        label: label || null,
        locationMode: s.locationMode,
        shootDate: s.date || null,
        shootTime: s.date && s.time ? s.time : null,
        durationMinutes: s.durationMinutes,
        location: s.locationMode === "single" ? s.location.trim() || null : null,
        brideLocation: s.locationMode === "bride_groom" ? s.brideLocation.trim() || null : null,
        groomLocation: s.locationMode === "bride_groom" ? s.groomLocation.trim() || null : null,
        photoId: s.photoId,
        photoFee: s.photoId ? s.photoFee : 0,
        makeupId: s.makeupId,
        makeupFee: s.makeupId ? s.makeupFee : 0,
        videoId: s.videoId,
        videoFee: s.videoId ? s.videoFee : 0,
        payrollSynced: true,
      };
      let shootId: string;
      if (prev) {
        // Đổi người thì người mới phải xác nhận lại.
        await tx
          .update(shoots)
          .set({
            ...shootValues,
            crewConfirmedPhoto: !!confirmed.photo,
            crewConfirmedPhotoAt: confirmed.photo ? prev.crewConfirmedPhotoAt : null,
            crewConfirmedMakeup: !!confirmed.makeup,
            crewConfirmedMakeupAt: confirmed.makeup ? prev.crewConfirmedMakeupAt : null,
            crewConfirmedVideo: !!confirmed.video,
            crewConfirmedVideoAt: confirmed.video ? prev.crewConfirmedVideoAt : null,
          })
          .where(eq(shoots.id, prev.id));
        shootId = prev.id;
      } else {
        const [row] = await tx
          .insert(shoots)
          .values({ ...shootValues, shareToken: randomBytes(12).toString("base64url") })
          .returning({ id: shoots.id });
        shootId = row.id;
      }

      // --- tiền công -> bảng lương ---
      const rows = await tx.select().from(payrolls).where(eq(payrolls.shootId, shootId));
      for (const role of ["photo", "makeup", "video"] as const) {
        const personId = s[`${role}Id`];
        const fee = personId ? s[`${role}Fee`] : 0;
        const mine = rows.filter((r) => r.role === role);
        const paid = mine.filter((r) => r.status === "paid");
        const unpaid = mine.filter((r) => r.status === "unpaid");
        const description = `${ROLE_LABEL[role]} · ${label || base.packageName} – ${base.clientName}${s.date ? ` · ${s.date.split("-").reverse().join("/")}` : ""}`;
        if (paid.length) {
          // Đã chi rồi thì không tự sửa nữa, tránh cộng trùng.
          if (unpaid.length) await tx.delete(payrolls).where(inArray(payrolls.id, unpaid.map((r) => r.id)));
          continue;
        }
        if (!fee || !personId) {
          if (unpaid.length) await tx.delete(payrolls).where(inArray(payrolls.id, unpaid.map((r) => r.id)));
          continue;
        }
        if (unpaid.length) {
          await tx.update(payrolls).set({ personId, amount: fee, description }).where(eq(payrolls.id, unpaid[0].id));
          if (unpaid.length > 1) await tx.delete(payrolls).where(inArray(payrolls.id, unpaid.slice(1).map((r) => r.id)));
        } else {
          await tx.insert(payrolls).values({ personId, role, shootId, amount: fee, description });
        }
      }
    }
    return id;
  });

  // Ngoài transaction: đồng bộ Google Calendar (lỗi không làm hỏng việc lưu).
  for (const ev of toRemoveEvents) await removeTaskEvent(ev);
  let warning: string | null = null;
  for (const t of toPush) warning = (await pushTask(t)) ?? warning;
  return { id: contractId, warning };
}

export async function deleteContract(id: string) {
  const db = await getDb();
  const own = await db.select().from(shoots).where(eq(shoots.contractId, id));
  const events: (string | null)[] = [];
  await db.transaction(async (tx) => {
    for (const s of own) {
      await tx.delete(payrolls).where(and(eq(payrolls.shootId, s.id), eq(payrolls.status, "unpaid")));
      if (s.taskId) {
        const [t] = await tx.delete(tasks).where(eq(tasks.id, s.taskId)).returning({ gcalEventId: tasks.gcalEventId });
        if (t) events.push(t.gcalEventId);
      }
    }
    await tx.delete(paymentLogs).where(and(eq(paymentLogs.targetType, "client_contract"), eq(paymentLogs.targetId, id)));
    await tx.delete(contracts).where(eq(contracts.id, id));
  });
  for (const ev of events) await removeTaskEvent(ev);
}

// ---------------- Thu tiền ----------------

export async function recordPayment(p: {
  targetType: "client_contract" | "partner_contract";
  targetId: string;
  amount: number;
  method: PaymentMethod;
  note?: string | null;
}): Promise<PaymentLog> {
  const db = await getDb();
  const [row] = await db
    .insert(paymentLogs)
    .values({ ...p, note: p.note?.trim() || null })
    .returning();
  return row;
}

export async function deletePayment(id: number) {
  const db = await getDb();
  await db.delete(paymentLogs).where(eq(paymentLogs.id, id));
}

// ---------------- Lương & chi phí ----------------

export type PayrollRow = Payroll & { personName: string | null };

export async function listPayrolls(): Promise<PayrollRow[]> {
  const db = await getDb();
  const rows = await db
    .select({ p: payrolls, name: people.name })
    .from(payrolls)
    .leftJoin(people, eq(people.id, payrolls.personId))
    .orderBy(desc(payrolls.createdAt));
  return rows.map((r) => ({ ...r.p, personName: r.name }));
}

export async function payPayroll(ids: number[]) {
  if (!ids.length) return;
  const db = await getDb();
  await db
    .update(payrolls)
    .set({ status: "paid", paidAt: new Date() })
    .where(and(inArray(payrolls.id, ids), eq(payrolls.status, "unpaid")));
}

export async function unpayPayroll(id: number) {
  const db = await getDb();
  await db.update(payrolls).set({ status: "unpaid", paidAt: null }).where(eq(payrolls.id, id));
}

export function crewSummary(s: Pick<Shoot, "photoId" | "makeupId" | "videoId">, staff: Person[]) {
  return (["photo", "makeup", "video"] as const)
    .map((r) => {
      const id = s[`${r}Id`];
      const p = id ? staff.find((x) => x.id === id) : null;
      return p ? `${ROLE_LABEL[r]}: ${p.name}` : null;
    })
    .filter(Boolean)
    .join(" · ");
}

// ---------------- Link gửi thợ ----------------

/** Giá trị "vai" trong link gửi thợ: ?vai=photo|makeup|quay */
export const VAI_PARAM: Record<CrewRole, string> = { photo: "photo", makeup: "makeup", video: "quay" };
export function roleFromVai(vai: string | undefined): CrewRole | null {
  return (CREW_ROLES.find((r) => VAI_PARAM[r] === vai) as CrewRole | undefined) ?? null;
}

export function crewLinkPath(shootId: string, role: CrewRole, token: string) {
  return `/tho/${shootId}?vai=${VAI_PARAM[role]}&t=${encodeURIComponent(token)}`;
}

function sameToken(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export type CrewMember = { role: CrewRole; personId: number; name: string; phone: string | null; confirmed: boolean; confirmedAt: Date | null };

function crewMembers(s: Shoot, staff: Pick<Person, "id" | "name" | "phone">[]): CrewMember[] {
  return CREW_ROLES.flatMap((r) => {
    const id = s[`${r}Id`];
    if (!id) return [];
    const p = staff.find((x) => x.id === id);
    return [
      {
        role: r,
        personId: id,
        name: p?.name ?? "?",
        phone: p?.phone ?? null,
        confirmed: s[CONFIRM_KEY[r].flag],
        confirmedAt: s[CONFIRM_KEY[r].at],
      },
    ];
  });
}

/**
 * Dữ liệu cho trang thợ xem (/tho/[id]). Trả null nếu mã bí mật sai hoặc vai đó chưa có người.
 * Cố ý KHÔNG trả về tiền công, tổng tiền hợp đồng hay ghi chú hợp đồng.
 */
export async function getCrewShoot(shootId: string, role: CrewRole, token: string) {
  if (!/^[0-9a-f-]{36}$/i.test(shootId) || !token) return null;
  const db = await getDb();
  const [row] = await db
    .select({
      shoot: shoots,
      contract: { code: contracts.code, clientName: contracts.clientName, phone: contracts.phone, packageName: contracts.packageName },
      task: { dueDate: tasks.dueDate, dueTime: tasks.dueTime, status: tasks.status, durationMinutes: tasks.durationMinutes },
    })
    .from(shoots)
    .innerJoin(contracts, eq(contracts.id, shoots.contractId))
    .leftJoin(tasks, eq(tasks.id, shoots.taskId))
    .where(eq(shoots.id, shootId));
  if (!row || !sameToken(row.shoot.shareToken, token)) return null;
  const s = row.shoot;
  if (!s[`${role}Id`]) return null;
  const ids = CREW_ROLES.map((r) => s[`${r}Id`]).filter((x): x is number => !!x);
  const staff = await db.select({ id: people.id, name: people.name, phone: people.phone }).from(people).where(inArray(people.id, ids));
  const crew = crewMembers(s, staff);
  return {
    shootId: s.id,
    role,
    me: crew.find((c) => c.role === role)!,
    crew,
    contractCode: row.contract.code,
    clientName: row.contract.clientName,
    clientPhone: row.contract.phone,
    packageName: row.contract.packageName,
    label: s.label,
    date: row.task?.dueDate ?? s.shootDate,
    time: row.task?.dueTime ?? s.shootTime,
    durationMinutes: row.task?.durationMinutes ?? s.durationMinutes,
    status: (row.task?.status ?? "todo") as TaskStatus,
    locationMode: s.locationMode,
    location: s.location,
    brideLocation: s.brideLocation,
    groomLocation: s.groomLocation,
  };
}
export type CrewShoot = NonNullable<Awaited<ReturnType<typeof getCrewShoot>>>;

/** Thợ bấm "Xác nhận đã nhận lịch": lưu giờ nhận, cập nhật mô tả công việc và Google Calendar. */
export async function confirmCrew(shootId: string, role: CrewRole, token: string): Promise<boolean> {
  const view = await getCrewShoot(shootId, role, token);
  if (!view || view.status === "cancelled") return false;
  if (view.me.confirmed) return true;
  const db = await getDb();
  const [s] = await db
    .update(shoots)
    .set({ [CONFIRM_KEY[role].flag]: true, [CONFIRM_KEY[role].at]: new Date() })
    .where(eq(shoots.id, shootId))
    .returning();
  if (s?.taskId) {
    const confirmed: CrewConfirmed = { photo: s.crewConfirmedPhoto, makeup: s.crewConfirmedMakeup, video: s.crewConfirmedVideo };
    const names = new Map(view.crew.map((c) => [c.personId, c.name]));
    await db
      .update(tasks)
      .set({ description: shootTaskDescription(view.contractCode, view.packageName, s, names, confirmed), updatedAt: new Date() })
      .where(eq(tasks.id, s.taskId));
    await pushTask(s.taskId);
  }
  return true;
}

/** Ê-kíp của các công việc thuộc hợp đồng (để hiện "Photo: Kiên ✓" trong Lịch và Công việc). */
export async function crewForTasks(taskIds: string[]): Promise<Map<string, CrewMember[]>> {
  const map = new Map<string, CrewMember[]>();
  if (!taskIds.length) return map;
  const db = await getDb();
  const rows = await db.select().from(shoots).where(inArray(shoots.taskId, taskIds));
  if (!rows.length) return map;
  const staff = await db.select({ id: people.id, name: people.name, phone: people.phone }).from(people);
  for (const s of rows) {
    const crew = crewMembers(s, staff);
    if (s.taskId && crew.length) map.set(s.taskId, crew);
  }
  return map;
}

export function feeTotal(s: Pick<Shoot, "photoFee" | "makeupFee" | "videoFee">) {
  return s.photoFee + s.makeupFee + s.videoFee;
}

export { formatVnd };
