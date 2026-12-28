"use client";

import Link from "next/link";
import { useState } from "react";
import { compareYear, last12, niceTop, pickMonths, shiftMonth, sumMonths, yearMonths, yearRange, type MonthPoint, type PeriodMode, type YearData } from "@/lib/v2/year";

const nf = new Intl.NumberFormat("vi-VN");
const vnd = (n: number) => `${nf.format(n)} ₫`;
/** 38.500.000 → "38,5 tr"; từ 1 tỷ → "1,25 tỷ" */
const short = (n: number) => {
  const a = Math.abs(n);
  if (a >= 1e9) return `${nf.format(Math.round(n / 1e7) / 100)} tỷ`;
  if (a >= 1e5) return `${nf.format(Math.round(n / 1e5) / 10)} tr`;
  return a >= 1e3 ? `${nf.format(Math.round(n / 1e3))}k` : nf.format(n);
};
const tick = (ym: string) => `T${Number(ym.slice(5))}`;
const full = (ym: string) => `Tháng ${Number(ym.slice(5))}/${ym.slice(0, 4)}`;
const isEmpty = (s: { shoots: number; in: number; out: number }) => !s.shoots && !s.in && !s.out;

const SEG = "flex min-h-10 flex-1 items-center justify-center rounded-[10px] px-2 py-1.5 text-center whitespace-nowrap sm:flex-none sm:px-3";
const segCls = (on: boolean) => `${SEG} ${on ? "bg-bg-alt font-semibold text-ink" : "text-muted hover:text-ink"}`;
const STEP = "flex min-h-10 min-w-10 items-center justify-center rounded-[10px] text-lg";
const MODES: { key: PeriodMode; label: React.ReactNode }[] = [
  { key: "thang", label: "Tháng" },
  { key: "nam", label: "Cả năm" },
  {
    key: "12",
    label: (
      <>
        12 tháng <span className="hidden sm:inline">&nbsp;gần nhất</span>
        <span className="sm:hidden">&nbsp;qua</span>
      </>
    ),
  },
];

// ======================= Trang Tổng quan: khung gọn =======================

