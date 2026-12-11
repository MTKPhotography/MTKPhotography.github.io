"use client";

import { useState } from "react";
import { formatVnd } from "@/lib/money";

export type ChartMonth = { key: string; label: string; client: number; partner: number; cost: number };
export type ChartSlice = { name: string; value: number };

type Mode = "thu-chi" | "nguon" | "goi";
const MODES: [Mode, string][] = [
  ["thu-chi", "Thu & chi"],
  ["nguon", "Khách / Đối tác"],
  ["goi", "Theo gói"],
];

/** 12.500.000 → "12,5tr" (nhãn trục ngắn gọn). */
function short(n: number): string {
  const f = (x: number) => (Math.round(x * 10) / 10).toLocaleString("vi-VN");
  if (n >= 1e9) return f(n / 1e9) + " tỷ";
  if (n >= 1e6) return f(n / 1e6) + "tr";
  if (n >= 1e3) return Math.round(n / 1e3) + "k";
  return String(n);
}

/** Bậc chia trục đẹp: 1, 2, 5 × 10^n. */
function niceMax(v: number): number {
  if (v <= 0) return 1_000_000;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

function Swatch({ color }: { color: string }) {
  return <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: color }} />;
}

const S1 = "var(--color-s1)";
const S2 = "var(--color-s2)";
const SLICE_COLORS = ["var(--color-s1)", "var(--color-s2)", "var(--color-s3)", "var(--color-s4)", "var(--color-s5)", "var(--color-s6)"];

export function RevenueChart({ months, slices, sliceTitle }: { months: ChartMonth[]; slices: ChartSlice[]; sliceTitle: string }) {
  const [mode, setMode] = useState<Mode>("thu-chi");
  const [hover, setHover] = useState<number | null>(null);

  return (
    <div className="card p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-full border border-line p-0.5 text-sm font-semibold" role="tablist">
          {MODES.map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={mode === k}
              onClick={() => {
                setMode(k);
                setHover(null);
              }}
              className={`rounded-full px-3 py-1.5 ${mode === k ? "bg-inv text-on-inv" : "text-muted"}`}
            >
              {label}
            </button>
          ))}
        </div>
        {mode !== "goi" && (
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5">
              <Swatch color={S1} /> {mode === "thu-chi" ? "Thu" : "Khách Studio"}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Swatch color={S2} /> {mode === "thu-chi" ? "Chi (lương + chi phí)" : "Đối tác"}
            </span>
          </div>
        )}
      </div>

      {mode === "goi" ? <Donut slices={slices} title={sliceTitle} /> : <Bars months={months} stacked={mode === "nguon"} hover={hover} setHover={setHover} />}
    </div>
  );
}

