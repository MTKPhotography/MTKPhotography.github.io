"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { importOldShowsAction, previewOldShowsAction, undoOldShowsAction } from "@/app/old-shows-actions";
import { formatNumber, formatVnd, formatYmd } from "@/lib/money";
import { additions, planTotals, type Choices, type CrmShow, type OldShow, type Preview, type PreviewLine, type Totals } from "@/lib/v2/old-shows-plan";

const sumOut = (l: { amount: number }[]) => l.reduce((a, o) => a + o.amount, 0);
const dm = (ymd: string) => `${Number(ymd.slice(8))}/${Number(ymd.slice(5, 7))}`;
const monthName = (ym: string) => `Tháng ${Number(ym.slice(5))}/${ym.slice(0, 4)}`;

// ======================= Các lần đã nhập =======================

export function PastImports({ list }: { list: { id: string; title: string; when: string; by: string }[] }) {
  const router = useRouter();
  const [ask, setAsk] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const undo = (id: string) =>
    start(async () => {
      const r = await undoOldShowsAction(id);
      setMsg({ ok: !r.error, text: r.error ?? r.message! });
      setAsk(null);
      router.refresh();
    });
  return (
    <>
      {msg && <p role="status" className={`card p-4 text-sm ${msg.ok ? "text-ok" : "text-danger"}`}>{msg.text}</p>}
      {list.map((x) => (
        <section key={x.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <p className="font-semibold">Đã nhập: {x.title}</p>
            <p className="text-sm text-muted">
              {x.when} · {x.by}
            </p>
          </div>
          {ask === x.id ? (
            <div className="flex w-full flex-col gap-3 sm:w-auto sm:max-w-md">
              <p className="text-sm">Xoá các show và khoản tiền do lần nhập này thêm vào? Nếu bạn đã sửa tên hay ghi chú của các show đó thì phần sửa cũng mất.</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={pending} onClick={() => undo(x.id)} className="btn btn-danger">
                  {pending ? "Đang hoàn tác…" : "Đúng, hoàn tác"}
                </button>
                <button type="button" disabled={pending} onClick={() => setAsk(null)} className="btn btn-ghost">
                  Không
                </button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setAsk(x.id)} className="btn btn-ghost">
              Hoàn tác lần nhập này
            </button>
          )}
        </section>
      ))}
    </>
  );
}

// ======================= Chọn file, xem trước, thêm =======================

const WANTED = "Hãy bấm Chọn file và chọn file có tên bắt đầu bằng “lich-chup”, ví dụ lich-chup-2026.json.";

type View = "all" | "need" | "match" | "new";