export function YearHome({ data, now }: { data: YearData; now: string }) {
  const [mode, setMode] = useState<PeriodMode>("nam");
  const [year, setYear] = useState(Number(now.slice(0, 4)));
  const [month, setMonth] = useState(now);
  const [sel, setSel] = useState<string | null>(null);
  const { min, max } = yearRange(data, now);

  const list = pickMonths(data, mode === "12" ? last12(now) : yearMonths(mode === "nam" ? year : Number(month.slice(0, 4))));
  const hot = mode === "thang" ? month : sel;
  const total = sumMonths(list);
  const shown = hot ? sumMonths(pickMonths(data, [hot])) : total;
  const title = hot ? full(hot) : mode === "nam" ? `Năm ${year}` : "12 tháng gần nhất";
  const detail = hot ? `/tai-chinh?thang=${hot}` : mode === "nam" ? `/tai-chinh?xem=nam&nam=${year}` : "/tai-chinh?xem=12";

  const change = (m: PeriodMode) => {
    if (m === "thang" && sel) setMonth(sel);
    if (m === "nam" && mode === "thang") setYear(Number(month.slice(0, 4)));
    setMode(m);
    setSel(null);
  };
  const step = (n: number) => {
    if (mode === "nam") setYear(year + n);
    else setMonth(shiftMonth(month, n));
    setSel(null);
  };
  const atMin = mode === "nam" ? year <= min : month <= `${min}-01`;
  const atMax = mode === "nam" ? year >= max : month >= `${max}-12`;

  return (
    <section className="card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">Nhìn lại: {title}</h2>
        <div className="flex w-full flex-wrap gap-2 text-sm sm:w-auto">
          <div className="flex w-full rounded-xl border border-line p-0.5 sm:w-auto" role="group" aria-label="Chọn thời gian">
            {MODES.map((m) => (
              <button key={m.key} type="button" aria-pressed={mode === m.key} onClick={() => change(m.key)} className={`cursor-pointer ${segCls(mode === m.key)}`}>
                {m.label}
              </button>
            ))}
          </div>
          {mode !== "12" && (
            <div className="flex flex-1 items-center justify-between rounded-xl border border-line p-0.5 sm:flex-none">
              <button type="button" aria-label="Lùi" disabled={atMin} onClick={() => step(-1)} className={`${STEP} cursor-pointer hover:bg-bg-alt disabled:cursor-default disabled:opacity-30`}>
                ‹
              </button>
              <span className="min-w-28 px-1 text-center font-semibold">{mode === "nam" ? `Năm ${year}` : full(month)}</span>
              <button type="button" aria-label="Tới" disabled={atMax} onClick={() => step(1)} className={`${STEP} cursor-pointer hover:bg-bg-alt disabled:cursor-default disabled:opacity-30`}>
                ›
              </button>
            </div>
          )}
        </div>
      </div>
      <Stats sum={shown} />
      {isEmpty(total) ? (
        <p className="py-10 text-center text-sm text-muted">Chưa có số liệu trong thời gian này.</p>
      ) : (
        <div className="mt-5">
          <MoneyChart list={list} hot={hot} height="h-40" onPick={(ym) => (mode === "thang" ? setMonth(ym) : setSel(sel === ym ? null : ym))} years={mode === "12"} />
        </div>
      )}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 text-sm">
        {sel ? (
          <button type="button" onClick={() => setSel(null)} className="min-h-10 cursor-pointer font-semibold hover:underline">
            ← Xem lại tổng cả kỳ
          </button>
        ) : (
          <span className="py-2 text-muted">{isEmpty(total) ? "" : "Bấm vào một tháng để xem riêng tháng đó."}</span>
        )}
        <Link href={detail} className="flex min-h-10 items-center font-semibold hover:underline">
          Xem chi tiết ở Tài chính →
        </Link>
      </div>
    </section>
  );
}

// ======================= Tài chính =======================

/** Bộ chọn Tháng / Cả năm / 12 tháng của mục Tài chính (đổi đường dẫn). `children`: nút lùi, tới tháng. */
export function PeriodLinks({ mode, ym, year, children }: { mode: PeriodMode; ym: string; year: number; children?: React.ReactNode }) {
  const href = { thang: `/tai-chinh?thang=${ym}`, nam: `/tai-chinh?xem=nam&nam=${year}`, "12": "/tai-chinh?xem=12" };
  return (
    <div className="flex w-full flex-wrap gap-2 text-sm sm:w-auto">
      <nav className="flex w-full rounded-xl border border-line p-0.5 sm:w-auto" aria-label="Chọn thời gian">
        {MODES.map((m) => (
          <Link key={m.key} href={href[m.key]} scroll={false} aria-current={mode === m.key ? "true" : undefined} className={segCls(mode === m.key)}>
            {m.label}
          </Link>
        ))}
      </nav>
      {children}
    </div>
  );
}

