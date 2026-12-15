"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { saveRentalAction } from "@/app/stock-actions";
import { MoneyInput } from "@/components/money-input";

type Item = { id: number; name: string; code: string | null; quantity: number; rentPrice: number; photoId: number | null };
type Res = { rentalId: number; itemId: number; qty: number; from: number; to: number };
export type RentalInitial = {
  id: number | null;
  pickupAt: string;
  returnAt: string;
  lines: { itemId: number; qty: number }[];
  clientId: string | null;
  price: number;
  deposit: number;
  note: string;
};

const vnd = (n: number) => `${new Intl.NumberFormat("vi-VN").format(n)} ₫`;
const toMs = (s: string) => (s ? new Date(`${s}:00+07:00`).getTime() : NaN);

export function RentalForm({ items, reservations, clients, initial }: { items: Item[]; reservations: Res[]; clients: { id: string; name: string; phone: string | null }[]; initial: RentalInitial }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [v, setV] = useState(initial);
  const [priceTouched, setPriceTouched] = useState(Boolean(initial.id));
  const [mode, setMode] = useState<"existing" | "new">(initial.clientId || clients.length ? "existing" : "new");
  const [nc, setNc] = useState({ name: "", phone: "" });
  const [q, setQ] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const from = toMs(v.pickupAt);
  const to = toMs(v.returnAt);
  const free = useMemo(() => {
    const m = new Map<number, number>();
    for (const it of items) {
      const used = reservations.filter((r) => r.itemId === it.id && r.rentalId !== v.id && r.from < to && r.to > from).reduce((s, r) => s + r.qty, 0);
      m.set(it.id, Math.max(0, it.quantity - used));
    }
    return m;
  }, [items, reservations, from, to, v.id]);
  const suggested = v.lines.reduce((s, l) => s + (items.find((i) => i.id === l.itemId)?.rentPrice ?? 0) * l.qty, 0);
  const price = priceTouched ? v.price : suggested;
  const setQty = (itemId: number, qty: number) => {
    const rest = v.lines.filter((l) => l.itemId !== itemId);
    setV({ ...v, lines: qty > 0 ? [...rest, { itemId, qty }] : rest });
  };
  const validDates = Number.isFinite(from) && Number.isFinite(to) && to > from;

  const submit = () =>
    start(async () => {
      if (mode === "new" && !nc.name.trim() && !v.clientId) {
        setErr("Nhập tên khách hoặc chọn khách có sẵn");
        return;
      }
      const r = await saveRentalAction({
        id: v.id,
        pickupAt: v.pickupAt,
        returnAt: v.returnAt,
        lines: v.lines,
        clientId: mode === "existing" ? v.clientId : null,
        newClient: mode === "new" && nc.name.trim() ? nc : null,
        price,
        deposit: v.deposit,
        note: v.note,
      });
      if (r.error) setErr(r.error);
      else router.push(`/kho-do/thue/${r.id}`);
    });

  const shown = items.filter((i) => !q.trim() || `${i.name} ${i.code ?? ""}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="card flex flex-col gap-4 p-4 sm:p-5">
      <ol className="flex gap-2 text-sm">
        {["Giữ đồ", "Khách & tiền"].map((s, i) => (
          <li key={s} className={`flex items-center gap-2 rounded-xl px-3 py-1.5 ${i === step ? "bg-bg-alt font-semibold" : "text-muted"}`}>
            <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs ${i === step ? "bg-accent text-on-inv" : "bg-bg-alt"}`}>{i + 1}</span>
            {s}
          </li>
        ))}
      </ol>

      {step === 0 && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              <span className="label">Khách nhận đồ</span>
              <input type="datetime-local" className="field" value={v.pickupAt} onChange={(e) => setV({ ...v, pickupAt: e.target.value })} />
            </label>
            <label>
              <span className="label">Khách trả đồ</span>
              <input type="datetime-local" className="field" value={v.returnAt} onChange={(e) => setV({ ...v, returnAt: e.target.value })} />
            </label>
          </div>
          {!validDates && <p className="text-sm text-warn">Chọn giờ nhận và giờ trả (trả phải sau nhận) để xem đồ còn trống.</p>}
          <input className="field" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm món đồ theo tên, mã" />
          <ul className="flex max-h-[28rem] flex-col divide-y divide-line overflow-y-auto rounded-2xl border border-line">
            {shown.map((it) => {
              const qty = v.lines.find((l) => l.itemId === it.id)?.qty ?? 0;
              const f = free.get(it.id) ?? 0;
              return (
                <li key={it.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                  {it.photoId ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/api/kho-do/anh/${it.photoId}`} alt="" className="h-11 w-11 shrink-0 rounded-lg object-cover" />
                  ) : (
                    <span className="h-11 w-11 shrink-0 rounded-lg bg-bg-alt" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{it.name}</span>
                    <span className={`text-xs ${validDates && f === 0 ? "text-danger" : "text-muted"}`}>
                      {it.code && `${it.code} · `}
                      {validDates ? `còn ${f}/${it.quantity}` : `${it.quantity} cái`} · {vnd(it.rentPrice)}
                    </span>
                  </span>
                  <span className="flex items-center gap-1">
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setQty(it.id, qty - 1)} disabled={!qty} aria-label="Bớt">
                      −
                    </button>
                    <span className="w-6 text-center tabular-nums">{qty}</span>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setQty(it.id, qty + 1)} disabled={!validDates || qty >= f} aria-label="Thêm">
                      +
                    </button>
                  </span>
                </li>
              );
            })}
            {shown.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted">Chưa có món đồ cho thuê. Thêm ở tab Món đồ và bật &quot;Cho khách thuê&quot;.</li>}
          </ul>
        </>
      )}

      {step === 1 && (
        <>
          <div className="flex rounded-xl border border-line p-0.5 text-sm">
            {(["existing", "new"] as const).map((k) => (
              <button key={k} type="button" onClick={() => setMode(k)} className={`flex-1 rounded-lg px-3 py-2 ${mode === k ? "bg-bg-alt font-semibold" : "text-muted"}`}>
                {k === "existing" ? "Khách có sẵn" : "Khách mới"}
              </button>
            ))}
          </div>
          {mode === "existing" ? (
            <select className="field" value={v.clientId ?? ""} onChange={(e) => setV({ ...v, clientId: e.target.value || null })}>
              <option value="">Chưa gắn khách</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.phone ? ` · ${c.phone}` : ""}
                </option>
              ))}
            </select>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <input className="field" value={nc.name} onChange={(e) => setNc({ ...nc, name: e.target.value })} placeholder="Tên khách *" maxLength={120} />
              <input className="field" inputMode="tel" value={nc.phone} onChange={(e) => setNc({ ...nc, phone: e.target.value })} placeholder="Số điện thoại" maxLength={30} />
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              <span className="label">Tiền thuê</span>
              <MoneyInput
                value={price}
                onChange={(n) => {
                  setPriceTouched(true);
                  setV({ ...v, price: n });
                }}
              />
              <span className="mt-1 block text-xs text-muted">Theo giá từng món: {vnd(suggested)}</span>
            </label>
            <label>
              <span className="label">Tiền cọc giữ đồ</span>
              <MoneyInput value={v.deposit} onChange={(n) => setV({ ...v, deposit: n })} />
              <span className="mt-1 block text-xs text-muted">Cọc không tính vào Đã thu, hoàn lại khi khách trả đồ.</span>
            </label>
          </div>
          <label>
            <span className="label">Ghi chú</span>
            <textarea className="field min-h-16" value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} maxLength={2000} />
          </label>
        </>
      )}

      {err && <p className="text-sm text-danger">{err}</p>}
      <div className="flex justify-between gap-2 border-t border-line pt-4">
        <button type="button" className="btn btn-ghost" onClick={() => (step ? setStep(0) : router.back())}>
          {step ? "Quay lại" : "Huỷ"}
        </button>
        {step === 0 ? (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              if (!validDates) return setErr("Chọn giờ nhận và trả đồ");
              if (!v.lines.length) return setErr("Chọn ít nhất một món đồ");
              setErr(null);
              setStep(1);
            }}
          >
            Tiếp tục · {v.lines.reduce((s, l) => s + l.qty, 0)} món
          </button>
        ) : (
          <button type="button" className="btn btn-primary" disabled={pending} onClick={submit}>
            {pending ? "Đang lưu…" : v.id ? "Lưu đơn thuê" : "Tạo đơn thuê"}
          </button>
        )}
      </div>
    </div>
  );
}