export function OldShowsImport() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [data, setData] = useState<Preview | null>(null);
  const [choices, setChoices] = useState<Choices>({});
  const [view, setView] = useState<View>("all");
  const [ask, setAsk] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Totals | null>(null);
  const [pending, start] = useTransition();

  const open = (f: File | undefined) => {
    if (!f) return;
    setError(null);
    setDone(null);
    setAsk(false);
    start(async () => {
      let json: unknown;
      try {
        if (f.size > 50_000_000) throw new Error();
        json = JSON.parse(await f.text());
      } catch {
        setData(null);
        return setError(`Bạn vừa chọn “${f.name}”. Trang không đọc được file này. ${WANTED}`);
      }
      // Kiểm tra loại file ngay trên máy, không gửi file sao lưu (có thông tin khách) lên máy chủ
      const kind = json && typeof json === "object" ? (json as { kind?: unknown; app?: unknown }) : {};
      if (kind.kind !== "mtk-lich-cu") {
        setData(null);
        return setError(
          ["MTK Manager", "MTK CRM"].includes(String(kind.app))
            ? `Bạn vừa chọn “${f.name}”. Đây là file sao lưu, chỉ để cất giữ. ${WANTED}`
            : `Bạn vừa chọn “${f.name}”. Đây không phải file danh sách lịch chụp. ${WANTED}`,
        );
      }
      try {
        const r = await previewOldShowsAction(json);
        if (!r.preview) {
          setData(null);
          return setError(`Bạn vừa chọn “${f.name}”. ${r.error ?? "Trang không đọc được file này."}`);
        }
        setData(r.preview);
        setChoices(Object.fromEntries(r.preview.lines.filter((l) => l.suggest).map((l) => [l.n, l.suggest!])));
        setView(r.preview.lines.some((l) => !l.suggest) ? "need" : "all");
      } catch {
        setError("Mất kết nối. Bạn kiểm tra mạng rồi chọn lại file.");
      }
    });
    if (input.current) input.current.value = "";
  };

  const crm = useMemo(() => new Map(data?.crm.map((c) => [c.id, c])), [data]);
  const calc = useMemo(() => {
    if (!data) return null;
    const months = new Map<string, { shoots: number; in: number; out: number }>();
    const totals = planTotals(data, choices, (s, isNew, a) => {
      const m = months.get(s.date.slice(0, 7)) ?? { shoots: 0, in: 0, out: 0 };
      m.shoots += isNew ? 1 : 0;
      m.in += a.in;
      m.out += sumOut(a.out);
      months.set(s.date.slice(0, 7), m);
    });
    return { months, totals };
  }, [data, choices]);

  const save = () =>
    start(async () => {
      setError(null);
      try {
        const r = await importOldShowsAction({ file: data!.file, choices, expect: calc!.totals });
        setAsk(false);
        if (r.error) return setError(r.error);
        setDone(r.totals!);
        setData(null);
        router.refresh();
      } catch {
        setAsk(false);
        setError("Mất kết nối lúc đang lưu. Bạn chọn lại file để xem: dòng nào đã được thêm sẽ ghi “Đã nhập”.");
      }
    });

  const line = new Map(data?.lines.map((l) => [l.n, l]));
  const need = data?.lines.filter((l) => l.state === "open" && !choices[l.n]).length ?? 0;
  const kind = (n: number): View => (!choices[n] ? "need" : choices[n] === "new" ? "new" : choices[n] === "skip" ? "all" : "match");
  const taken = new Set(Object.values(choices));
  const shown = data?.file.shows.filter((s) => view === "all" || kind(s.n) === view) ?? [];
  const locked = data?.lines.filter((l) => l.state === "locked").length ?? 0;
  const already = data?.lines.filter((l) => l.state === "done").length ?? 0;
  const nothing = !calc || (!calc.totals.create && !calc.totals.update);

  return (
    <>
      <section className="card flex flex-col gap-3 p-4 sm:p-5">
        <h2 className="font-semibold">{data ? data.file.title : "Chọn file danh sách"}</h2>
        {!data && (
          <p className="text-sm text-muted">
            Nên bấm{" "}
            <a href="/api/backup" download className="font-semibold text-ink underline underline-offset-4">
              Tải toàn bộ dữ liệu
            </a>{" "}
            để giữ một bản sao lưu trước. Sau đó bấm Chọn file và chọn file có tên bắt đầu bằng <b className="text-ink">lich-chup</b> (ví dụ lich-chup-2026.json), không chọn file sao lưu.
          </p>
        )}
        <input ref={input} id="old-file" type="file" accept=".json,application/json" className="peer sr-only" onChange={(e) => open(e.target.files?.[0])} disabled={pending} />
        <label htmlFor="old-file" className={`btn w-fit cursor-pointer peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 ${data ? "btn-ghost" : "btn-primary"}`}>
          {pending && !data ? "Đang đọc…" : data ? "Chọn lại file" : "Chọn file"}
        </label>
      </section>

      {error && (
        <p role="alert" className="card border-danger p-4 text-sm text-danger">
          {error}
        </p>
      )}
      {done && (
        <section role="status" className="card flex flex-col gap-3 p-5">
          <h2 className="text-lg font-semibold text-ok">Đã thêm vào MTK Manager</h2>
          <p className="text-sm">
            {done.create} show mới, bổ sung tiền cho {done.update} show có sẵn. Tiền nhận {formatVnd(done.in)}, chi phí {formatVnd(done.out)}.
          </p>
          <Link href="/tai-chinh?xem=nam" className="btn btn-primary w-fit">
            Xem biểu đồ cả năm
          </Link>
        </section>
      )}

      {data && calc && (
        <>
          {(need > 0 || locked > 0 || already > 0) && (
            <div className="card flex flex-col gap-1.5 p-4 text-sm">
              {need > 0 && (
                <p className="font-semibold text-danger">
                  {need} dòng cùng ngày với show đang có trong MTK Manager nhưng tên khác nhau. Bạn chọn giúp: là show đó, hay là show mới.
                </p>
              )}
              {already > 0 && <p>{already} dòng đã được nhập trước đây nên không thêm lại.</p>}
              {locked > 0 && <p>{locked} dòng thuộc tháng đã khoá sổ (đến hết {monthName(data.lockedThrough!).toLowerCase()}) nên không thêm được.</p>}
            </div>
          )}

          <MonthTable data={data} add={calc.months} />

          <section className="card p-4 sm:p-5">
            <div className="flex flex-wrap gap-2 text-sm" role="group" aria-label="Lọc danh sách">
              {(
                [
                  ["all", "Tất cả", data.file.shows.length],
                  ["need", "Cần chọn", need],
                  ["match", "Đã có trong MTK Manager", data.file.shows.filter((s) => kind(s.n) === "match").length],
                  ["new", "Show mới", data.file.shows.filter((s) => kind(s.n) === "new").length],
                ] as [View, string, number][]
              ).map(([k, label, n]) => (
                <button key={k} type="button" aria-pressed={view === k} onClick={() => setView(k)} className={`min-h-10 cursor-pointer rounded-xl border px-3 ${view === k ? "border-ink font-semibold" : "border-line text-muted hover:text-ink"}`}>
                  {label} ({n})
                </button>
              ))}
            </div>
            <ul className="mt-3 divide-y divide-line">
              {shown.map((s) => (
                <Row key={s.n} s={s} line={line.get(s.n)!} crm={crm} choice={choices[s.n]} taken={taken} onChange={(c) => setChoices({ ...choices, [s.n]: c })} />
              ))}
              {!shown.length && <li className="py-8 text-center text-sm text-muted">{view === "need" ? "Không còn dòng nào cần chọn." : "Không có dòng nào."}</li>}
            </ul>
          </section>

          <Others list={data.crm.filter((c) => !taken.has(c.id))} />

          <section className="card sticky bottom-20 z-10 flex flex-wrap items-center justify-between gap-3 p-4 pr-20 shadow-lg md:bottom-4 md:pr-4">
            <div className="text-sm">
              <p className="font-semibold">
                Sẽ thêm {calc.totals.create} show mới, bổ sung {calc.totals.update} show có sẵn
              </p>
              <p className="text-muted">
                Nhận {formatVnd(calc.totals.in)} · Chi {formatVnd(calc.totals.out)}
              </p>
            </div>
            {ask ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold">Thêm thật vào MTK Manager?</span>
                <button type="button" disabled={pending} onClick={save} className="btn btn-primary">
                  {pending ? "Đang thêm…" : "Đúng, thêm vào"}
                </button>
                <button type="button" disabled={pending} onClick={() => setAsk(false)} className="btn btn-ghost">
                  Xem lại
                </button>
              </div>
            ) : (
              <button type="button" disabled={pending || need > 0 || nothing} onClick={() => setAsk(true)} className="btn btn-primary">
                {need > 0 ? `Còn ${need} dòng cần chọn` : nothing ? "Không có gì để thêm" : "Thêm vào MTK Manager"}
              </button>
            )}
          </section>
        </>
      )}
    </>
  );
}

