"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveMilestonesAction } from "@/app/v2-actions";
import { IconTrash } from "@/components/icons";

type M = { id: number | null; name: string; color: string; isDelivered: boolean };
const PALETTE = ["#71717a", "#d6b27a", "#8b5cf6", "#d97706", "#10b981", "#ec4899", "#3b82f6", "#ef4444"];

export function MilestoneEditor({ initial }: { initial: M[] }) {
  const router = useRouter();
  const [list, setList] = useState(initial);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const up = (i: number, by: number) =>
    setList((l) => {
      const n = [...l];
      const j = i + by;
      if (j < 0 || j >= n.length) return l;
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });
  const patch = (i: number, p: Partial<M>) => setList((l) => l.map((m, k) => (k === i ? { ...m, ...p } : p.isDelivered ? { ...m, isDelivered: false } : m)));
  return (
    <div className="flex flex-col gap-3">
      <ol className="card divide-y divide-line">
        {list.map((m, i) => (
          <li key={m.id ?? `new-${i}`} className="flex flex-wrap items-center gap-2 p-3">
            <span className="w-5 text-center text-sm text-muted">{i + 1}</span>
            <input type="color" value={m.color} onChange={(e) => patch(i, { color: e.target.value })} aria-label="Màu" className="h-9 w-9 cursor-pointer rounded-lg border border-line bg-transparent" />
            <input value={m.name} onChange={(e) => patch(i, { name: e.target.value })} aria-label="Tên milestone" className="field min-h-10 min-w-0 flex-1 py-1.5" maxLength={40} />
            <label className="flex items-center gap-1.5 text-xs text-muted" title="Thả thẻ vào cột này = khách đã trả đủ">
              <input type="radio" name="delivered" checked={m.isDelivered} onChange={() => patch(i, { isDelivered: true })} className="accent-[var(--color-accent)]" />
              Đã giao
            </label>
            <div className="flex">
              <button type="button" onClick={() => up(i, -1)} disabled={i === 0} className="h-9 w-9 rounded-lg hover:bg-bg-alt disabled:opacity-30" aria-label="Lên">↑</button>
              <button type="button" onClick={() => up(i, 1)} disabled={i === list.length - 1} className="h-9 w-9 rounded-lg hover:bg-bg-alt disabled:opacity-30" aria-label="Xuống">↓</button>
              <button type="button" onClick={() => setList((l) => l.filter((_, k) => k !== i))} disabled={list.length <= 2 || m.isDelivered} className="flex h-9 w-9 items-center justify-center rounded-lg text-danger hover:bg-bg-alt disabled:opacity-30" aria-label="Xoá">
                <IconTrash size={16} />
              </button>
            </div>
          </li>
        ))}
      </ol>
      <p className="text-xs text-muted">Xoá một milestone thì các lịch chụp trong cột đó chuyển về cột đầu tiên.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-ghost" disabled={list.length >= 10} onClick={() => setList((l) => [...l, { id: null, name: "Milestone mới", color: PALETTE[l.length % PALETTE.length], isDelivered: false }])}>
          + Thêm milestone
        </button>
        <button
          type="button"
          className="btn btn-primary"
          disabled={pending}
          onClick={() =>
            start(async () => {
              setErr(null);
              const r = await saveMilestonesAction(list);
              if (r?.error) setErr(r.error);
              else router.push("/kanban");
            })
          }
        >
          {pending ? "Đang lưu…" : "Lưu"}
        </button>
      </div>
      {err && <p className="text-sm text-danger">{err}</p>}
    </div>
  );
}
