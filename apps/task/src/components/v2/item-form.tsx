"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveItemAction } from "@/app/stock-actions";
import { MoneyInput } from "@/components/money-input";

const TYPES = [
  ["costume", "Trang phục"],
  ["accessory", "Phụ kiện"],
  ["prop", "Đạo cụ"],
  ["equipment", "Thiết bị"],
  ["other", "Khác"],
] as const;

/** Nén ảnh trong trình duyệt: cạnh dài ≤ 1200px, webp, cố gắng dưới ~200 KB. */
async function compress(file: File): Promise<string> {
  const bmp = await createImageBitmap(file);
  let side = 1200;
  for (let q = 0.82; ; ) {
    const k = Math.min(1, side / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const url = c.toDataURL("image/webp", q);
    const ok = url.startsWith("data:image/webp") ? url : c.toDataURL("image/jpeg", q);
    if (ok.length < 270_000 || side <= 500) return ok;
    if (q > 0.6) q -= 0.1;
    else side -= 200;
  }
}

export type ItemInitial = {
  id: number | null;
  name: string;
  code: string;
  type: (typeof TYPES)[number][0];
  description: string;
  quantity: number;
  rentable: boolean;
  rentPrice: number;
  photoIds: number[];
};

export function ItemForm({ initial, doneHref }: { initial: ItemInitial; doneHref: string }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [keep, setKeep] = useState(initial.photoIds);
  const [added, setAdded] = useState<string[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, start] = useTransition();
  const set = (p: Partial<ItemInitial>) => setV({ ...v, ...p });
  const count = keep.length + added.length;

  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await saveItemAction({ ...v, keepPhotoIds: keep, newPhotos: added });
          if (r.error) setErr(r.error);
          else router.push(doneHref);
        });
      }}
    >
      <label className="sm:col-span-2">
        <span className="label">Tên món đồ *</span>
        <input className="field" value={v.name} onChange={(e) => set({ name: e.target.value })} required maxLength={120} placeholder="Váy cưới đuôi cá trắng" />
      </label>
      <label>
        <span className="label">Mã</span>
        <input className="field" value={v.code} onChange={(e) => set({ code: e.target.value })} maxLength={40} placeholder="VC-01" />
      </label>
      <label>
        <span className="label">Loại</span>
        <select className="field" value={v.type} onChange={(e) => set({ type: e.target.value as ItemInitial["type"] })}>
          {TYPES.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className="label">Số lượng</span>
        <input type="number" min={0} max={10000} className="field" value={v.quantity} onChange={(e) => set({ quantity: Math.max(0, Number(e.target.value) || 0) })} />
      </label>
      <label>
        <span className="label">Giá thuê (mỗi lần)</span>
        <MoneyInput value={v.rentPrice} onChange={(n) => set({ rentPrice: n })} />
      </label>
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" checked={v.rentable} onChange={(e) => set({ rentable: e.target.checked })} /> Cho khách thuê
      </label>
      <label className="sm:col-span-2">
        <span className="label">Mô tả</span>
        <textarea className="field min-h-16" value={v.description} onChange={(e) => set({ description: e.target.value })} maxLength={2000} />
      </label>
      <div className="sm:col-span-2">
        <span className="label">Ảnh ({count}/6)</span>
        <div className="flex flex-wrap gap-2">
          {keep.map((id) => (
            <button key={id} type="button" className="group relative" onClick={() => setKeep(keep.filter((x) => x !== id))} aria-label="Bỏ ảnh">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/kho-do/anh/${id}`} alt="" className="h-20 w-20 rounded-xl object-cover" />
              <span className="absolute top-1 right-1 rounded-full bg-black/70 px-1.5 text-xs text-white">×</span>
            </button>
          ))}
          {added.map((url, i) => (
            <button key={i} type="button" className="relative" onClick={() => setAdded(added.filter((_, k) => k !== i))} aria-label="Bỏ ảnh">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt="" className="h-20 w-20 rounded-xl object-cover" />
              <span className="absolute top-1 right-1 rounded-full bg-black/70 px-1.5 text-xs text-white">×</span>
            </button>
          ))}
          {count < 6 && (
            <label className="flex h-20 w-20 cursor-pointer items-center justify-center rounded-xl border border-dashed border-line text-center text-xs text-muted hover:border-accent">
              {busy ? "Đang nén…" : "+ Thêm ảnh"}
              <input
                type="file"
                accept="image/*"
                multiple
                className="sr-only"
                onChange={async (e) => {
                  const files = [...(e.target.files ?? [])].slice(0, 6 - count);
                  e.target.value = "";
                  setBusy(true);
                  try {
                    const out: string[] = [];
                    for (const f of files) out.push(await compress(f));
                    setAdded((cur) => [...cur, ...out]);
                  } catch {
                    setErr("Không đọc được ảnh này");
                  } finally {
                    setBusy(false);
                  }
                }}
              />
            </label>
          )}
        </div>
      </div>
      {err && <p className="text-sm text-danger sm:col-span-2">{err}</p>}
      <button className="btn btn-primary sm:col-span-2" disabled={pending || busy}>
        {pending ? "Đang lưu…" : v.id ? "Lưu món đồ" : "Thêm món đồ"}
      </button>
    </form>
  );
}