function Row({ s, line, crm, choice, taken, onChange }: { s: OldShow; line: PreviewLine; crm: Map<string, CrmShow>; choice: string | undefined; taken: Set<string>; onChange: (c: string) => void }) {
  const picked = choice && choice !== "new" && choice !== "skip" ? crm.get(choice)! : null;
  const out = sumOut(s.out);
  let note: React.ReactNode = null;
  if (line.state === "done") note = <span className="text-ok">Đã nhập</span>;
  else if (line.state === "locked") note = <span className="text-danger">Tháng đã khoá sổ, không thêm</span>;
  else if (!choice) note = <span className="font-semibold text-danger">Cần bạn chọn</span>;
  else if (choice === "new") note = <span className="text-muted">Tạo show mới</span>;
  else if (choice === "skip") note = <span className="text-muted">Bỏ qua, không thêm</span>;
  else if (picked) {
    const a = additions(s, picked);
    const more = [a.in > 0 && `tiền nhận ${formatVnd(a.in)}`, a.out.length > 0 && `chi phí ${formatVnd(sumOut(a.out))}`].filter(Boolean).join(", ");
    note = (
      <>
        <span className={more ? "" : "text-ok"}>{more ? `Thêm ${more}` : "Đã ghi đủ, không thêm tiền"}</span>
        <span className="block text-muted">
          Trong MTK Manager: đã thu {formatVnd(picked.paid)}, đã chi {formatVnd(picked.spent)}
          {picked.total > 0 && picked.total !== s.in && `, giá ${formatVnd(picked.total)} (giữ nguyên)`}
        </span>
        {picked.unpaidWage > 0 && a.out.length > 0 && <span className="block text-danger">Show này còn lương chưa trả {formatVnd(picked.unpaidWage)} ở Bảng lương, coi chừng ghi chi hai lần.</span>}
      </>
    );
  }
  return (
    <li className="grid gap-x-4 gap-y-2 py-3 md:grid-cols-[3.5rem_minmax(0,1fr)_9rem_17rem] md:items-start">
      <span className="font-semibold tabular-nums">{dm(s.date)}</span>
      <div className="min-w-0">
        <p className="font-medium break-words">{s.title}</p>
        <p className="mt-0.5 text-sm">{note}</p>
      </div>
      <p className="text-sm tabular-nums md:text-right">
        Nhận {formatNumber(s.in)}
        {s.out.map((o, i) => (
          <span key={i} className="block text-muted">
            {o.category} −{formatNumber(o.amount)}
          </span>
        ))}
        {out > 0 && <span className="block">Còn {formatNumber(s.in - out)}</span>}
      </p>
      {line.state === "open" && (
        <select aria-label={`Cách xử lý ${dm(s.date)} ${s.title}`} value={choice ?? ""} onChange={(e) => onChange(e.target.value)} className={`field w-full min-w-0 text-sm ${choice ? "" : "border-danger"}`}>
          {!choice && (
            <option value="" disabled>
              Chọn…
            </option>
          )}
          {line.candidates.map((id) => (
            <option key={id} value={id} disabled={taken.has(id) && choice !== id}>
              Là show có sẵn: {crm.get(id)!.title}
              {crm.get(id)!.client ? ` (${crm.get(id)!.client})` : ""}
            </option>
          ))}
          <option value="new">Thêm show mới</option>
          <option value="skip">Bỏ qua</option>
        </select>
      )}
    </li>
  );
}

