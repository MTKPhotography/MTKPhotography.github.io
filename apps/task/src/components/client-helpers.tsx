"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Hiện thông báo ngắn do server action để lại trong cookie mtk_flash. */
export function Flash() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    const read = () => {
      const m = document.cookie.match(/(?:^|; )mtk_flash=([^;]*)/);
      if (m) {
        setMsg(decodeURIComponent(decodeURIComponent(m[1])));
        document.cookie = "mtk_flash=; Max-Age=0; path=/";
      }
    };
    read();
    const id = setInterval(read, 700);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 3500);
    return () => clearTimeout(t);
  }, [msg]);
  if (!msg) return null;
  return <Toast message={msg} onClose={() => setMsg(null)} />;
}

export function Toast({ message, onClose }: { message: string; onClose: () => void }) {
  return (
    <div
      role="status"
      className="fixed left-1/2 z-50 w-[min(92vw,26rem)] -translate-x-1/2 rounded-lg bg-dark px-4 py-3 text-sm text-on-dark shadow-xl"
      style={{ bottom: "calc(env(safe-area-inset-bottom) + 6rem)" }}
      onClick={onClose}
    >
      {message}
    </div>
  );
}

/** Khi mở app: đồng bộ Google Calendar nếu đã lâu chưa đồng bộ. */
export function AutoSync() {
  const router = useRouter();
  useEffect(() => {
    let cancelled = false;
    const run = () =>
      fetch("/api/sync", { method: "POST" })
        .then((r) => r.json())
        .then((d) => {
          if (!cancelled && d?.changed) router.refresh();
        })
        .catch(() => {});
    run();
    const onVisible = () => document.visibilityState === "visible" && run();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [router]);
  return null;
}

/** Đăng ký service worker để cài app lên máy (PWA). */
export function RegisterSW() {
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);
  return null;
}
