import Link from "next/link";
import { setTaskPaid, setTaskStatus } from "@/app/actions";
import { CrewShare } from "@/components/crew-share";
import { MoneyText } from "@/components/money-text";
import { PageHeader, SectionTitle } from "@/components/page-header";
import { RevenueChart } from "@/components/revenue-chart";
import { EmptyState, STATUS_LABEL, STATUS_STYLE } from "@/components/task-bits";
import { crewLinkPath } from "@/lib/contracts";
import { CREW_ROLE_LABEL } from "@/lib/crew-message";
import { addMonths, dashboardMoney, monthEnd, shootSchedule } from "@/lib/dashboard";
import { MONTH_NAMES, shortDate, todayYmd, weekdayLong, weekdayShort } from "@/lib/dates";
import { listTasks } from "@/lib/data";
import { formatVnd } from "@/lib/money";
import { crmOrigin } from "@/lib/price-lists";
import { withTimeout } from "@/lib/timeout";

const monthLabel = (ym: string) => `${MONTH_NAMES[Number(ym.slice(5)) - 1]}/${ym.slice(0, 4)}`;
const monthShort = (ym: string) => MONTH_NAMES[Number(ym.slice(5)) - 1];
const pctOf = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 100) : 0);

const MONTH_FILTERS = [
  ["ca-hai", "Tháng này & sau"],
  ["nay", "Tháng này"],
  ["sau", "Tháng sau"],
] as const;
const STATUS_FILTERS = [
  ["mo", "Chưa xong"],
  ["xong", "Đã xong"],
  ["tat-ca", "Tất cả"],
] as const;

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ thang?: string; tt?: string }> }) {
  const sp = await searchParams;
  const thang = MONTH_FILTERS.some(([k]) => k === sp.thang) ? sp.thang! : "ca-hai";
  const tt = STATUS_FILTERS.some(([k]) => k === sp.tt) ? sp.tt! : "mo";

  const today = todayYmd();
  const thisMonth = today.slice(0, 7);
  const nextMonth = addMonths(thisMonth, 1);
  const from = thang === "sau" ? `${nextMonth}-01` : `${thisMonth}-01`;
  const to = thang === "nay" ? monthEnd(thisMonth) : monthEnd(nextMonth);

  const [money, schedule, overdue, origin] = await Promise.all([
    withTimeout(dashboardMoney(today), 15_000, "tong-quan/tien"),
    withTimeout(shootSchedule(from, to), 15_000, "tong-quan/lich-chup"),
    withTimeout(listTasks({ statuses: ["todo", "doing"], to: today }), 15_000, "tong-quan/viec"),
    crmOrigin(),
  ]);
  const overdueCount = overdue.filter((t) => t.dueDate && t.dueDate < today).length;

  const cur = money.months[money.months.length - 1];
  const prev = money.months[money.months.length - 2];
  const revenue = cur.client + cur.partner;
  const prevRevenue = prev.client + prev.partner;
  const change = prevRevenue > 0 ? Math.round(((revenue - prevRevenue) / prevRevenue) * 100) : null;

  const shown = schedule.filter((s) =>
    tt === "tat-ca" ? true : tt === "xong" ? s.status === "done" : s.status === "todo" || s.status === "doing",
  );
  const qs = (k: "thang" | "tt", v: string) => {
    const p = new URLSearchParams({ thang, tt, [k]: v });
    if (p.get("thang") === "ca-hai") p.delete("thang");
    if (p.get("tt") === "mo") p.delete("tt");
    const s = p.toString();
    return s ? `/?${s}#lich-chup` : "/#lich-chup";
  };

  const kpis: { label: string; value: React.ReactNode; sub: React.ReactNode; href?: string; tone?: string }[] = [
    {
      label: `Doanh thu ${monthShort(thisMonth).toLowerCase()}`,
      value: <MoneyText value={revenue} />,
      sub: (
        <>
          Tháng trước <span className="whitespace-nowrap">{formatVnd(prevRevenue)}</span>
          {change !== null && (
            <span className={`ml-1 font-semibold ${change >= 0 ? "text-ok" : "text-danger"}`}>
              {change >= 0 ? "▲" : "▼"} {Math.abs(change)}%
            </span>
          )}
        </>
      ),
    },
    { label: "Khách Studio", value: `${pctOf(cur.client, revenue)}%`, sub: `${formatVnd(cur.client)} tháng này`, href: "/hop-dong" },
    { label: "Tiệm / Đối tác", value: `${pctOf(cur.partner, revenue)}%`, sub: `${formatVnd(cur.partner)} tháng này`, href: "/doi-tac" },
    {
      label: "Khách còn nợ",
      value: <MoneyText value={money.clientDebt} />,
      sub: money.clientDebtCount ? `${money.clientDebtCount} hợp đồng` : "Không ai nợ",
      href: "/hop-dong?loc=no",
      tone: money.clientDebt > 0 ? "text-danger" : "text-ok",
    },
    {
      label: "Đối tác còn nợ",
      value: <MoneyText value={money.partnerDebt} />,
      sub: money.partnerDebtCount ? `${money.partnerDebtCount} tiệm` : "Không tiệm nào nợ",
      href: "/doi-tac?loc=no",
      tone: money.partnerDebt > 0 ? "text-danger" : "text-ok",
    },
    {
      label: "Nợ lương",
      value: <MoneyText value={money.payrollDebt} />,
      sub: money.payrollDebt ? `${money.payrollDebtPeople} người chưa nhận` : "Đã trả hết",
      href: "/luong",
      tone: money.payrollDebt > 0 ? "text-warn" : "text-ok",
    },
  ];

  const chartMonths = money.months.map((m) => ({
    key: m.key,
    label: monthShort(m.key),
    client: m.client,
    partner: m.partner,
    cost: m.payroll + m.other,
  }));
  const tableMonths = [...money.months].reverse();
  const sum = (f: (m: (typeof money.months)[number]) => number) => money.months.reduce((s, m) => s + f(m), 0);

  return (
    <>
      <PageHeader eyebrow={`${weekdayLong(today)}, ${shortDate(today)}`} title="Tổng quan" />

      {overdueCount > 0 && (
        <Link href="/viec?han=qua-han" className="mb-6 flex items-center gap-2 rounded-xl bg-danger-bg px-4 py-3 text-sm text-danger">
          <strong>{overdueCount} việc quá hạn</strong>
          <span className="ml-auto underline underline-offset-4">Xem</span>
        </Link>
      )}

      <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-3">
        {kpis.map((k) => {
          const body = (
            <>
              <span className="block text-xs text-muted sm:text-sm">{k.label}</span>
              <span className={`mt-1 block text-lg font-bold tabular-nums sm:text-2xl ${k.tone ?? ""}`}>{k.value}</span>
              <span className="mt-1 block text-[0.72rem] text-muted sm:text-xs">{k.sub}</span>
            </>
          );
          return k.href ? (
            <Link key={k.label} href={k.href} className="card p-3 transition-colors hover:bg-bg-alt sm:p-4">
              {body}
            </Link>
          ) : (
            <div key={k.label} className="card p-3 sm:p-4">
              {body}
            </div>
          );
        })}
      </div>

      <section className="mb-8" id="chua-thanh-toan">
        <SectionTitle count={money.unpaidShows.length} tone={money.unpaidShows.length ? "danger" : undefined}>
          Chưa thanh toán
        </SectionTitle>
        {money.unpaidShows.length === 0 ? (
          <EmptyState>Không có show nào chưa thanh toán.</EmptyState>
        ) : (
          <div className="card divide-y divide-line">
            <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3">
              <span className="text-sm text-muted">Chưa tính vào doanh thu. Bấm &quot;Đã thanh toán&quot; khi khách / tiệm trả tiền.</span>
              <strong className="text-lg text-warn tabular-nums">{formatVnd(money.unpaidTotal)}</strong>
            </div>
            {money.unpaidShows.map((u) => {
              const done = u.status === "done";
              return (
                <div key={u.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-3">
                  <span className="w-20 shrink-0 text-sm text-muted tabular-nums">
                    {u.date ? shortDate(u.date) : "Chưa có ngày"}
                    {u.time ? <span className="block text-xs">{u.time}</span> : null}
                  </span>
                  <Link href={`/viec/${u.id}`} className="min-w-0 flex-1 basis-48 hover:underline">
                    <span className="block font-medium">{u.title}</span>
                    <span className="block text-xs text-muted">
                      {u.kind === "partner" ? `Đối tác: ${u.shop ?? "—"}` : u.customer ? `Khách: ${u.customer}` : "Việc của tiệm"}
                    </span>
                  </Link>
                  <span className={`chip ${done ? "bg-ok-bg text-ok" : "bg-bg-alt text-muted"}`}>{done ? "Đã làm xong" : "Chưa làm"}</span>
                  <strong className="tabular-nums">{formatVnd(u.price)}</strong>
                  <form action={setTaskPaid.bind(null, u.id, true)}>
                    <button className="btn btn-primary btn-sm">Đã thanh toán</button>
                  </form>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="mb-8">
        <SectionTitle>Doanh thu 6 tháng</SectionTitle>
        <RevenueChart months={chartMonths} slices={money.packages} sliceTitle="6 tháng gần nhất" />
      </section>

      <section className="mb-8">
        <SectionTitle>Doanh thu theo tháng</SectionTitle>
        <div className="card overflow-x-auto">
          <table className="w-full text-sm whitespace-nowrap tabular-nums">
            <thead>
              <tr className="border-b border-line text-left text-xs text-muted">
                <th className="px-4 py-2.5 font-semibold">Tháng</th>
                <th className="px-3 py-2.5 text-right font-semibold">Khách</th>
                <th className="px-3 py-2.5 text-right font-semibold">Đối tác</th>
                <th className="px-3 py-2.5 text-right font-semibold">Tổng thu</th>
                <th className="px-3 py-2.5 text-right font-semibold">Chi</th>
                <th className="px-4 py-2.5 text-right font-semibold">Còn lại</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {tableMonths.map((m) => {
                const rev = m.client + m.partner;
                const cost = m.payroll + m.other;
                return (
                  <tr key={m.key} className={m.key === thisMonth ? "font-semibold" : ""}>
                    <td className="px-4 py-2.5">{monthLabel(m.key)}</td>
                    <td className="px-3 py-2.5 text-right">{formatVnd(m.client)}</td>
                    <td className="px-3 py-2.5 text-right">{formatVnd(m.partner)}</td>
                    <td className="px-3 py-2.5 text-right">{formatVnd(rev)}</td>
                    <td className="px-3 py-2.5 text-right text-muted" title={`Lương ${formatVnd(m.payroll)} + chi phí ${formatVnd(m.other)}`}>
                      {formatVnd(cost)}
                    </td>
                    <td className={`px-4 py-2.5 text-right ${rev - cost < 0 ? "text-danger" : ""}`}>{formatVnd(rev - cost)}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-line font-bold">
                <td className="px-4 py-2.5">Cộng 6 tháng</td>
                <td className="px-3 py-2.5 text-right">{formatVnd(sum((m) => m.client))}</td>
                <td className="px-3 py-2.5 text-right">{formatVnd(sum((m) => m.partner))}</td>
                <td className="px-3 py-2.5 text-right">{formatVnd(sum((m) => m.client + m.partner))}</td>
                <td className="px-3 py-2.5 text-right">{formatVnd(sum((m) => m.payroll + m.other))}</td>
                <td className="px-4 py-2.5 text-right">{formatVnd(sum((m) => m.client + m.partner - m.payroll - m.other))}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="mt-2 text-xs text-muted">Chỉ tính show đã thanh toán. Khách = tiền hợp đồng đã thu (theo ngày thu) + show của tiệm đã thanh toán (theo ngày chụp). Đối tác = show của tiệm đối tác đã thanh toán + phụ phí (theo ngày làm). Chi = lương đã chi + chi phí khác.</p>
      </section>

      <section id="lich-chup" className="scroll-mt-6">
        <SectionTitle count={shown.length}>Lịch chụp</SectionTitle>
        <div className="mb-4 flex flex-wrap gap-2">
          <div className="inline-flex rounded-full border border-line p-0.5 text-sm font-semibold">
            {MONTH_FILTERS.map(([k, label]) => (
              <Link key={k} href={qs("thang", k)} scroll={false} className={`rounded-full px-3 py-1.5 ${thang === k ? "bg-inv text-on-inv" : "text-muted"}`}>
                {label}
              </Link>
            ))}
          </div>
          <div className="inline-flex rounded-full border border-line p-0.5 text-sm font-semibold">
            {STATUS_FILTERS.map(([k, label]) => (
              <Link key={k} href={qs("tt", k)} scroll={false} className={`rounded-full px-3 py-1.5 ${tt === k ? "bg-inv text-on-inv" : "text-muted"}`}>
                {label}
              </Link>
            ))}
          </div>
        </div>

        {shown.length === 0 ? (
          <EmptyState>Không có buổi chụp nào khớp bộ lọc.</EmptyState>
        ) : (
          <div className="card divide-y divide-line">
            {shown.map((s) => {
              const allConfirmed = s.crew.length > 0 && s.crew.every((c) => c.confirmed);
              return (
                <article key={s.shootId} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:gap-5">
                  <div className="w-24 shrink-0">
                    <p className={`font-bold ${s.date === today ? "text-accent" : ""}`}>
                      {weekdayShort(s.date)} {s.date.slice(8)}/{s.date.slice(5, 7)}
                    </p>
                    <p className="text-sm text-muted">{s.time ?? "Chưa có giờ"}</p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/hop-dong/${s.contractId}`} className="font-semibold underline-offset-4 hover:underline">
                        {s.clientName}
                      </Link>
                      <span className={`chip ${STATUS_STYLE[s.status]}`}>{STATUS_LABEL[s.status]}</span>
                      {allConfirmed && <span className="chip bg-ok-bg text-ok">✓ Ê-kíp đã nhận</span>}
                    </div>
                    <p className="text-sm text-muted">
                      {s.code} · {s.packageName}
                      {s.label ? ` · ${s.label}` : ""}
                    </p>
                    <p className="mt-1 text-sm">
                      {s.crew.length ? (
                        s.crew.map((c, i) => (
                          <span key={c.role}>
                            {i > 0 && <span className="text-muted"> · </span>}
                            <span className="text-muted">{CREW_ROLE_LABEL[c.role]}:</span> {c.name}
                            {c.confirmed ? <span className="text-ok"> ✓</span> : <span className="text-muted"> (chưa nhận)</span>}
                          </span>
                        ))
                      ) : (
                        <span className="text-muted">Chưa phân công ê-kíp</span>
                      )}
                    </p>
                    <div className="mt-1 flex flex-wrap items-start gap-2 [&>div:first-child]:flex-1 [&>div:first-child]:border-0">
                      <CrewShare
                        brief={{
                          contractCode: s.code,
                          clientName: s.clientName,
                          clientPhone: s.clientPhone,
                          packageName: s.packageName,
                          label: s.label,
                          date: s.date,
                          time: s.time,
                          durationMinutes: s.durationMinutes,
                          locationMode: s.locationMode,
                          location: s.location,
                          brideLocation: s.brideLocation,
                          groomLocation: s.groomLocation,
                        }}
                        crew={s.crew.map((c) => ({ ...c, link: origin + crewLinkPath(s.shootId, c.role, s.shareToken) }))}
                      />
                      {s.taskId && s.status !== "done" && s.status !== "cancelled" && (
                        <form action={setTaskStatus.bind(null, s.taskId, "done")} className="pt-3">
                          <button type="submit" className="btn btn-sm btn-ghost">
                            ✓ Xong
                          </button>
                        </form>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}