function MonthTable({ data, add }: { data: Preview; add: Map<string, { shoots: number; in: number; out: number }> }) {
  const years = [...new Set(data.file.shows.map((s) => s.date.slice(0, 4)))];
  const now = new Map(data.months.map((m) => [m.ym, m]));
  const zero = { shoots: 0, in: 0, out: 0 };
  const rows = [...new Set([...data.months.map((m) => m.ym), ...data.file.shows.map((s) => s.date.slice(0, 7))])]
    .filter((ym) => years.includes(ym.slice(0, 4)))
    .sort()
    .map((ym) => ({ ym, a: now.get(ym) ?? zero, b: add.get(ym) ?? zero }));
  const total = (k: "a" | "b") => rows.reduce((t, r) => ({ shoots: t.shoots + r[k].shoots, in: t.in + r[k].in, out: t.out + r[k].out }), zero);
  const all = [...rows, { ym: "", a: total("a"), b: total("b") }];
  const cell = "px-2 py-2 text-right whitespace-nowrap";
  return (
    <section className="card p-4 sm:p-5">
      <h2 className="font-semibold">So từng tháng</h2>
      <p className="mt-1 text-sm text-muted">Nếu “đang có” đã gần bằng số thật của bạn, có thể các khoản đó từng được ghi tay. Khi đó hãy kiểm tra kỹ trước khi thêm.</p>
      <div className="mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label="Bảng so từng tháng">
        <table className="w-full min-w-[44rem] text-sm tabular-nums">
          <thead className="text-muted">
            <tr>
              <th rowSpan={2} className="py-2 text-left align-bottom font-medium">Tháng</th>
              <th colSpan={3} className="border-l border-line px-2 text-center font-medium">Đang có</th>
              <th colSpan={3} className="border-l border-line px-2 text-center font-medium">Sẽ thêm</th>
              <th colSpan={3} className="border-l border-line px-2 text-center font-medium">Sau khi thêm</th>
            </tr>
            <tr>
              {[0, 1, 2].flatMap((g) =>
                ["Show", "Nhận", "Chi"].map((h, i) => (
                  <th key={`${g}${h}`} className={`${cell} font-medium ${i === 0 ? "border-l border-line" : ""}`}>
                    {h}
                  </th>
                )),
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-line border-t border-line">
            {all.map(({ ym, a, b }) => (
              <tr key={ym || "tong"} className={ym ? "" : "font-bold"}>
                <td className="py-2 pr-2 whitespace-nowrap">{ym ? monthName(ym) : "Tổng"}</td>
                {[a, b, { shoots: a.shoots + b.shoots, in: a.in + b.in, out: a.out + b.out }].flatMap((x, g) =>
                  (["shoots", "in", "out"] as const).map((k, i) => (
                    <td key={`${g}${k}`} className={`${cell} ${i === 0 ? "border-l border-line" : ""} ${x[k] ? "" : "text-muted"}`}>
                      {x[k] ? formatNumber(x[k]) : "–"}
                    </td>
                  )),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Others({ list }: { list: CrmShow[] }) {
  const [every, setEvery] = useState(false);
  const missing = list.filter((c) => c.paid <= 0);
  const rows = every ? list : missing;
  if (!list.length) return null;
  return (
    <section className="card p-4 sm:p-5">
      <h2 className="font-semibold">Show trong MTK Manager không có trong danh sách</h2>
      <p className="mt-1 text-sm text-muted">
        {missing.length ? `${missing.length} show chưa ghi tiền nhận. Bấm vào show để xem và tự ghi.` : "Các show này đều đã ghi tiền nhận."} Nếu là show trong danh sách nhưng khác ngày, bạn chọn “Bỏ qua” ở dòng đó để khỏi bị hai show.
      </p>
      <ul className="mt-3 divide-y divide-line">
        {rows.map((c) => (
          <li key={c.id}>
            <Link href={`/lich-chup/${c.id}`} target="_blank" className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 text-sm hover:underline">
              <span className="min-w-0 break-words">
                <b className="tabular-nums">{c.dates[0] ? formatYmd(c.dates[0]) : "Chưa có ngày"}</b> {c.title}
              </span>
              <span className="text-muted tabular-nums">
                {c.paid > 0 ? `Đã thu ${formatVnd(c.paid)}` : "Chưa ghi tiền"}
                {c.total > 0 && c.total !== c.paid && ` · Giá ${formatVnd(c.total)}`}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {list.length > missing.length && (
        <button type="button" onClick={() => setEvery(!every)} className="mt-2 min-h-10 cursor-pointer text-sm font-semibold hover:underline">
          {every ? "Chỉ hiện show chưa ghi tiền" : `Hiện cả ${list.length - missing.length} show đã ghi tiền`}
        </button>
      )}
    </section>
  );
}
