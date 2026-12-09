"use client";

import { useState } from "react";

/** Nút sao chép một đoạn chữ (link album, tin nhắn Zalo, danh sách Lightroom...). */
export function CopyButton({ text, label, className = "btn btn-ghost btn-sm" }: { text: string; label: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
        } catch {
          const t = document.createElement("textarea");
          t.value = text;
          document.body.appendChild(t);
          t.select();
          document.execCommand("copy");
          t.remove();
        }
        setDone(true);
        setTimeout(() => setDone(false), 1800);
      }}
    >
      {done ? "Đã copy ✓" : label}
    </button>
  );
}
