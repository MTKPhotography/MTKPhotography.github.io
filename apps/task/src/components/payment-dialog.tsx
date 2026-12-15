"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { addPaymentAction } from "@/app/finance-actions";
import type { PaymentMethod } from "@/db/schema";
import { bankName, vietQrUrl, type BankInfo } from "@/lib/banks";
import { formatVnd, transferNote } from "@/lib/money";
import { CopyButton } from "./copy-button";
import { IconQr, IconX } from "./icons";
import { MoneyInput } from "./money-input";

type Preset = { key: string; label: string; amount: (remaining: number) => number };

const CLIENT_PRESETS: Preset[] = [
  { key: "full", label: "100% còn lại", amount: (r) => r },
  { key: "half", label: "50% còn lại", amount: (r) => Math.round(r / 2 / 1000) * 1000 },
  { key: "fixed", label: "Thu 2 triệu", amount: () => 2_000_000 },
  { key: "custom", label: "Tự nhập số tiền", amount: () => 0 },
];

const PARTNER_PRESETS: Preset[] = [
  { key: "half", label: "50% còn lại", amount: (r) => Math.round(r / 2 / 1000) * 1000 },
  { key: "full", label: "Tất toán toàn bộ", amount: (r) => r },
  { key: "custom", label: "Tự nhập số tiền", amount: () => 0 },
];

export function PaymentDialog({
  targetType,
  targetId,
  code,
  name,
  total,
  paid,
  bank,
  buttonLabel = "Thu tiền",
  buttonClass = "btn btn-primary",
}: {
  targetType: "client_contract" | "partner_contract";
  targetId: string;
  code: string;
  name: string;
  total: number;
  paid: number;
  bank: BankInfo | null;
  buttonLabel?: string;
  buttonClass?: string;
}) {
  const presets = targetType === "client_contract" ? CLIENT_PRESETS : PARTNER_PRESETS;
  const remaining = Math.max(0, total - paid);
  const [open, setOpen] = useState(false);
  const [preset, setPreset] = useState(presets[0].key);
  const [amount, setAmount] = useState(presets[0].amount(remaining));
  const [method, setMethod] = useState<PaymentMethod>("transfer");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  const choose = (key: string) => {
    setPreset(key);
    const p = presets.find((x) => x.key === key)!;
    if (key !== "custom") setAmount(p.amount(remaining));
  };

  const content = transferNote(code, name);
  const qr = bank && amount > 0 ? vietQrUrl(bank, amount, content) : null;
  const copyText = bank
    ? [
        `Ngân hàng: ${bankName(bank.bin)}`,
        `Số tài khoản: ${bank.accountNo}`,
        `Chủ tài khoản: ${bank.accountName}`,
        `Số tiền: ${formatVnd(amount)}`,
        `Nội dung: ${content}`,
      ].join("\n")
    : "";

  const confirmPaid = () => {
    setError(null);
    start(async () => {
      const r = await addPaymentAction({ targetType, targetId, amount, method, note });
      if (r.error) setError(r.error);
      else {
        setOpen(false);
        setNote("");
      }
    });
  };

  return (
    <>
      <button
        type="button"
        className={buttonClass}
        onClick={() => {
          choose(presets[0].key);
          setOpen(true);
        }}
      >
        <IconQr size={18} /> {buttonLabel}
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label="Thu tiền">
          <div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
          <div className="relative max-h-[92dvh] w-full overflow-y-auto rounded-t-2xl border border-line bg-surface p-5 sm:max-w-2xl sm:rounded-2xl">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <p className="eyebrow text-sm">{code}</p>
                <h2 className="h-display text-xl">Thu tiền · {name}</h2>
                <p className="mt-1 text-sm text-muted">
                  Tổng {formatVnd(total)} · Đã thu {formatVnd(paid)} · <strong className="text-ink">Còn lại {formatVnd(remaining)}</strong>
                </p>
              </div>
              <button type="button" aria-label="Đóng" className="p-1" onClick={() => setOpen(false)}>
                <IconX size={22} />
              </button>
            </div>

            <div className="grid gap-5 sm:grid-cols-[1fr_15rem]">
              <div className="flex flex-col gap-4">
                <div className="grid grid-cols-2 gap-2">
                  {presets.map((p) => (
                    <label
                      key={p.key}
                      className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium ${
                        preset === p.key ? "border-ink bg-bg-alt" : "border-line"
                      }`}
                    >
                      <input type="radio" name="preset" className="accent-accent" checked={preset === p.key} onChange={() => choose(p.key)} />
                      {p.label}
                    </label>
                  ))}
                </div>
                <label>
                  <span className="label">Số tiền thu đợt này</span>
                  <MoneyInput
                    value={amount}
                    onChange={(n) => {
                      setAmount(n);
                      setPreset("custom");
                    }}
                    className="field text-lg font-semibold"
                  />
                </label>
                <div>
                  <span className="label">Hình thức</span>
                  <div className="flex gap-2">
                    {(["transfer", "cash"] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMethod(m)}
                        className={`btn btn-sm flex-1 ${method === m ? "btn-primary" : "btn-ghost"}`}
                      >
                        {m === "transfer" ? "Chuyển khoản" : "Tiền mặt"}
                      </button>
                    ))}
                  </div>
                </div>
                <label>
                  <span className="label">Ghi chú (không bắt buộc)</span>
                  <input className="field" value={note} onChange={(e) => setNote(e.target.value)} placeholder="VD: Đợt 2 sau buổi pre-wedding" />
                </label>
              </div>

              <div className="flex flex-col items-center gap-2 text-center">
                {method === "cash" ? (
                  <p className="rounded-xl bg-bg-alt p-4 text-sm text-muted">Thu tiền mặt: không cần mã QR.</p>
                ) : !bank ? (
                  <p className="rounded-xl bg-warn-bg p-4 text-sm text-warn">
                    Chưa có tài khoản nhận tiền. Vào <Link href="/tai-chinh?section=thanh-toan" className="underline">Cài đặt</Link> để thêm, mã QR sẽ tự hiện.
                  </p>
                ) : qr ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={qr} alt={`Mã VietQR ${formatVnd(amount)}`} width={240} height={240} className="aspect-square w-60 rounded-xl bg-white p-1" />
                    <p className="text-xs text-muted">
                      {bankName(bank.bin)} · {bank.accountNo}
                      <br />
                      Nội dung: <strong className="text-ink">{content}</strong>
                    </p>
                    <CopyButton text={copyText} label="Copy thông tin CK gửi khách" />
                  </>
                ) : (
                  <p className="rounded-xl bg-bg-alt p-4 text-sm text-muted">Nhập số tiền để tạo mã QR.</p>
                )}
              </div>
            </div>

            {error && <p className="mt-4 rounded-xl bg-danger-bg px-3 py-2 text-sm text-danger">{error}</p>}
            <div className="mt-5 flex flex-wrap gap-3 border-t border-line pt-4">
              <button type="button" className="btn btn-primary min-w-44" disabled={saving || amount <= 0} onClick={confirmPaid}>
                {saving ? "Đang lưu..." : `Xác nhận đã thu ${formatVnd(amount)}`}
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
                Đóng
              </button>
            </div>
            <p className="mt-2 text-xs text-muted">Bấm xác nhận khi tiền đã về tài khoản. Ngày giờ thu được lưu tự động.</p>
          </div>
        </div>
      )}
    </>
  );
}
