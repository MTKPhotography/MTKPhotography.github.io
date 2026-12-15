"use client";

import { useState } from "react";

/** Chọn logo: nén trong trình duyệt (cạnh dài ≤ 400px, PNG giữ nền trong) rồi gửi kèm form. */
export function LogoField({ current }: { current?: string }) {
  const [data, setData] = useState("");
  const [removed, setRemoved] = useState(false);
  const [err, setErr] = useState("");
  const shown = data || (removed ? "" : current ?? "");

  async function pick(file: File | undefined) {
    setErr("");
    if (!file) return;
    if (!file.type.startsWith("image/")) return setErr("Chọn file ảnh");
    const img = await createImageBitmap(file).catch(() => null);
    if (!img) return setErr("Không đọc được ảnh này");
    const scale = Math.min(1, 400 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    let url = c.toDataURL("image/png");
    if (url.length > 380_000) url = c.toDataURL("image/webp", 0.85);
    if (url.length > 380_000) return setErr("Ảnh quá nặng, chọn ảnh nhỏ hơn");
    setData(url);
    setRemoved(false);
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-xl border border-line bg-bg-alt">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {shown ? <img src={shown} alt="Logo" className="h-full w-full object-contain" /> : <span className="text-xs text-muted">Chưa có</span>}
      </div>
      <label className="btn btn-ghost btn-sm cursor-pointer">
        Chọn ảnh
        <input type="file" accept="image/*" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
      </label>
      {shown && (
        <button type="button" className="text-sm text-danger underline" onClick={() => { setData(""); setRemoved(true); }}>
          Bỏ logo
        </button>
      )}
      <input type="hidden" name="logo" value={data} />
      <input type="hidden" name="removeLogo" value={removed ? "1" : ""} />
      {err && <p className="w-full text-sm text-danger">{err}</p>}
    </div>
  );
}
