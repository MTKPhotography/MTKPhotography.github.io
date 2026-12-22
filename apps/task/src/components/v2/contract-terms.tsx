"use client";

import { useState, useTransition } from "react";
import { draftContractTermsAction, saveContractTermsAction } from "@/app/v2-actions";

/** Điều 6 của hợp đồng: sửa tay hoặc nhờ AI soạn. Khi in chỉ hiện phần chữ. */
export function ContractTerms({ bookingId, initial }: { bookingId: string; initial: string }) {
  const [text, setText] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [ai, startAi] = useTransition();
  const [saving, startSave] = useTransition();
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);

  return (
    <section className={lines.length ? "" : "print:hidden"}>
      <h2 className="mt-6 mb-2 font-bold">Điều 6. Điều khoản riêng</h2>
      <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-3 print:hidden">
        <textarea
          className="min-h-32 w-full rounded-lg border border-zinc-300 bg-white p-2 text-sm text-zinc-900"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Ví dụ: 6.1. Bên A chụp thêm lễ hôn phối tại nhà thờ… (để trống nếu không có, mục này sẽ không in)"
        />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-zinc-100 disabled:opacity-50"
            disabled={ai}
            onClick={() =>
              startAi(async () => {
                setMsg(null);
                const r = await draftContractTermsAction(bookingId, text);
                if (r.error) setMsg({ ok: false, text: r.error });
                else if (r.text) {
                  setText(r.text);
                  setMsg({ ok: true, text: "AI đã soạn xong. Bạn đọc lại, sửa nếu cần rồi bấm Lưu." });
                }
              })
            }
          >
            {ai ? "AI đang soạn…" : "✨ AI soạn"}
          </button>
          <button
            type="button"
            className="rounded-lg bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
            disabled={saving || text === saved}
            onClick={() =>
              startSave(async () => {
                const r = await saveContractTermsAction(bookingId, text);
                if (r.error) setMsg({ ok: false, text: r.error });
                else {
                  setSaved(text);
                  setMsg({ ok: true, text: "Đã lưu điều khoản riêng." });
                }
              })
            }
          >
            {saving ? "Đang lưu…" : text === saved ? "Đã lưu" : "Lưu"}
          </button>
          {msg && <span className={`text-sm ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.text}</span>}
        </div>
        <p className="mt-2 text-xs text-zinc-500">Khung này không hiện khi in. Khi in chỉ còn nội dung điều khoản.</p>
      </div>
      <div className="hidden text-sm leading-relaxed print:block">
        {lines.map((l, i) => (
          <p key={i}>{l}</p>
        ))}
      </div>
    </section>
  );
}