/** Tài chính cả năm (hoặc 12 tháng gần nhất): số tổng, hai biểu đồ và bảng từng tháng. */
export function YearFinance({ data, now, mode, year }: { data: YearData; now: string; mode: "nam" | "12"; year: number }) {
  const [hot, setHot] = useState<string | null>(null);
  const { min, max } = yearRange(data, now);
  const list = pickMonths(data, mode === "nam" ? yearMonths(year) : last12(now));
  const total = sumMonths(list);
  const cmp = mode === "nam" ? compareYear(data, year, now) : null;
  const pick = (ym: string) => setHot(hot === ym ? null : ym);
  const stepLink = (y: number, label: string, sign: string) =>
    y < min || y > max ? (
      <span className={`${STEP} opacity-30`} aria-hidden>
        {sign}
      </span>
    ) : (
      <Link href={`/tai-chinh?xem=nam&nam=${y}`} scroll={false} aria-label={label} className={`${STEP} hover:bg-bg-alt`}>
        {sign}
      </Link>
    );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{mode === "nam" ? `Cả năm ${year}` : `12 tháng gần nhất, từ ${full(list[0].ym).toLowerCase()} đến ${full(now).toLowerCase()}`}</h2>
        {mode === "nam" && (
          <div className="flex w-full items-center justify-between rounded-xl border border-line p-0.5 text-sm sm:w-auto">
            {stepLink(year - 1, "Năm trước", "‹")}
            <span className="min-w-24 text-center font-semibold">Năm {year}</span>
            {stepLink(year + 1, "Năm sau", "›")}
          </div>
        )}
      </div>
      <Stats sum={total} cmp={cmp} className="" />
      {isEmpty(total) ? (
        <p className="card py-12 text-center text-sm text-muted">Chưa có số liệu trong thời gian này.</p>
      ) : (
        <>
          <section className="card p-4 sm:p-5">
            <MoneyChart list={list} hot={hot} height="h-60" onPick={pick} years={mode === "12"} />
          </section>
          <section className="card p-4 sm:p-5">
            <h3 className="font-semibold">Số lịch chụp từng tháng</h3>
            <ShootChart list={list} hot={hot} onPick={pick} years={mode === "12"} />
          </section>
          <MonthTable list={list} total={total} />
        </>
      )}
      <p className="text-sm text-muted">
        Tiền tính theo ngày thu, chi thật, không gồm cọc giữ đồ thuê. Mỗi lịch chụp tính một lần, vào tháng của buổi chụp đầu tiên, không gồm lịch đã huỷ.
        {data.undated > 0 && ` Có ${data.undated} lịch chụp chưa có ngày nên chưa được tính.`}
      </p>
    </div>
  );
}

// ======================= Các phần dùng chung =======================

function Stats({ sum, cmp, className = "mt-4" }: { sum: { shoots: number; in: number; out: number }; cmp?: ReturnType<typeof compareYear>; className?: string }) {
  const net = sum.in - sum.out;
  const diff = (k: "shoots" | "in" | "out") => {
    if (!cmp || !cmp.prev[k]) return null;
    const p = Math.round(((cmp.now[k] - cmp.prev[k]) / cmp.prev[k]) * 100);
    return p === 0 ? `Bằng ${cmp.label}` : `${p > 0 ? "▲" : "▼"} ${nf.format(Math.abs(p))}% so với ${cmp.label}`;
  };
  const items = [
    { label: "Lịch chụp", value: nf.format(sum.shoots), hint: diff("shoots") },
    { label: "Tổng tiền nhận", value: vnd(sum.in), hint: diff("in") },
    { label: "Tổng tiền chi", value: vnd(sum.out), hint: diff("out") },
    { label: "Còn lại", value: vnd(net), hint: "Nhận trừ chi", cls: net < 0 ? "text-danger" : "text-ok" },
  ];
  return (
    <div className={`grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4 ${className}`}>
      {items.map((i) => (
        <div key={i.label} className="min-w-0 rounded-xl border border-line bg-field p-3 sm:p-4">
          <p className="text-sm text-muted">{i.label}</p>
          <p className={`mt-1 text-[1.05rem] font-bold break-words tabular-nums sm:text-xl ${i.cls ?? ""}`}>{i.value}</p>
          {i.hint && <p className="mt-0.5 text-xs text-muted">{i.hint}</p>}
        </div>
      ))}
    </div>
  );
}

const Dot = ({ cls }: { cls: string }) => <span className={`inline-block h-2.5 w-2.5 shrink-0 rounded-[3px] ${cls}`} />;

