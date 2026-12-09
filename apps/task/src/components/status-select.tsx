"use client";

import { useOptimistic, useTransition } from "react";
import { setTaskStatus } from "@/app/actions";
import type { TaskStatus } from "@/db/schema";

const OPTIONS: { value: TaskStatus; label: string; cls: string }[] = [
  { value: "todo", label: "Chờ làm", cls: "bg-bg-alt text-ink" },
  { value: "doing", label: "Đang làm", cls: "bg-[#f3e3c4] text-[#6d4a12]" },
  { value: "done", label: "Xong", cls: "bg-[#dbe7df] text-ok" },
  { value: "cancelled", label: "Đã huỷ", cls: "bg-[#ecd9d5] text-danger" },
];

/** Đổi trạng thái nhanh ngay trên thẻ công việc. */
export function StatusSelect({ id, status }: { id: string; status: TaskStatus }) {
  const [pending, start] = useTransition();
  const [optimistic, setOptimistic] = useOptimistic(status);
  const current = OPTIONS.find((o) => o.value === optimistic) ?? OPTIONS[0];
  return (
    <label className="relative block">
      <span className="sr-only">Trạng thái</span>
      <select
        value={optimistic}
        disabled={pending}
        onChange={(e) => {
          const next = e.target.value as TaskStatus;
          start(async () => {
            setOptimistic(next);
            await setTaskStatus(id, next);
          });
        }}
        className={`chip cursor-pointer appearance-none border-0 py-1 pr-6 pl-2.5 text-[0.78rem] ${current.cls}`}
      >
        {OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-[0.6rem]">▼</span>
    </label>
  );
}
