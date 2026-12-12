import "server-only";
import { and, asc, eq, gt, gte, inArray, isNotNull, isNull, lte, ne, notExists, or } from "drizzle-orm";
import { getDb } from "@/db";
import { contracts, expenses, partnerContracts, partnerLineItems, paymentLogs, payrolls, people, shoots, tasks, type CrewRole, type TaskStatus } from "@/db/schema";
import { CONFIRM_KEY, CREW_ROLES, listContracts } from "./contracts";
import { toYmd, vnDateTime } from "./dates";
import { listPartners } from "./partners";

/** "2026-12" + n tháng. */
export function addMonths(ym: string, n: number): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Ngày cuối của tháng "2026-12" → "2026-12-31". */
export function monthEnd(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m, 0));
  return `${ym}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

export type MonthStat = { key: string; client: number; partner: number; payroll: number; other: number };
export type PackageSlice = { name: string; value: number };

export type DashboardMoney = {
  months: MonthStat[];
  packages: PackageSlice[];
  clientDebt: number;
  clientDebtCount: number;
  partnerDebt: number;
  partnerDebtCount: number;
  payrollDebt: number;
  payrollDebtPeople: number;
  /** Show có đơn giá nhưng chưa bấm "Đã thanh toán" (chưa tính vào doanh thu) */
  unpaidShows: UnpaidShow[];
  unpaidTotal: number;
};

export type UnpaidShow = {
  id: string;
  title: string;
  kind: "studio" | "partner";
  shop: string | null;
  customer: string | null;
  date: string | null;
  time: string | null;
  status: TaskStatus;
  price: number;
};

/**
 * Số liệu tiền cho trang Tổng quan.
 * Doanh thu khách = tiền hợp đồng thực nhận (theo ngày thu) + đơn giá việc của tiệm ĐÃ THANH TOÁN (theo ngày chụp).
 * Doanh thu đối tác = show của tiệm ĐÃ THANH TOÁN + phụ phí / công chụp nhập tay, theo ngày làm.
 * Show có đơn giá mà chưa thanh toán nằm riêng ở unpaidShows.
 * Chi = lương đã chi (theo ngày chi) + chi phí khác (theo ngày chi).
 */
export async function dashboardMoney(today: string, monthCount = 6): Promise<DashboardMoney> {
  const thisMonth = today.slice(0, 7);
  const keys = Array.from({ length: monthCount }, (_, i) => addMonths(thisMonth, i - monthCount + 1));
  const startYmd = `${keys[0]}-01`;
  const start = vnDateTime(startYmd, "00:00");
  const db = await getDb();

  // Chạy thành 2 nhóm để không chiếm quá nhiều kết nối cơ sở dữ liệu cùng lúc.
  const [contractRows, partnerRows] = [await listContracts(), await listPartners()];
  const endYmd = monthEnd(thisMonth);
  const [pays, paidPayrolls, unpaid, exp] = await Promise.all([
    db
      .select({ type: paymentLogs.targetType, targetId: paymentLogs.targetId, amount: paymentLogs.amount, paidAt: paymentLogs.paidAt })
      .from(paymentLogs)
      .where(and(gte(paymentLogs.paidAt, start), eq(paymentLogs.targetType, "client_contract"))),
    db
      .select({ amount: payrolls.amount, paidAt: payrolls.paidAt })
      .from(payrolls)
      .where(and(eq(payrolls.status, "paid"), gte(payrolls.paidAt, start))),
    db.select({ amount: payrolls.amount, personId: payrolls.personId }).from(payrolls).where(eq(payrolls.status, "unpaid")),
    db.select({ amount: expenses.amount, spentOn: expenses.spentOn }).from(expenses).where(gte(expenses.spentOn, startYmd)),
  ]);
  const notContractShoot = notExists(db.select({ one: shoots.id }).from(shoots).where(eq(shoots.taskId, tasks.id)));
  const [partnerItems, pricedTasks, unpaidRows] = await Promise.all([
    db
      .select({ amount: partnerLineItems.amount, workDate: partnerLineItems.workDate, createdAt: partnerLineItems.createdAt })
      .from(partnerLineItems)
      .leftJoin(tasks, eq(tasks.id, partnerLineItems.taskId))
      .where(
        and(
          or(isNull(partnerLineItems.taskId), isNotNull(tasks.paidAt)),
          or(and(gte(partnerLineItems.workDate, startYmd), lte(partnerLineItems.workDate, endYmd)), and(isNull(partnerLineItems.workDate), gte(partnerLineItems.createdAt, start))),
        ),
      ),
    // Việc của tiệm có đơn giá, không phải buổi chụp của hợp đồng (tiền đó đã tính theo hợp đồng).
    db
      .select({ amount: tasks.price, dueDate: tasks.dueDate })
      .from(tasks)
      .where(
        and(
          eq(tasks.kind, "studio"),
          gt(tasks.price, 0),
          ne(tasks.status, "cancelled"),
          isNotNull(tasks.paidAt),
          gte(tasks.dueDate, startYmd),
          lte(tasks.dueDate, endYmd),
          notContractShoot,
        ),
      ),
    db
      .select({
        id: tasks.id,
        title: tasks.title,
        kind: tasks.kind,
        shop: partnerContracts.shopName,
        customer: tasks.customerName,
        bride: tasks.brideName,
        groom: tasks.groomName,
        date: tasks.dueDate,
        time: tasks.dueTime,
        status: tasks.status,
        price: tasks.price,
      })
      .from(tasks)
      .leftJoin(partnerContracts, eq(partnerContracts.id, tasks.partnerId))
      .where(and(gt(tasks.price, 0), ne(tasks.status, "cancelled"), isNull(tasks.paidAt), notContractShoot))
      .orderBy(asc(tasks.dueDate), asc(tasks.dueTime)),
  ]);

  const months = new Map<string, MonthStat>(keys.map((k) => [k, { key: k, client: 0, partner: 0, payroll: 0, other: 0 }]));
  const pkgOf = new Map(contractRows.map((c) => [c.id, c.packageName]));
  const pkg = new Map<string, number>();
  const addPkg = (name: string, amount: number) => pkg.set(name, (pkg.get(name) ?? 0) + amount);
  for (const p of pays) {
    const m = months.get(toYmd(p.paidAt).slice(0, 7));
    if (!m) continue;
    m.client += p.amount;
    addPkg(pkgOf.get(p.targetId) ?? "Khác", p.amount);
  }
  for (const t of pricedTasks) {
    const m = t.dueDate && months.get(t.dueDate.slice(0, 7));
    if (!m) continue;
    m.client += t.amount;
    addPkg("Việc lẻ của tiệm", t.amount);
  }
  for (const i of partnerItems) {
    const m = months.get((i.workDate ?? toYmd(i.createdAt)).slice(0, 7));
    if (!m) continue;
    m.partner += i.amount;
    addPkg("Đối tác (tiệm)", i.amount);
  }
  for (const p of paidPayrolls) {
    const m = p.paidAt && months.get(toYmd(p.paidAt).slice(0, 7));
    if (m) m.payroll += p.amount;
  }
  for (const e of exp) {
    const m = months.get(e.spentOn.slice(0, 7));
    if (m) m.other += e.amount;
  }

  const owing = contractRows.filter((c) => c.status !== "cancelled" && c.totalAmount - c.paid > 0);
  const partnerOwing = partnerRows.filter((p) => p.total - p.paid > 0);

  return {
    months: keys.map((k) => months.get(k)!),
    packages: [...pkg.entries()].map(([name, value]) => ({ name, value })).filter((s) => s.value > 0).sort((a, b) => b.value - a.value),
    clientDebt: owing.reduce((s, c) => s + c.totalAmount - c.paid, 0),
    clientDebtCount: owing.length,
    partnerDebt: partnerOwing.reduce((s, p) => s + p.total - p.paid, 0),
    partnerDebtCount: partnerOwing.length,
    payrollDebt: unpaid.reduce((s, p) => s + p.amount, 0),
    payrollDebtPeople: new Set(unpaid.map((p) => p.personId ?? 0)).size,
    unpaidShows: unpaidRows.map((u) => ({
      id: u.id,
      title: u.title,
      kind: u.kind,
      shop: u.shop,
      customer: u.customer ?? ([u.bride, u.groom].filter(Boolean).join(" & ") || null),
      date: u.date,
      time: u.time,
      status: u.status,
      price: u.price,
    })),
    unpaidTotal: unpaidRows.reduce((s, u) => s + u.price, 0),
  };
}

export type ScheduleCrew = { role: CrewRole; name: string; phone: string | null; confirmed: boolean };
export type ScheduleRow = {
  shootId: string;
  shareToken: string;
  taskId: string | null;
  contractId: string;
  code: string;
  clientName: string;
  clientPhone: string | null;
  packageName: string;
  label: string | null;
  date: string;
  time: string | null;
  durationMinutes: number | null;
  status: TaskStatus;
  locationMode: "single" | "bride_groom";
  location: string | null;
  brideLocation: string | null;
  groomLocation: string | null;
  crew: ScheduleCrew[];
};

/** Các buổi chụp có ngày nằm trong [from, to], xếp theo ngày giờ. Bỏ hợp đồng đã huỷ. */
export async function shootSchedule(from: string, to: string): Promise<ScheduleRow[]> {
  const db = await getDb();
  const rows = await db
    .select({
      shoot: shoots,
      contract: { code: contracts.code, clientName: contracts.clientName, phone: contracts.phone, packageName: contracts.packageName, status: contracts.status },
      task: { dueDate: tasks.dueDate, dueTime: tasks.dueTime, status: tasks.status, durationMinutes: tasks.durationMinutes },
    })
    .from(shoots)
    .innerJoin(contracts, eq(contracts.id, shoots.contractId))
    .leftJoin(tasks, eq(tasks.id, shoots.taskId))
    .where(
      or(
        and(gte(tasks.dueDate, from), lte(tasks.dueDate, to)),
        and(isNull(tasks.dueDate), gte(shoots.shootDate, from), lte(shoots.shootDate, to)),
      ),
    )
    .orderBy(asc(shoots.sortOrder));
  const inRange = rows
    .map((r) => ({ ...r, date: r.task?.dueDate ?? r.shoot.shootDate }))
    .filter((r) => r.contract.status !== "cancelled" && r.date && r.date >= from && r.date <= to);
  const ids = [...new Set(inRange.flatMap((r) => CREW_ROLES.map((k) => r.shoot[`${k}Id`]).filter((x): x is number => !!x)))];
  const staff = ids.length ? await db.select({ id: people.id, name: people.name, phone: people.phone }).from(people).where(inArray(people.id, ids)) : [];
  return inRange
    .map((r): ScheduleRow => {
      const s = r.shoot;
      return {
        shootId: s.id,
        shareToken: s.shareToken,
        taskId: s.taskId,
        contractId: s.contractId,
        code: r.contract.code,
        clientName: r.contract.clientName,
        clientPhone: r.contract.phone,
        packageName: r.contract.packageName,
        label: s.label,
        date: r.date!,
        time: r.task?.dueTime ?? s.shootTime,
        durationMinutes: r.task?.durationMinutes ?? s.durationMinutes,
        status: (r.task?.status ?? "todo") as TaskStatus,
        locationMode: s.locationMode,
        location: s.location,
        brideLocation: s.brideLocation,
        groomLocation: s.groomLocation,
        crew: CREW_ROLES.flatMap((k) => {
          const pid = s[`${k}Id`];
          if (!pid) return [];
          const p = staff.find((x) => x.id === pid);
          return [{ role: k, name: p?.name ?? "?", phone: p?.phone ?? null, confirmed: s[CONFIRM_KEY[k].flag] }];
        }),
      };
    })
    .sort((a, b) => (a.date + (a.time ?? "99")).localeCompare(b.date + (b.time ?? "99")));
}

