"use client";

import { useState, useTransition } from "react";
import { deletePriceListAction, savePriceListAction } from "@/app/price-actions";
import { ConfirmButton } from "@/components/confirm-button";
import { IconPlus, IconTrash } from "@/components/icons";
import type { PricePackage } from "@/db/schema";

type PackageDraft = { name: string; price: string; items: string; note: string; featured: boolean };

export type PriceListInitial = {
  id: number;
  name: string;
  slug: string;
  intro: string;
  notes: string;
  published: boolean;
  packages: PricePackage[];
};

const emptyPackage = (): PackageDraft => ({ name: "", price: "", items: "", note: "", featured: false });

export function PriceListForm({ initial, origin }: { initial: PriceListInitial; origin: string }) {
  const [name, setName] = useState(initial.name);
  const [slug, setSlug] = useState(initial.slug);
  const [intro, setIntro] = useState(initial.intro);
  const [notes, setNotes] = useState(initial.notes);
  const [published, setPublished] = useState(initial.published);
  const [packages, setPackages] = useState<PackageDraft[]>(
    initial.packages.map((p) => ({
      name: p.name,
      price: p.price,
      items: p.items.join("\n"),
      note: p.note ?? "",
      featured: !!p.featured,
    })),
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();

  const setPkg = (i: number, patch: Partial<PackageDraft>) =>
    setPackages((all) => all.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  const move = (i: number, d: -1 | 1) =>
    setPackages((all) => {
      const j = i + d;
      if (j < 0 || j >= all.length) return all;
      const next = [...all];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  const save = () => {
    setError(null);
    start(async () => {
      const res = await savePriceListAction({
        id: initial.id,
        name,
        slug,
        intro,
        notes,
        published,
        packages: packages.map((p) => ({ ...p, items: p.items.split("\n") })),
      });
      if (res?.error) setError(res.error);
    });
  };

  const slugChanged = slug.trim() !== initial.slug;

  return (
    <div className="space-y-6">
      <section className="card space-y-4 p-4 sm:p-5">
        <label className="block">
          <span className="label">Tên bảng giá *</span>
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="VD: Đính hôn" />
        </label>
        <label className="block">
          <span className="label">Đuôi link gửi khách</span>
          <div className="flex items-center gap-1 text-sm">
            <span className="shrink-0 text-muted">{origin.replace(/^https?:\/\//, "")}/bang-gia/</span>
            <input className="field" value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="dinh-hon" />
          </div>
          {slugChanged && (
            <span className="mt-1 block text-xs text-warn">
              Đổi đuôi link thì các link cũ đã gửi khách sẽ không mở được nữa.
            </span>
          )}
        </label>
        <label className="block">
          <span className="label">Lời giới thiệu (không bắt buộc)</span>
          <textarea
            className="field min-h-24"
            value={intro}
            onChange={(e) => setIntro(e.target.value)}
            placeholder="VD: Cảm ơn bạn đã quan tâm đến MTK Fotography. Dưới đây là các gói chụp lễ đính hôn..."
          />
        </label>
      </section>

      <section className="space-y-3">
        <p className="text-[0.78rem] font-bold tracking-[0.14em] text-muted uppercase">Các gói ({packages.length})</p>
        {packages.length === 0 && (
          <div className="card border-dashed p-5 text-center text-sm text-muted">
            Chưa có gói nào. Khách mở link sẽ thấy “Bảng giá đang được cập nhật”.
          </div>
        )}
        {packages.map((p, i) => (
          <div key={i} className={`card space-y-3 p-4 sm:p-5 ${p.featured ? "border-accent" : ""}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold">Gói {i + 1}</span>
              <div className="flex items-center gap-1">
                <button type="button" className="btn btn-ghost btn-sm px-2.5" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Đưa gói lên trên">
                  ↑
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm px-2.5"
                  onClick={() => move(i, 1)}
                  disabled={i === packages.length - 1}
                  aria-label="Đưa gói xuống dưới"
                >
                  ↓
                </button>
                <button
                  type="button"
                  className="btn btn-sm px-2 text-danger"
                  aria-label="Xoá gói"
                  onClick={() => {
                    if (!p.name && !p.items) return setPackages((all) => all.filter((_, j) => j !== i));
                    if (confirm(`Xoá gói ${p.name || i + 1}?`)) setPackages((all) => all.filter((_, j) => j !== i));
                  }}
                >
                  <IconTrash size={16} />
                </button>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="label">Tên gói *</span>
                <input className="field" value={p.name} onChange={(e) => setPkg(i, { name: e.target.value })} placeholder="VD: Gói Cơ bản" />
              </label>
              <label className="block">
                <span className="label">Giá</span>
                <input className="field" value={p.price} onChange={(e) => setPkg(i, { price: e.target.value })} placeholder="VD: 8.000.000 ₫ hoặc Liên hệ" />
              </label>
            </div>
            <label className="block">
              <span className="label">Bao gồm (mỗi dòng một ý)</span>
              <textarea
                className="field min-h-32"
                value={p.items}
                onChange={(e) => setPkg(i, { items: e.target.value })}
                placeholder={"1 photographer chụp 4 tiếng\n300 ảnh chỉnh màu\n30 ảnh retouch kỹ"}
              />
            </label>
            <label className="block">
              <span className="label">Ghi chú nhỏ (không bắt buộc)</span>
              <input className="field" value={p.note} onChange={(e) => setPkg(i, { note: e.target.value })} placeholder="VD: Áp dụng trong nội thành" />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-accent" checked={p.featured} onChange={(e) => setPkg(i, { featured: e.target.checked })} />
              Đánh dấu gói nổi bật (viền vàng, nhãn “Được chọn nhiều”)
            </label>
          </div>
        ))}
        <button type="button" className="btn btn-ghost w-full" onClick={() => setPackages((all) => [...all, emptyPackage()])}>
          <IconPlus size={18} /> Thêm gói
        </button>
      </section>

      <section className="card space-y-4 p-4 sm:p-5">
        <label className="block">
          <span className="label">Ghi chú / điều khoản chung (không bắt buộc)</span>
          <textarea
            className="field min-h-28"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={"VD: Đặt cọc 30% khi ký hợp đồng.\nPhụ phí di chuyển ngoài tỉnh tính riêng."}
          />
        </label>
        <label className="flex items-center gap-2 font-semibold">
          <input type="checkbox" className="size-4 accent-accent" checked={published} onChange={(e) => setPublished(e.target.checked)} />
          Sẵn sàng gửi khách
        </label>
        <p className="-mt-2 text-xs text-muted">Chỉ là nhãn nhắc bạn trong MTK Manager. Link vẫn mở được dù chưa đánh dấu.</p>
      </section>

      {error && <p className="rounded-xl bg-danger-bg px-3 py-2 text-sm text-danger">{error}</p>}

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-primary" onClick={save} disabled={saving}>
          {saving ? "Đang lưu…" : "Lưu bảng giá"}
        </button>
        <a href={`/bang-gia/${initial.slug}`} target="_blank" rel="noopener" className="btn btn-ghost">
          Xem thử (bản đã lưu)
        </a>
        <form action={deletePriceListAction} className="ml-auto">
          <input type="hidden" name="id" value={initial.id} />
          <ConfirmButton message={`Xoá bảng giá ${initial.name}? Link đã gửi khách sẽ không mở được nữa.`} className="btn btn-danger btn-sm">
            Xoá bảng giá
          </ConfirmButton>
        </form>
      </div>
    </div>
  );
}
