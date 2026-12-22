"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { markCareAction, sendCareEmailAction, setCareOptOutAction } from "@/app/care-actions";
import { CopyButton } from "@/components/copy-button";

export type CareCardData = {
  clientId: string;
  name: string;
  phone: string | null;
  email: string | null;
  wave: string;
  label: string;
  kind: "m6" | "m12" | "tet";
  lastDate: string;
  months: number;
  booking: { id: string; title: string };
  message: string;
  subject: string;
};

const TONE = { m6: "bg-accent/15 text-ink", m12: "bg-ok-bg text-ok", tet: "bg-danger-bg text-danger" } as const;
const zalo = (p: string) => `https://zalo.me/${p.replace(/[^\d+]/g, "").replace(/^\+84/, "0")}`;

export function CareCard({ d, canMail }: { d: CareCardData; canMail: boolean }) {
  const [text, setText] = useState(d.message);
  const [subject, setSubject] = useState(d.subject);
  const [mailOpen, setMailOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [gone, setGone] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const act = (fn: () => Promise<{ error?: string } | void>, doneMsg: string) =>
    start(async () => {
      setErr(null);
      const r = await fn();
      if (r && r.error) setErr(r.error);
      else setGone(doneMsg);
    });

  if (gone) return <li className="card p-3 text-sm text-muted">✓ {d.name}: {gone}</li>;

  return (
    <li className="card flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2">
            <Link href={`/khach-hang?muc=cham-soc&xem=${d.clientId}`} scroll={false} className="font-semibold hover:underline">
              {d.name}
            </Link>
            <span className={`chip text-xs ${TONE[d.kind]}`}>{d.label}</span>
          </p>
          <p className="text-xs text-muted">
            <Link href={`/lich-chup/${d.booking.id}`} className="hover:underline">
              {d.booking.title}
            </Link>{" "}
            · {d.lastDate.split("-").reverse().join("/")} · {d.months} tháng trước
          </p>
          <p className="text-xs text-muted">
            {d.phone ?? "Chưa có SĐT"}
            {d.email && ` · ${d.email}`}
          </p>
        </div>
      </div>

      <textarea className="field min-h-28 text-sm" value={text} onChange={(e) => setText(e.target.value)} aria-label={`Tin nhắn cho ${d.name}`} />

      {mailOpen && d.email && (
        <div className="flex flex-col gap-2 rounded-2xl border border-line p-3">
          <p className="text-sm">
            Gửi tới <strong>{d.email}</strong>
          </p>
          <label>
            <span className="label">Tiêu đề</span>
            <input className="field" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} />
          </label>
          <p className="text-xs text-muted">Nội dung thư là tin nhắn ở trên. Cuối thư tự thêm tên studio và số điện thoại.</p>
          {!canMail && (
            <p className="rounded-xl bg-warn-bg p-2 text-xs text-warn">
              Chưa cho phép gửi email. Vào{" "}
              <Link href="/cai-dat?section=tai-khoan#gmail" className="underline">
                Cài đặt › Tài khoản
              </Link>{" "}
              bấm “Cho phép gửi email”.
            </p>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={pending}
              onClick={() => act(() => sendCareEmailAction(d.clientId, d.wave, d.email!, subject, text), "đã gửi email, ghi là Đã nhắn")}
            >
              {pending ? "Đang gửi…" : "Gửi"}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMailOpen(false)}>
              Đóng
            </button>
          </div>
        </div>
      )}

      {err && <p className="text-sm text-danger">{err}</p>}

      <div className="flex flex-wrap items-center gap-2">
        <CopyButton text={text} label="Sao chép tin nhắn" />
        {d.phone && (
          <>
            <a href={zalo(d.phone)} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">
              Mở Zalo
            </a>
            <a href={`tel:${d.phone}`} className="btn btn-ghost btn-sm">
              Gọi
            </a>
          </>
        )}
        {d.email && !mailOpen && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMailOpen(true)}>
            Gửi email
          </button>
        )}
        <span className="flex-1" />
        <button type="button" className="btn btn-primary btn-sm" disabled={pending} onClick={() => act(() => markCareAction(d.clientId, d.wave, "contacted"), "đã ghi là Đã nhắn")}>
          Đã nhắn
        </button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={pending} onClick={() => act(() => markCareAction(d.clientId, d.wave, "skipped"), "đã bỏ qua đợt này")}>
          Bỏ qua đợt này
        </button>
        <button
          type="button"
          className="text-xs text-muted underline hover:text-danger"
          disabled={pending}
          onClick={() => {
            if (confirm(`Không nhắc chăm sóc lại ${d.name} nữa? (Bật lại được trong chi tiết khách.)`)) act(() => setCareOptOutAction(d.clientId, true), "đã tắt chăm sóc lại");
          }}
        >
          Không chăm sóc khách này
        </button>
      </div>
    </li>
  );
}
