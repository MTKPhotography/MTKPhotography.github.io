"use client";

import { useState, useTransition } from "react";
import { syncNow } from "@/app/actions";
import { IconRefresh } from "./icons";
import { Toast } from "./client-helpers";

export function SyncButton() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        className="btn btn-primary btn-sm"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await syncNow();
            setMsg(r.message);
            setTimeout(() => setMsg(null), 4000);
          })
        }
      >
        <IconRefresh size={16} className={pending ? "animate-spin" : ""} />
        {pending ? "Đang đồng bộ..." : "Đồng bộ ngay"}
      </button>
      {msg && <Toast message={msg} onClose={() => setMsg(null)} />}
    </>
  );
}
