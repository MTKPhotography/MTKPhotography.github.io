"use client";

import { useRef, useState } from "react";
import type { BookingFill } from "@/app/api/ai/booking-fill/route";

/** Hộp "Điền bằng AI": dán đoạn chat / chọn ảnh, AI trả về dữ liệu để điền form. */
export function AiFill({ onFill }: { onFill: (f: BookingFill) => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [result, setResult] = useState<{ summary: string; uncertain: string | null } | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const addFiles = (list: FileList | File[]) => setFiles((cur) => [...cur, ...Array.from(list).filter((f) => f.type.startsWith("image/"))].slice(0, 8));

  const run = async () => {
    setBusy(true);
    setErr(null);
    try {
      const fd = new FormData();
      fd.set("text", text);
      for (const f of files) fd.append("images", f);
      const res = await fetch("/api/ai/booking-fill", { method: "POST", body: fd });
      const json = await res.json().catch(() => ({ error: "Máy chủ trả về lỗi, bạn thử lại nhé." }));
      if (!res.ok || json.error) throw new Error(json.error ?? "Không đọc được, bạn thử lại nhé.");
      onFill(json as BookingFill);
      setResult({ summary: json.summary, uncertain: json.uncertain });
      setOpen(false);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Có lỗi, bạn thử lại nhé.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mb-4">
      {!open ? (
        <button type="button" className="btn btn-ghost" onClick={() => setOpen(true)}>
          ✨ Điền bằng AI
        </button>
      ) : (
        <div
          className="card flex flex-col gap-3 p-4"
          onPaste={(e) => {
            if (e.clipboardData.files.length) addFiles(e.clipboardData.files);
          }}
        >
          <div>
            <p className="font-semibold">✨ Điền bằng AI</p>
            <p className="text-sm text-muted">Dán đoạn chat với khách, hoặc chọn ảnh chụp màn hình. AI đọc rồi điền sẵn form, bạn kiểm tra lại trước khi tạo.</p>
          </div>
          <textarea className="field min-h-32" value={text} onChange={(e) => setText(e.target.value)} placeholder="Dán đoạn chat Zalo / Messenger vào đây…" />
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => input.current?.click()}>
              + Chọn ảnh ({files.length}/8)
            </button>
            <input
              ref={input}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              hidden
              onChange={(e) => {
                if (e.target.files) addFiles(e.target.files);
                e.target.value = "";
              }}
            />
            {files.map((f, i) => (
              <span key={i} className="chip text-xs">
                {f.name.length > 18 ? `${f.name.slice(0, 15)}…` : f.name}
                <button type="button" className="ml-1 text-danger" aria-label="Bỏ ảnh" onClick={() => setFiles(files.filter((_, k) => k !== i))}>
                  ×
                </button>
              </span>
            ))}
          </div>
          {err && <p className="text-sm text-danger">{err}</p>}
          <div className="flex gap-2">
            <button type="button" className="btn btn-primary" disabled={busy || (!text.trim() && !files.length)} onClick={run}>
              {busy ? "AI đang đọc…" : "Đọc và điền"}
            </button>
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setOpen(false)}>
              Đóng
            </button>
          </div>
        </div>
      )}
      {result && (
        <div className="mt-3 rounded-2xl bg-bg-alt p-3 text-sm">
          <p>
            <span className="font-semibold">AI đã điền:</span> {result.summary}
          </p>
          {result.uncertain && <p className="mt-2 rounded-xl bg-warn-bg p-2 text-warn">⚠ AI chưa chắc, cần hỏi lại khách: {result.uncertain}</p>}
          <p className="mt-1 text-xs text-muted">Bạn xem lại từng bước trước khi bấm Tạo lịch chụp.</p>
        </div>
      )}
    </div>
  );
}