function Bars({
  months,
  stacked,
  hover,
  setHover,
}: {
  months: ChartMonth[];
  stacked: boolean;
  hover: number | null;
  setHover: (i: number | null) => void;
}) {
  const max = niceMax(Math.max(...months.map((m) => (stacked ? m.client + m.partner : Math.max(m.client + m.partner, m.cost)))));
  const ticks = [0, 0.5, 1].map((f) => f * max);
  const pct = (v: number) => `${(v / max) * 100}%`;

  return (
    <div className="flex gap-2">
      {/* Trục tiền */}
      <div className="relative h-52 w-10 shrink-0 text-right text-[0.7rem] text-muted tabular-nums sm:h-60">
        {ticks.map((t) => (
          <span key={t} className="absolute right-0 translate-y-1/2" style={{ bottom: pct(t) }}>
            {short(t)}
          </span>
        ))}
      </div>
      <div className="min-w-0 flex-1">
        <div className="relative h-52 sm:h-60" onMouseLeave={() => setHover(null)}>
          {ticks.map((t) => (
            <div key={t} className="absolute inset-x-0 border-t border-line" style={{ bottom: pct(t) }} />
          ))}
          <div className="absolute inset-0 flex">
            {months.map((m, i) => {
              const revenue = m.client + m.partner;
              const active = hover === i;
              const left = i >= months.length / 2;
              return (
                <button
                  key={m.key}
                  type="button"
                  className={`relative flex h-full flex-1 items-end justify-center gap-0.5 rounded-md outline-none ${active ? "bg-ink/5" : ""}`}
                  onMouseEnter={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  onClick={() => setHover(active ? null : i)}
                  aria-label={`${m.label}: thu ${formatVnd(revenue)}, chi ${formatVnd(m.cost)}`}
                >
                  {stacked ? (
                    <span className="flex w-[46%] max-w-9 flex-col justify-end gap-0.5" style={{ height: pct(revenue) }}>
                      {m.partner > 0 && <span className="w-full rounded-t-[4px]" style={{ height: `${(m.partner / revenue) * 100}%`, background: S2 }} />}
                      {m.client > 0 && (
                        <span className={`w-full ${m.partner > 0 ? "" : "rounded-t-[4px]"}`} style={{ height: `${(m.client / revenue) * 100}%`, background: S1 }} />
                      )}
                    </span>
                  ) : (
                    <>
                      <span className="w-[30%] max-w-6 rounded-t-[4px]" style={{ height: pct(revenue), background: S1 }} />
                      <span className="w-[30%] max-w-6 rounded-t-[4px]" style={{ height: pct(m.cost), background: S2 }} />
                    </>
                  )}
                  {active && (
                    <span
                      className={`pointer-events-none absolute top-1 z-10 w-max rounded-lg border border-line bg-surface px-3 py-2 text-left text-xs shadow-lg ${
                        left ? "right-1/2" : "left-1/2"
                      }`}
                    >
                      <strong className="mb-1 block text-sm">{m.label}</strong>
                      {stacked ? (
                        <>
                          <Row color={S1} label="Khách Studio" value={m.client} />
                          <Row color={S2} label="Đối tác" value={m.partner} />
                          <Row label="Tổng thu" value={revenue} bold />
                        </>
                      ) : (
                        <>
                          <Row color={S1} label="Thu" value={revenue} />
                          <Row color={S2} label="Chi" value={m.cost} />
                          <Row label="Còn lại" value={revenue - m.cost} bold />
                        </>
                      )}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
        <div className="mt-2 flex text-center text-[0.7rem] text-muted">
          {months.map((m, i) => (
            <span key={m.key} className={`flex-1 ${hover === i ? "font-semibold text-ink" : ""}`}>
              {m.label.replace("Tháng ", "T")}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

function Row({ color, label, value, bold }: { color?: string; label: string; value: number; bold?: boolean }) {
  return (
    <span className={`flex items-center gap-2 ${bold ? "mt-1 border-t border-line pt-1 font-semibold" : ""}`}>
      {color ? <Swatch color={color} /> : <span className="w-2.5" />}
      <span className="mr-auto text-muted">{label}</span>
      <span className="ml-4 tabular-nums">{formatVnd(value)}</span>
    </span>
  );
}

function Donut({ slices, title }: { slices: ChartSlice[]; title: string }) {
  const [hover, setHover] = useState<number | null>(null);
  // Tối đa 6 màu; phần còn lại gộp thành "Khác".
  const top = slices.slice(0, 5);
  const rest = slices.slice(5).reduce((s, x) => s + x.value, 0);
  const data = rest > 0 ? [...top, { name: "Khác", value: rest }] : slices.slice(0, 6);
  const total = data.reduce((s, x) => s + x.value, 0);
  if (!total) return <p className="py-16 text-center text-sm text-muted">Chưa có khoản thu nào trong {title.toLowerCase()}.</p>;

  const R = 60;
  const C = 2 * Math.PI * R;
  const gap = data.length > 1 ? 2 : 0;
  const offsets = data.map((_, i) => data.slice(0, i).reduce((a, x) => a + (x.value / total) * C, 0));
  const shown = hover ?? null;

  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center">
      <div className="relative h-48 w-48 shrink-0">
        <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90" aria-hidden>
          {data.map((s, i) => {
            const len = (s.value / total) * C;
            return (
              <circle
                key={s.name}
                cx="80"
                cy="80"
                r={R}
                fill="none"
                stroke={SLICE_COLORS[i]}
                strokeWidth={shown === i ? 26 : 22}
                strokeDasharray={`${Math.max(len - gap, 0.5)} ${C}`}
                strokeDashoffset={-offsets[i]}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                className="cursor-pointer transition-[stroke-width]"
              />
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-xs text-muted">{shown === null ? title : data[shown].name}</span>
          <strong className="text-lg tabular-nums">{short(shown === null ? total : data[shown].value)}</strong>
          {shown !== null && <span className="text-xs text-muted">{Math.round((data[shown].value / total) * 100)}%</span>}
        </div>
      </div>
      <ul className="w-full min-w-0 flex-1 divide-y divide-line text-sm">
        {data.map((s, i) => (
          <li
            key={s.name}
            className={`flex items-center gap-2.5 py-2 ${shown === i ? "font-semibold" : ""}`}
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
          >
            <Swatch color={SLICE_COLORS[i]} />
            <span className="mr-auto min-w-0 truncate">{s.name}</span>
            <span className="tabular-nums">{formatVnd(s.value)}</span>
            <span className="w-10 text-right text-muted tabular-nums">{Math.round((s.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
