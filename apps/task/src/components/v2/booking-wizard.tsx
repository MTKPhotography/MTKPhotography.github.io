"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { saveBookingAction, type BookingPayload } from "@/app/v2-actions";
import { IconPlus, IconTrash } from "@/components/icons";
import { MoneyInput } from "@/components/money-input";
import { AiFill } from "@/components/v2/ai-fill";
import type { BookingFill } from "@/app/api/ai/booking-fill/route";
import type { BookingFormData } from "@/lib/v2/form-data";

type Sess = { id?: string; date: string; time: string; endTime: string; address: string; brideAddress: string; groomAddress: string };
type Extra = { addOnId: number | null; name: string; qty: number; price: number; cost: number };

export type WizardInitial = {
  id: string | null;
  title: string;
  clientId: string | null;
  milestoneId: number | null;
  packageId: number | null;
  price: number;
  assigneeId: number | null;
  teamId: number | null;
  crewFee: number;
  notes: string;
  kind: "studio" | "partner";
  sessions: Sess[];
  extras: Extra[];
};

const vnd = (n: number) => `${new Intl.NumberFormat("vi-VN").format(Math.round(n))} ₫`;
const STEPS = ["Lịch chụp", "Khách hàng", "Buổi chụp", "Người phụ trách"] as const;

const toMin = (hm: string) => {
  const [h, m] = hm.split(":").map(Number);
  return h * 60 + m;
};
const addMin = (hm: string, n: number) => {
  const t = (toMin(hm) + n + 24 * 60) % (24 * 60);
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
};