function MoneyChart({ list, hot, height, onPick, years }: { list: MonthPoint[]; hot: string | null; height: string; onPick: (ym: string) => void; years: boolean }) {
  const [over, setOver] = useState<string | null>(null);
  const top = niceTop(Math.max(1e6, ...list.flatMap((x) => [x.in, x.out])));
  const tip = list.find((x) => x.ym === (over ?? hot));
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Thu và chi từng tháng</h3>
        <span className="flex gap-4 text-sm text-muted">
          <span className="flex items-center gap-1.5">
            <Dot cls="bg-cash-in" /> Tiền nhận
          </span>
          <span className="flex items-center gap-1.5">
            <Dot cls="bg-cash-out" /> Tiền chi
          </span>
        </span>
      </div>
      <p className="my-2 flex min-h-16 flex-wrap content-start gap-x-3 text-sm tabular-nums sm:min-h-6">
        {tip ? (
          <>
            <b>{full(tip.ym)}</b>
            <span className="flex items-center gap-1.5 whitespace-nowrap">
              <Dot cls="bg-cash-in" /> Nhận {vnd(tip.in)}
            </span>
            <span className="flex items-center gap-1.5 whitespace-nowrap">
              <Dot cls="bg-cash-out" /> Chi {vnd(tip.out)}
            </span>
            <span className="whitespace-nowrap">Còn lại {vnd(tip.in - tip.out)}</span>
            <span className="whitespace-nowrap">{tip.shoots} lịch chụp</span>
          </>
        ) : (
          <span className="text-muted">Rê chuột hoặc chạm vào cột để xem số tiền.</span>
        )}
      </p>
      <Plot
        list={list}
        hot={hot}
        height={height}
        years={years}
        ticks={[0, top / 2, top].map((n) => (n ? short(n) : "0"))}
        onPick={onPick}
        onOver={setOver}
        label={(x) => `${full(x.ym)}: nhận ${vnd(x.in)}, chi ${vnd(x.out)}, ${x.shoots} lịch chụp`}
        bars={(x) => (
          <>
            <Bar cls="w-[36%] max-w-[22px] bg-cash-in" part={x.in / top} />
            <Bar cls="w-[36%] max-w-[22px] bg-cash-out" part={x.out / top} />
          </>
        )}
      />
    </div>
  );
}

function ShootChart({ list, hot, onPick, years }: { list: MonthPoint[]; hot: string | null; onPick: (ym: string) => void; years: boolean }) {
  const top = Math.max(4, Math.ceil(Math.max(...list.map((x) => x.shoots)) / 4) * 4);
  return (
    <div className="mt-6">
      <Plot
        list={list}
        hot={hot}
        height="h-32"
        years={years}
        ticks={[0, top / 2, top].map(String)}
        onPick={onPick}
        label={(x) => `${full(x.ym)}: ${x.shoots} lịch chụp`}
        bars={(x) => (
          <>
            <Bar cls="w-[56%] max-w-6 bg-accent" part={x.shoots / top} />
            {x.shoots > 0 && (
              <span className="pointer-events-none absolute inset-x-0 text-center text-xs leading-none font-semibold" style={{ bottom: `calc(${(x.shoots / top) * 100}% + 5px)` }}>
                {x.shoots}
              </span>
            )}
          </>
        )}
      />
    </div>
  );
}

const Bar = ({ cls, part }: { cls: string; part: number }) => <span className={`block rounded-t ${cls}`} style={{ height: `${Math.max(0, part) * 100}%`, minHeight: part > 0 ? 2 : 0 }} />;

