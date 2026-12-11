"use client";

import { useActionState, useState } from "react";
import { addPartnerItemAction, type PartnerFormState } from "@/app/partner-actions";
import { MoneyInput } from "./money-input";

const EXTRA_PRESETS = ["Tăng ca", "Ngoại cảnh xa", "Retouch gấp"];

/** Thêm một dòng "Công chụp" hoặc "Phụ phí" vào sổ đối tác. */
export function PartnerItemForm({ partnerId, defaultRate, today }: { partnerId: string; defaultRate: number; today: string }) {
  const [type, setType] = useState<"shoot" | "extra">("shoot");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState(defaultRate);
  const [date, setDate] = useState(today);

  const [state, action, pending] = useActionState(async (prev: PartnerFormState, fd: FormData) => {
    const res = await addPartnerItemAction(prev, fd);
    if (!res?.error) {
      setDescription("");
      setAmount(type === "shoot" ? defaultRate : 0);
    }
    return res;
  }, null);

  const switchType = (t: "shoot" | "extra") => {
    setType(t);
    setDescription("");
    setAmount(t === "shoot" ? defaultRate : 0);
  };

  return (
    <form action={action} className="card flex flex-col gap-3 p-4">
      <input type="hidden" name="partnerId" value={partnerId} />
      <input type="hidden" name="itemType" value={type} />
      <div className="inline-flex self-start rounded-full border border-line p-0.5 text-sm font-semibold">
        {(
          [
            ["shoot", "+ Công chụp"],
            ["extra", "+ Phụ phí"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => switchType(k)}
            className={`rounded-full px-3.5 py-1.5 ${type === k ? "bg-inv text-on-inv" : "text-muted"}`}
            aria-pressed={type === k}
          >
            {label}
          </button>
        ))}
      </div>
      {type === "extra" && (
        <div className="flex flex-wrap gap-2">
          {EXTRA_PRESETS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setDescription(p)}
              className={`chip px-3 py-1.5 ${description === p ? "bg-accent text-white" : "bg-bg-alt"}`}
            >
              {p}
            </button>
          ))}
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-[9.5rem_1fr_11rem]">
        <label className="block">
          <span className="label">Ngày</span>
          <input type="date" name="workDate" value={date} onChange={(e) => setDate(e.target.value)} className="field" />
        </label>
        <label className="block">
          <span className="label">Nội dung *</span>
          <input
            name="description"
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="field"
            placeholder={type === "shoot" ? "VD: Chụp cưới Lan & Minh" : "VD: Tăng ca 2 tiếng"}
          />
        </label>
        <label className="block">
          <span className="label">Số tiền *</span>
          <MoneyInput name="amount" value={amount} onChange={setAmount} />
        </label>
      </div>
      {state?.error && <p className="rounded-md bg-danger-bg px-3 py-2 text-sm text-danger">{state.error}</p>}
      <div>
        <button className="btn btn-primary" disabled={pending}>
          {pending ? "Đang lưu…" : type === "shoot" ? "Thêm công chụp" : "Thêm phụ phí"}
        </button>
      </div>
    </form>
  );
}