export function BookingWizard({ data, initial }: { data: BookingFormData; initial: WizardInitial }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [v, setV] = useState(initial);
  const [clientMode, setClientMode] = useState<"existing" | "new">(initial.clientId || data.clients.length ? "existing" : "new");
  const [newClient, setNewClient] = useState({ name: "", phone: "", email: "" });
  const [clientQ, setClientQ] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = (p: Partial<WizardInitial>) => setV((cur) => ({ ...cur, ...p }));
  const setSess = (i: number, p: Partial<Sess>) => set({ sessions: v.sessions.map((s, k) => (k === i ? { ...s, ...p } : s)) });

  const pkg = data.packages.find((p) => p.id === v.packageId);
  const extraTotal = v.extras.reduce((a, e) => a + e.price * e.qty, 0);
  const extraCost = v.extras.reduce((a, e) => a + e.cost * e.qty, 0);
  const total = v.price + extraTotal;
  const revenue = data.vat.rate ? (data.vat.included ? (total * 100) / (100 + data.vat.rate) : total) : total;
  const net = revenue - extraCost - v.crewFee;
  const client = data.clients.find((c) => c.id === v.clientId);
  const person = data.staff.find((p) => p.id === v.assigneeId);
  const team = data.teams.find((t) => t.id === v.teamId);

  // Cảnh báo trùng lịch / không ai rảnh
  const warnings = useMemo(() => {
    const out: string[] = [];
    for (const s of v.sessions) {
      if (!s.date) continue;
      const others = data.busy.filter((b) => b.date === s.date && b.bookingId !== v.id);
      if (s.time) {
        const a0 = toMin(s.time);
        const a1 = s.endTime ? toMin(s.endTime) : a0 + 60;
        const clash = others.filter((b) => {
          if (!b.time) return true;
          const b0 = toMin(b.time);
          const b1 = b0 + (b.duration ?? 60);
          return a0 < b1 && b0 < a1;
        });
        if (clash.length) out.push(`${s.date.split("-").reverse().join("/")} ${s.time}: trùng giờ với ${clash.map((c) => c.title).join(", ")}`);
        if (data.availability.length) {
          const wd = ((new Date(`${s.date}T00:00:00`).getDay() + 6) % 7) + 1;
          const free = data.staff.filter((p) => {
            const rule = data.availability.find((r) => r.personId === p.id && r.weekday === wd);
            if (!rule || !rule.enabled) return false;
            if (toMin(rule.start) > a0 || toMin(rule.end) < a1) return false;
            if (data.timeOff.some((o) => o.personId === p.id && o.from <= s.date && o.to >= s.date)) return false;
            return !data.busy.some((b) => b.date === s.date && b.assigneeId === p.id && b.bookingId !== v.id && b.time && toMin(b.time) < a1 && toMin(b.time) + (b.duration ?? 60) > a0);
          });
          if (!free.length) out.push(`${s.date.split("-").reverse().join("/")} ${s.time}: không ai rảnh vào giờ này (vẫn tạo được)`);
        }
      } else if (others.length) out.push(`${s.date.split("-").reverse().join("/")}: ngày này đã có ${others.length} lịch`);
    }
    return out;
  }, [v.sessions, v.id, data]);

  const choosePackage = (id: number | null) => {
    const p = data.packages.find((x) => x.id === id);
    const sessions = v.sessions.map((s) => (s.time && p ? { ...s, endTime: addMin(s.time, p.duration) } : s));
    const extras = p ? [...v.extras.filter((e) => !e.addOnId || !p.addOnIds.includes(e.addOnId))] : v.extras;
    set({ packageId: id, price: p ? p.price : v.price, sessions, extras, title: v.title || (p ? p.name : "") });
    if (p?.location && sessions.length === 1 && !sessions[0].address) setSess(0, { address: p.location });
  };

  const validate = (s: number): string | null => {
    if (s === 0) {
      if (!v.title.trim()) return "Nhập tiêu đề lịch chụp";
      for (const x of v.sessions) if (x.time && x.endTime && toMin(x.endTime) <= toMin(x.time)) return "Giờ kết thúc phải sau giờ bắt đầu";
    }
    if (s === 1 && clientMode === "new" && !newClient.name.trim()) return "Nhập tên khách hàng mới, hoặc chọn khách có sẵn";
    return null;
  };

  const submit = () =>
    start(async () => {
      for (let i = 0; i < 4; i++) {
        const e = validate(i);
        if (e) {
          setStep(i);
          setErr(e);
          return;
        }
      }
      setErr(null);
      const payload: BookingPayload = {
        id: v.id,
        title: v.title,
        clientId: clientMode === "existing" ? v.clientId : null,
        newClient: clientMode === "new" && newClient.name.trim() ? { name: newClient.name, phone: newClient.phone || null, email: newClient.email || null } : null,
        milestoneId: v.milestoneId,
        packageId: v.packageId,
        price: v.price,
        assigneeId: v.assigneeId,
        teamId: v.teamId,
        crewFee: v.crewFee,
        notes: v.notes.trim() || null,
        kind: v.kind,
        sessions: v.sessions.map((s) => ({
          id: s.id,
          date: s.date || null,
          time: s.time || null,
          endTime: s.time && s.endTime ? s.endTime : null,
          address: s.address.trim() || null,
          brideAddress: s.brideAddress.trim() || null,
          groomAddress: s.groomAddress.trim() || null,
        })),
        extras: v.extras.filter((e) => e.name.trim()),
      };
      const r = await saveBookingAction(payload);
      if (r.error) setErr(r.error);
      else router.push(`/lich-chup/${r.id}`);
    });

  const next = () => {
    const e = validate(step);
    if (e) return setErr(e);
    setErr(null);
    if (step < 3) setStep(step + 1);
    else submit();
  };

  const applyAi = (f: BookingFill) => {
    const p = data.packages.find((x) => x.id === f.packageId);
    const sessions = (f.sessions.length ? f.sessions : v.sessions).map((s, _i, all) => ({
      ...s,
      endTime: s.endTime || (s.time && p ? addMin(s.time, p.duration) : ""),
      address: s.address || (all.length === 1 && p?.location ? p.location : ""),
    }));
    setV((cur) => ({
      ...cur,
      title: f.title || cur.title,
      clientId: f.clientId ?? cur.clientId,
      packageId: f.packageId ?? cur.packageId,
      price: f.price ?? cur.price,
      sessions,
      extras: f.extras.length ? f.extras : cur.extras,
      notes: [cur.notes.trim(), f.notes].filter(Boolean).join("\n"),
    }));
    if (f.clientId) setClientMode("existing");
    else if (f.newClient) {
      setClientMode("new");
      setNewClient(f.newClient);
    }
    setErr(null);
    setStep(0);
  };

  const filteredClients = data.clients.filter((c) => !clientQ.trim() || `${c.name} ${c.phone ?? ""}`.toLowerCase().includes(clientQ.toLowerCase()));
  const brideGroom = pkg?.locationMode === "bride_groom";

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
      <div className="min-w-0">
        {!v.id && <AiFill onFill={applyAi} />}
        <ol className="mb-5 flex gap-1 overflow-x-auto">
          {STEPS.map((label, i) => (
            <li key={label}>
              <button
                type="button"
                onClick={() => setStep(i)}
                className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm whitespace-nowrap ${i === step ? "bg-bg-alt font-semibold" : "text-muted hover:text-ink"}`}
              >
                <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs ${i === step ? "bg-accent text-on-inv" : i < step ? "bg-ok-bg text-ok" : "bg-bg-alt"}`}>{i + 1}</span>
                {label}
              </button>
            </li>
          ))}
        </ol>

        <div className="card flex flex-col gap-4 p-4 sm:p-5">
          {step === 0 && (
            <>
              <div className="flex rounded-xl border border-line p-0.5 text-sm">
                {(["studio", "partner"] as const).map((k) => (
                  <button key={k} type="button" onClick={() => set({ kind: k })} className={`flex-1 rounded-lg px-3 py-2 ${v.kind === k ? "bg-bg-alt font-semibold" : "text-muted"}`}>
                    {k === "studio" ? "Khách của tiệm" : "Show cho tiệm đối tác"}
                  </button>
                ))}
              </div>
              <label>
                <span className="label">Tiêu đề *</span>
                <input className="field" value={v.title} onChange={(e) => set({ title: e.target.value })} placeholder="Chụp ảnh cưới" maxLength={200} />
              </label>
              {v.sessions.map((s, i) => (
                <fieldset key={s.id ?? i} className="rounded-2xl border border-line p-3">
                  <legend className="px-1 text-sm font-semibold">{v.sessions.length > 1 ? `Buổi ${i + 1}` : "Thời gian"}</legend>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <label>
                      <span className="label">Ngày</span>
                      <input type="date" className="field" value={s.date} onChange={(e) => setSess(i, { date: e.target.value })} />
                    </label>
                    <label>
                      <span className="label">Bắt đầu</span>
                      <input type="time" className="field" value={s.time} onChange={(e) => setSess(i, { time: e.target.value, endTime: e.target.value && !s.endTime ? addMin(e.target.value, pkg?.duration ?? 60) : s.endTime })} />
                    </label>
                    <label>
                      <span className="label">Kết thúc</span>
                      <input type="time" className="field" value={s.endTime} onChange={(e) => setSess(i, { endTime: e.target.value })} />
                    </label>
                  </div>
                  <label className="mt-3 block">
                    <span className="label">Địa điểm</span>
                    <input className="field" value={s.address} onChange={(e) => setSess(i, { address: e.target.value })} placeholder="Studio MTK, nhà hàng…" />
                  </label>
                  {(brideGroom || s.brideAddress || s.groomAddress) && (
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <label>
                        <span className="label">Nhà cô dâu</span>
                        <input className="field" value={s.brideAddress} onChange={(e) => setSess(i, { brideAddress: e.target.value })} />
                      </label>
                      <label>
                        <span className="label">Nhà chú rể</span>
                        <input className="field" value={s.groomAddress} onChange={(e) => setSess(i, { groomAddress: e.target.value })} />
                      </label>
                    </div>
                  )}
                  {v.sessions.length > 1 && (
                    <button type="button" className="mt-2 flex items-center gap-1 text-sm text-danger" onClick={() => set({ sessions: v.sessions.filter((_, k) => k !== i) })}>
                      <IconTrash size={15} /> Bỏ buổi này
                    </button>
                  )}
                </fieldset>
              ))}
              <button
                type="button"
                className="btn btn-ghost self-start"
                onClick={() => set({ sessions: [...v.sessions, { date: v.sessions.at(-1)?.date ?? "", time: "", endTime: "", address: "", brideAddress: "", groomAddress: "" }] })}
              >
                <IconPlus size={16} /> Thêm buổi
              </button>
              <label>
                <span className="label">Ghi chú</span>
                <textarea className="field min-h-20" value={v.notes} onChange={(e) => set({ notes: e.target.value })} />
              </label>
            </>
          )}

          {step === 1 && (
            <>
              <div className="flex rounded-xl border border-line p-0.5 text-sm">
                {(["existing", "new"] as const).map((k) => (
                  <button key={k} type="button" onClick={() => setClientMode(k)} className={`flex-1 rounded-lg px-3 py-2 ${clientMode === k ? "bg-bg-alt font-semibold" : "text-muted"}`}>
                    {k === "existing" ? "Khách có sẵn" : "Khách hàng mới"}
                  </button>
                ))}
              </div>
              {clientMode === "existing" ? (
                <div>
                  <input className="field mb-2" value={clientQ} onChange={(e) => setClientQ(e.target.value)} placeholder="Tìm theo tên hoặc số điện thoại" />
                  <div className="max-h-72 overflow-y-auto rounded-2xl border border-line">
                    <button type="button" onClick={() => set({ clientId: null })} className={`block w-full px-3 py-2.5 text-left text-sm ${!v.clientId ? "bg-bg-alt font-semibold" : "text-muted"}`}>
                      Chưa gắn khách
                    </button>
                    {filteredClients.map((c) => (
                      <button key={c.id} type="button" onClick={() => set({ clientId: c.id })} className={`flex w-full items-center justify-between border-t border-line px-3 py-2.5 text-left text-sm ${v.clientId === c.id ? "bg-accent/15 font-semibold" : "hover:bg-bg-alt"}`}>
                        <span>{c.name}</span>
                        <span className="text-xs text-muted">{c.phone}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="sm:col-span-2">
                    <span className="label">Tên khách hàng *</span>
                    <input className="field" value={newClient.name} onChange={(e) => setNewClient({ ...newClient, name: e.target.value })} placeholder="Anna & Ben Trần" />
                  </label>
                  <label>
                    <span className="label">Số điện thoại</span>
                    <input className="field" inputMode="tel" value={newClient.phone} onChange={(e) => setNewClient({ ...newClient, phone: e.target.value })} />
                  </label>
                  <label>
                    <span className="label">Email</span>
                    <input className="field" type="email" value={newClient.email} onChange={(e) => setNewClient({ ...newClient, email: e.target.value })} />
                  </label>
                </div>
              )}
              <label>
                <span className="label">Milestone</span>
                <select className="field" value={v.milestoneId ?? ""} onChange={(e) => set({ milestoneId: Number(e.target.value) || null })}>
                  {data.milestones.map((m) => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
              </label>
            </>
          )}

          {step === 2 && (
            <>
              <label>
                <span className="label">Gói chụp</span>
                <select className="field" value={v.packageId ?? ""} onChange={(e) => choosePackage(Number(e.target.value) || null)}>
                  <option value="">Buổi chụp tuỳ chỉnh</option>
                  {data.packages.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                      {p.price ? ` · ${vnd(p.price)}` : ""}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label>
                  <span className="label">Giá</span>
                  <MoneyInput value={v.price} onChange={(n) => set({ price: n })} />
                </label>
                <label>
                  <span className="label">Tiền tệ</span>
                  <input className="field" value="VND" readOnly />
                </label>
              </div>
              <div>
                <p className="label">Dịch vụ thêm</p>
                {v.extras.map((e, i) => (
                  <div key={i} className="mb-2 grid grid-cols-[1fr_4rem_7rem_auto] items-center gap-2">
                    <input className="field" value={e.name} onChange={(x) => set({ extras: v.extras.map((y, k) => (k === i ? { ...y, name: x.target.value } : y)) })} placeholder="Tên dịch vụ" />
                    <input className="field px-2 text-center" type="number" min={1} value={e.qty} onChange={(x) => set({ extras: v.extras.map((y, k) => (k === i ? { ...y, qty: Math.max(1, Number(x.target.value) || 1) } : y)) })} aria-label="Số lượng" />
                    <MoneyInput value={e.price} onChange={(n) => set({ extras: v.extras.map((y, k) => (k === i ? { ...y, price: n } : y)) })} ariaLabel="Đơn giá" />
                    <button type="button" className="p-2 text-danger" aria-label="Bỏ" onClick={() => set({ extras: v.extras.filter((_, k) => k !== i) })}>
                      <IconTrash size={16} />
                    </button>
                  </div>
                ))}
                <div className="flex flex-wrap gap-2">
                  {data.addOns
                    .filter((x) => !v.extras.some((e) => e.addOnId === x.id))
                    .map((x) => (
                      <button key={x.id} type="button" className="chip hover:border-line-hover" onClick={() => set({ extras: [...v.extras, { addOnId: x.id, name: x.name, qty: 1, price: x.price, cost: x.cost }] })}>
                        + {x.name}
                      </button>
                    ))}
                  <button type="button" className="chip" onClick={() => set({ extras: [...v.extras, { addOnId: null, name: "", qty: 1, price: 0, cost: 0 }] })}>
                    + Dịch vụ khác
                  </button>
                </div>
              </div>
              <MoneyTable rows={[["Giá buổi chụp", v.price], ["Dịch vụ thêm", extraTotal], ["Tổng", total], [`Doanh thu (chưa gồm VAT${data.vat.rate ? ` ${data.vat.rate}%` : ""})`, revenue], ["Chi phí dịch vụ thêm", -extraCost], ["Lương buổi chụp", -v.crewFee], ["Thu nhập ròng", net]]} />
            </>
          )}

          {step === 3 && (
            <>
              <label>
                <span className="label">Người phụ trách</span>
                <select
                  className="field"
                  value={v.assigneeId ? `p${v.assigneeId}` : v.teamId ? `t${v.teamId}` : ""}
                  onChange={(e) => {
                    const val = e.target.value;
                    const pid = val.startsWith("p") ? Number(val.slice(1)) : null;
                    const fee = data.staff.find((p) => p.id === pid)?.perShoot ?? 0;
                    set({ assigneeId: pid, teamId: val.startsWith("t") ? Number(val.slice(1)) : null, crewFee: v.crewFee || fee * Math.max(1, v.sessions.length) });
                  }}
                >
                  <option value="">Chưa giao</option>
                  <optgroup label="Thành viên">
                    {data.staff.filter((p) => p.internal).map((p) => (
                      <option key={p.id} value={`p${p.id}`}>{p.name}</option>
                    ))}
                  </optgroup>
                  {data.staff.some((p) => !p.internal) && (
                    <optgroup label="Người ngoài studio">
                      {data.staff.filter((p) => !p.internal).map((p) => (
                        <option key={p.id} value={`p${p.id}`}>{p.name}</option>
                      ))}
                    </optgroup>
                  )}
                  {data.teams.length > 0 && (
                    <optgroup label="Team">
                      {data.teams.map((t) => (
                        <option key={t.id} value={`t${t.id}`}>{t.name}</option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </label>
              <label>
                <span className="label">Lương buổi chụp</span>
                <MoneyInput value={v.crewFee} onChange={(n) => set({ crewFee: n })} />
                <span className="mt-1 block text-xs text-muted">Khi lịch chụp sang cột thứ 3 (Đã chụp) trở đi, khoản này vào Bảng lương của người phụ trách.</span>
              </label>
              <MoneyTable rows={[["Tổng", total], ["Lương buổi chụp", -v.crewFee], ["Thu nhập ròng", net]]} />
            </>
          )}

          {warnings.length > 0 && (
            <ul className="rounded-2xl bg-warn-bg p-3 text-sm text-warn">
              {warnings.map((w) => (
                <li key={w}>⚠ {w}</li>
              ))}
            </ul>
          )}
          {err && <p className="text-sm text-danger">{err}</p>}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
            <button type="button" className="btn btn-ghost" onClick={() => (step ? setStep(step - 1) : router.back())}>
              {step ? "Quay lại" : "Huỷ"}
            </button>
            <div className="flex gap-2">
              {v.id && step < 3 && (
                <button type="button" className="btn btn-ghost" disabled={pending} onClick={submit}>
                  Lưu
                </button>
              )}
              <button type="button" className="btn btn-primary" disabled={pending} onClick={next}>
                {pending ? "Đang lưu…" : step < 3 ? "Tiếp tục" : v.id ? "Lưu thay đổi" : "Tạo lịch chụp"}
              </button>
            </div>
          </div>
        </div>
      </div>

      <aside className="lg:sticky lg:top-32 lg:self-start">
        <div className="card p-4 text-sm">
          <p className="mb-3 text-xs font-bold tracking-[0.14em] text-muted uppercase">Tóm tắt</p>
          <dl className="flex flex-col gap-3">
            <div>
              <dt className="text-xs text-muted">Lịch chụp</dt>
              <dd className="font-medium">{v.title || "—"}</dd>
              {v.sessions.filter((s) => s.date).map((s, i) => (
                <dd key={i} className="text-xs text-muted">
                  {s.date.split("-").reverse().join("/")} {s.time && `· ${s.time}${s.endTime ? `–${s.endTime}` : ""}`}
                </dd>
              ))}
            </div>
            <div>
              <dt className="text-xs text-muted">Khách hàng</dt>
              <dd className="font-medium">{clientMode === "new" ? newClient.name || "—" : client?.name ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Buổi chụp</dt>
              <dd className="font-medium">{pkg?.name ?? "Tuỳ chỉnh"}</dd>
              <dd className="text-xs text-muted">{vnd(total)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Người phụ trách</dt>
              <dd className="font-medium">{person?.name ?? team?.name ?? "—"}</dd>
            </div>
          </dl>
        </div>
      </aside>
    </div>
  );
}

function MoneyTable({ rows }: { rows: [string, number][] }) {
  return (
    <table className="w-full text-sm">
      <tbody>
        {rows.map(([k, n], i) => (
          <tr key={k} className={i === rows.length - 1 ? "border-t border-line font-semibold" : ""}>
            <td className="py-1.5 text-muted">{k}</td>
            <td className={`py-1.5 text-right tabular-nums ${n < 0 ? "text-danger" : ""}`}>{vnd(n)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