function Plot({
  list,
  hot,
  height,
  years,
  ticks,
  label,
  bars,
  onPick,
  onOver,
}: {
  list: MonthPoint[];
  hot: string | null;
  height: string;
  years: boolean;
  ticks: string[];
  label: (x: MonthPoint) => string;
  bars: (x: MonthPoint) => React.ReactNode;
  onPick: (ym: string) => void;
  onOver?: (ym: string | null) => void;
}) {
  return (
    <div className="grid grid-cols-[2.75rem_minmax(0,1fr)]">
      <div className={`relative ${height} text-xs text-muted`} aria-hidden>
        {ticks.map((t, i) => (
          <span key={i} className="absolute right-2 translate-y-1/2 whitespace-nowrap" style={{ bottom: `${i * 50}%` }}>
            {t}
          </span>
        ))}
      </div>
      <div className={`relative ${height}`}>
        {ticks.map((_, i) => (
          <span key={i} className="absolute inset-x-0 h-px bg-line opacity-70" style={{ bottom: `${i * 50}%` }} />
        ))}
        <div className="absolute inset-0 grid grid-cols-12">
          {list.map((x) => (
            <button
              key={x.ym}
              type="button"
              aria-label={label(x)}
              aria-pressed={hot === x.ym}
              onClick={() => onPick(x.ym)}
              onPointerEnter={() => onOver?.(x.ym)}
              onPointerLeave={() => onOver?.(null)}
              onFocus={() => onOver?.(x.ym)}
              onBlur={() => onOver?.(null)}
              className="relative flex h-full min-w-0 cursor-pointer items-end justify-center gap-0.5 rounded-lg hover:bg-bg-alt/70 aria-pressed:bg-bg-alt/80"
            >
              {bars(x)}
            </button>
          ))}
        </div>
      </div>
      <div className="col-start-2 grid grid-cols-12 pt-1.5 text-center text-[0.7rem] text-muted sm:text-xs" aria-hidden>
        {list.map((x, i) => (
          <span key={x.ym} className={hot === x.ym ? "font-bold text-ink" : ""}>
            {tick(x.ym)}
            {years && (i === 0 || x.ym.endsWith("-01")) && <span className="block">{x.ym.slice(0, 4)}</span>}
          </span>
        ))}
      </div>
    </div>
  );
}

function MonthTable({ list, total }: { list: MonthPoint[]; total: { shoots: number; in: number; out: number } }) {
  const money = (n: number) => (
    <>
      <span className="hidden sm:inline">{nf.format(n)}</span>
      <span className="sm:hidden">{short(n)}</span>
    </>
  );
  const cell = "py-2.5 pl-2 text-right";
  return (
    <section className="card p-4 sm:p-5">
      <h3 className="mb-2 font-semibold">Chi tiết từng tháng</h3>
      <table className="w-full text-[0.82rem] tabular-nums sm:text-sm">
        <thead className="text-muted">
          <tr>
            <th className="py-2 text-left font-medium">Tháng</th>
            <th className={`${cell} font-medium`}>
              Lịch<span className="hidden sm:inline"> chụp</span>
            </th>
            <th className={`${cell} font-medium`}>Nhận</th>
            <th className={`${cell} font-medium`}>Chi</th>
            <th className={`${cell} font-medium`}>Còn lại</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line border-t border-line">
          {list.map((x) => {
            const none = isEmpty(x);
            const net = x.in - x.out;
            return (
              <tr key={x.ym} className={none ? "text-muted" : ""}>
                <td className="py-1">
                  <Link href={`/tai-chinh?thang=${x.ym}`} className="inline-flex min-h-9 items-center underline decoration-line underline-offset-4 hover:decoration-ink">
                    <span className="hidden sm:inline">{full(x.ym)}</span>
                    <span className="sm:hidden">
                      {tick(x.ym)}/{x.ym.slice(2, 4)}
                    </span>
                  </Link>
                </td>
                <td className={cell}>{none ? "–" : x.shoots}</td>
                <td className={cell}>{none ? "–" : money(x.in)}</td>
                <td className={cell}>{none ? "–" : money(x.out)}</td>
                <td className={`${cell} ${net < 0 ? "text-danger" : ""}`}>{none ? "–" : money(net)}</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot className="border-t-2 border-ink font-bold">
          <tr>
            <td className="py-2.5">Tổng</td>
            <td className={cell}>{total.shoots}</td>
            <td className={cell}>{money(total.in)}</td>
            <td className={cell}>{money(total.out)}</td>
            <td className={`${cell} ${total.in < total.out ? "text-danger" : ""}`}>{money(total.in - total.out)}</td>
          </tr>
        </tfoot>
      </table>
    </section>
  );
}
