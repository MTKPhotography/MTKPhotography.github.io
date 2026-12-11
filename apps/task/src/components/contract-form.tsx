"use client";

import { useState, useTransition } from "react";
import { saveContractAction } from "@/app/finance-actions";
import type { PaymentMethod, Person, ServicePackage } from "@/db/schema";
import { formatVnd } from "@/lib/money";
import { IconPlus, IconTrash } from "./icons";
import { MoneyInput } from "./money-input";
import { emptyShoot, type ContractDraft, type ShootDraft } from "@/lib/contract-draft";

const DURATIONS = [
  { v: "", l: "1 giờ" },
  { v: "120", l: "2 giờ" },
  { v: "180", l: "3 giờ" },
  { v: "240", l: "4 giờ" },
  { v: "360", l: "6 giờ" },
  { v: "480", l: "Cả buổi (8 giờ)" },
  { v: "720", l: "Cả ngày (12 giờ)" },
];

const ROLES = [
  { key: "photo", label: "Photographer", match: /photo|chụp|chup|nhiếp|nhiep/i },
  { key: "makeup", label: "Makeup", match: /makeup|make up|trang điểm|trang diem|mua/i },
  { key: "video", label: "Quay phim", match: /quay|video|film/i },
] as const;

export function ContractForm({
  initial,
  packages,
  people,
}: {
  initial: ContractDraft;
  packages: ServicePackage[];
  people: Person[];
}) {
  const isNew = !initial.id;
  const [c, setC] = useState(initial);
  const [deposit, setDeposit] = useState(0);
  const [depositMethod, setDepositMethod] = useState<PaymentMethod>("transfer");
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();

  const staff = people.filter((p) => p.active || c.shoots.some((s) => [s.photoId, s.makeupId, s.videoId].includes(String(p.id))));
  const set = (patch: Partial<ContractDraft>) => setC((prev) => ({ ...prev, ...patch }));
  const setShoot = (i: number, patch: Partial<ShootDraft>) =>
    setC((prev) => ({ ...prev, shoots: prev.shoots.map((s, j) => (j === i ? { ...s, ...patch } : s)) }));

  const pkg = packages.find((p) => String(p.id) === c.packageId);
  const choosePackage = (id: string) => {
    const p = packages.find((x) => String(x.id) === id);
    setC((prev) => ({
      ...prev,
      packageId: id,
      totalAmount: prev.totalAmount || p?.defaultPrice || 0,
      shoots: prev.shoots.map((s) =>
        p
          ? { ...s, locationMode: p.locationMode, location: s.location || (p.locationMode === "single" ? p.defaultLocation ?? "" : "") }
          : s,
      ),
    }));
  };

  const fees = c.shoots.reduce(
    (acc, s) => ({
      photo: acc.photo + (s.photoId ? s.photoFee : 0),
      makeup: acc.makeup + (s.makeupId ? s.makeupFee : 0),
      video: acc.video + (s.videoId ? s.videoFee : 0),
    }),
    { photo: 0, makeup: 0, video: 0 },
  );
  const feeSum = fees.photo + fees.makeup + fees.video;

  const submit = () => {
    setError(null);
    start(async () => {
      const res = await saveContractAction({
        ...c,
        packageId: c.packageId || null,
        deposit: isNew && deposit > 0 ? { amount: deposit, method: depositMethod } : null,
        shoots: c.shoots.map((s) => ({
          ...s,
          durationMinutes: s.durationMinutes || null,
          photoId: s.photoId || null,
          makeupId: s.makeupId || null,
          videoId: s.videoId || null,
        })),
      });
      if (res?.error) setError(res.error);
    });
  };

  return (
    <form
      className="flex flex-col gap-8"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {/* ---------- Khách & gói ---------- */}
      <section className="card flex flex-col gap-4 p-4 sm:p-5">
        <h2 className="text-[0.78rem] font-bold tracking-[0.14em] text-muted uppercase">Khách hàng & gói</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label>
            <span className="label">Tên khách *</span>
            <input
              className="field text-base font-medium"
              required
              value={c.clientName}
              onChange={(e) => set({ clientName: e.target.value })}
              placeholder="VD: Thành Vinh & Thúy Nga"
              autoFocus={isNew && !c.clientName}
            />
          </label>
          <label>
            <span className="label">Số điện thoại / Zalo</span>
            <input className="field" inputMode="tel" value={c.phone} onChange={(e) => set({ phone: e.target.value })} placeholder="0901 234 567" />
          </label>
          <label>
            <span className="label">Gói dịch vụ</span>
            <select className="field" value={c.packageId} onChange={(e) => choosePackage(e.target.value)}>
              <option value="">Chọn gói</option>
              {packages.filter((p) => p.active || String(p.id) === c.packageId).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.defaultPrice ? ` · ${formatVnd(p.defaultPrice)}` : ""}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="label">Tổng giá trị hợp đồng</span>
            <MoneyInput value={c.totalAmount} onChange={(n) => set({ totalAmount: n })} />
          </label>
        </div>
        {isNew && (
          <div className="grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
            <label>
              <span className="label">Tiền cọc đã nhận (nếu có)</span>
              <MoneyInput value={deposit} onChange={setDeposit} />
            </label>
            <div>
              <span className="label">Hình thức</span>
              <div className="flex gap-2">
                {(["transfer", "cash"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setDepositMethod(m)}
                    className={`btn btn-sm flex-1 ${depositMethod === m ? "btn-primary" : "btn-ghost"}`}
                  >
                    {m === "transfer" ? "Chuyển khoản" : "Tiền mặt"}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
        <label>
          <span className="label">Ghi chú</span>
          <textarea className="field min-h-20" value={c.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="Yêu cầu riêng, số ảnh, album, váy..." />
        </label>
      </section>

      {/* ---------- Buổi chụp ---------- */}
      <section className="flex flex-col gap-4">
        <h2 className="text-[0.78rem] font-bold tracking-[0.14em] text-muted uppercase">Buổi chụp & ê-kíp</h2>
        {c.shoots.map((s, i) => {
          const sub = (s.photoId ? s.photoFee : 0) + (s.makeupId ? s.makeupFee : 0) + (s.videoId ? s.videoFee : 0);
          return (
            <div key={s.id ?? `new-${i}`} className="card flex flex-col gap-4 p-4 sm:p-5">
              <div className="flex items-center justify-between gap-3">
                <span className="h-display text-lg">Buổi {i + 1}</span>
                {c.shoots.length > 1 && (
                  <button
                    type="button"
                    className="btn btn-sm px-2 text-danger"
                    aria-label={`Bỏ buổi ${i + 1}`}
                    onClick={() => {
                      if (!s.id || confirm(`Bỏ buổi ${i + 1}? Việc trong Lịch và tiền công chưa chi của buổi này sẽ bị xoá khi lưu.`)) {
                        setC((prev) => ({ ...prev, shoots: prev.shoots.filter((_, j) => j !== i) }));
                      }
                    }}
                  >
                    <IconTrash size={17} />
                  </button>
                )}
              </div>
              <div className="grid gap-4 sm:grid-cols-[1.4fr_1fr_0.8fr_1fr]">
                <label>
                  <span className="label">Tên buổi</span>
                  <input className="field" value={s.label} onChange={(e) => setShoot(i, { label: e.target.value })} placeholder={pkg?.name ?? "VD: Ngày cưới"} />
                </label>
                <label>
                  <span className="label">Ngày chụp</span>
                  <input type="date" className="field" value={s.date} onChange={(e) => setShoot(i, { date: e.target.value })} />
                </label>
                <label>
                  <span className="label">Giờ</span>
                  <input type="time" className="field" value={s.time} disabled={!s.date} onChange={(e) => setShoot(i, { time: e.target.value })} />
                </label>
                <label>
                  <span className="label">Thời lượng</span>
                  <select className="field" value={s.durationMinutes} onChange={(e) => setShoot(i, { durationMinutes: e.target.value })}>
                    {DURATIONS.map((d) => (
                      <option key={d.v} value={d.v}>{d.l}</option>
                    ))}
                    {s.durationMinutes && !DURATIONS.some((d) => d.v === s.durationMinutes) && (
                      <option value={s.durationMinutes}>{s.durationMinutes} phút</option>
                    )}
                  </select>
                </label>
              </div>

              <div>
                <span className="label">Địa điểm</span>
                <div className="mb-3 inline-flex rounded-full border border-line p-0.5 text-sm font-semibold">
                  {(
                    [
                      ["single", "1 địa điểm chụp"],
                      ["bride_groom", "Nhà Cô dâu & Chú rể"],
                    ] as const
                  ).map(([m, l]) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setShoot(i, { locationMode: m })}
                      className={`rounded-full px-3.5 py-1.5 ${s.locationMode === m ? "bg-inv text-on-inv" : "text-muted"}`}
                    >
                      {l}
                    </button>
                  ))}
                </div>
                {s.locationMode === "single" ? (
                  <input
                    className="field"
                    value={s.location}
                    onChange={(e) => setShoot(i, { location: e.target.value })}
                    placeholder="VD: Hồ Trị An, Đồng Nai (không bắt buộc)"
                  />
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label>
                      <span className="label">Nhà Cô dâu *</span>
                      <input className="field" value={s.brideLocation} onChange={(e) => setShoot(i, { brideLocation: e.target.value })} placeholder="Địa chỉ nhà Cô dâu" />
                    </label>
                    <label>
                      <span className="label">Nhà Chú rể *</span>
                      <input className="field" value={s.groomLocation} onChange={(e) => setShoot(i, { groomLocation: e.target.value })} placeholder="Địa chỉ nhà Chú rể" />
                    </label>
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-3 border-t border-line pt-4">
                {ROLES.map((r) => {
                  const idKey = `${r.key}Id` as const;
                  const feeKey = `${r.key}Fee` as const;
                  const sorted = [...staff].sort((a, b) => Number(r.match.test(b.role ?? "")) - Number(r.match.test(a.role ?? "")));
                  return (
                    <div key={r.key} className="grid grid-cols-[1fr_8.5rem] items-end gap-3 sm:grid-cols-[7rem_1fr_10rem] sm:items-center">
                      <span className="col-span-2 text-sm font-semibold sm:col-span-1">{r.label}</span>
                      <select
                        className="field"
                        aria-label={`${r.label} phụ trách`}
                        value={s[idKey]}
                        onChange={(e) => setShoot(i, { [idKey]: e.target.value } as Partial<ShootDraft>)}
                      >
                        <option value="">Chưa chọn</option>
                        {sorted.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                            {p.role ? ` (${p.role})` : ""}
                          </option>
                        ))}
                      </select>
                      <MoneyInput
                        ariaLabel={`Tiền công ${r.label}`}
                        value={s[feeKey]}
                        onChange={(n) => setShoot(i, { [feeKey]: n } as Partial<ShootDraft>)}
                      />
                    </div>
                  );
                })}
                <p className="text-right text-sm text-muted">
                  Tiền công buổi này: <strong className="text-ink tabular-nums">{formatVnd(sub)}</strong>
                </p>
              </div>
            </div>
          );
        })}
        <button
          type="button"
          className="btn btn-ghost self-start"
          onClick={() => setC((prev) => ({ ...prev, shoots: [...prev.shoots, emptyShoot(pkg?.locationMode ?? "single", pkg?.locationMode === "single" ? pkg?.defaultLocation ?? "" : "")] }))}
        >
          <IconPlus size={18} /> Thêm buổi chụp
        </button>
      </section>

      {/* ---------- Tổng ---------- */}
      <section className="card flex flex-col gap-2 p-4 text-sm sm:p-5">
        <div className="flex justify-between gap-4">
          <span className="text-muted">Tổng trả công Photo + Makeup + Quay phim</span>
          <strong className="text-base tabular-nums">{formatVnd(feeSum)}</strong>
        </div>
        <p className="text-xs text-muted">
          Photo {formatVnd(fees.photo)} · Makeup {formatVnd(fees.makeup)} · Quay phim {formatVnd(fees.video)}. Khi lưu, các khoản này tự vào
          mục Lương & Chi phí với trạng thái “Chưa chi”.
        </p>
        <div className="flex justify-between gap-4 border-t border-line pt-2">
          <span className="text-muted">Còn lại sau tiền công</span>
          <strong className="tabular-nums">{formatVnd(c.totalAmount - feeSum)}</strong>
        </div>
      </section>

      {error && <p className="rounded-md bg-danger-bg px-3 py-2 text-sm text-danger">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <button className="btn btn-primary min-w-40" disabled={saving}>
          {saving ? "Đang lưu..." : isNew ? "Tạo hợp đồng" : "Lưu hợp đồng"}
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => history.back()}>
          Huỷ
        </button>
      </div>
    </form>
  );
}
