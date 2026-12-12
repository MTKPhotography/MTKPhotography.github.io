"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { saveUiPrefs } from "@/app/ui-actions";
import { ITEMS } from "@/components/nav";
import { DEFAULT_UI, NAV_LOCKED, normalizeUi, type FontSize, type RadiusMode, type ThemeMode, type UiPrefs } from "@/lib/ui-prefs";

const THEMES: { v: ThemeMode; label: string; hint: string }[] = [
  { v: "dark", label: "Ban đêm", hint: "Nền đen, chữ vàng" },
  { v: "light", label: "Ban ngày", hint: "Nền sáng" },
  { v: "system", label: "Theo máy", hint: "Tự đổi theo điện thoại / máy tính" },
];
const FONTS: { v: FontSize; label: string }[] = [
  { v: "sm", label: "Nhỏ" },
  { v: "md", label: "Vừa" },
  { v: "lg", label: "Lớn" },
];
const RADII: { v: RadiusMode; label: string }[] = [
  { v: "round", label: "Bo tròn" },
  { v: "square", label: "Vuông" },
];

/** Áp ngay lên trang để xem trước (chưa lưu). */
function preview(p: UiPrefs) {
  const d = document.documentElement;
  const light = p.theme === "system" ? matchMedia("(prefers-color-scheme: light)").matches : p.theme === "light";
  d.dataset.theme = light ? "light" : "dark";
  d.dataset.themeMode = p.theme;
  d.dataset.font = p.fontSize;
  d.dataset.radius = p.radius;
}

function Arrow({ up }: { up?: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {up ? <path d="M12 19V5M5 12l7-7 7 7" /> : <path d="M12 5v14M5 12l7 7 7-7" />}
    </svg>
  );
}

function Choice<T extends string>({ name, value, options, onChange }: { name: string; value: T; options: { v: T; label: string; hint?: string }[]; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={name} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.v}
          type="button"
          role="radio"
          aria-checked={value === o.v}
          title={o.hint}
          onClick={() => onChange(o.v)}
          className={`btn min-h-10 px-4 py-1.5 ${value === o.v ? "bg-inv text-on-inv" : "border-line bg-field text-ink hover:border-line-hover"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function UiSettings({ initial, ai }: { initial: UiPrefs; ai: boolean }) {
  const router = useRouter();
  const [saved, setSaved] = useState(initial);
  const [p, setP] = useState(initial);
  const [pending, start] = useTransition();
  const dirty = JSON.stringify(p) !== JSON.stringify(saved);

  useEffect(() => preview(p), [p]);
  // Rời trang mà chưa lưu: trả lại giao diện đã lưu.
  const savedRef = useRef(saved);
  useEffect(() => {
    savedRef.current = saved;
  }, [saved]);
  useEffect(() => () => preview(savedRef.current), []);

  const update = (patch: Partial<UiPrefs>) => setP((cur) => normalizeUi({ ...cur, ...patch }));

  const move = (i: number, by: -1 | 1) => {
    const order = [...p.navOrder];
    const j = i + by;
    if (j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j], order[i]];
    update({ navOrder: order });
  };

  const toggleHidden = (href: string) => {
    const hidden = p.navHidden.includes(href) ? p.navHidden.filter((h) => h !== href) : [...p.navHidden, href];
    update({ navHidden: hidden, bottom: p.bottom.filter((h) => !hidden.includes(h)) });
  };

  const toggleBottom = (href: string) => {
    if (p.bottom.includes(href)) {
      // Luôn giữ đủ 4 ô: bỏ một ô thì chọn ô khác thay vào.
      return;
    }
    // Thay ô cuối cùng bằng ô mới chọn.
    update({ bottom: [...p.bottom.slice(0, 3), href] });
  };

  const items = p.navOrder.map((h) => ITEMS.find((i) => i.href === h)!).filter(Boolean);

  return (
    <div className="flex flex-col gap-4">
      {/* ----- Kiểu giao diện ----- */}
      <div className="card flex flex-col gap-5 p-4 sm:p-5">
        <div>
          <p className="label">Chế độ nền</p>
          <Choice name="Chế độ nền" value={p.theme} options={THEMES} onChange={(v) => update({ theme: v })} />
          <p className="mt-1.5 text-sm text-muted">{THEMES.find((t) => t.v === p.theme)?.hint}</p>
        </div>
        <div>
          <p className="label">Cỡ chữ</p>
          <Choice name="Cỡ chữ" value={p.fontSize} options={FONTS} onChange={(v) => update({ fontSize: v })} />
        </div>
        <div>
          <p className="label">Độ bo góc</p>
          <Choice name="Độ bo góc" value={p.radius} options={RADII} onChange={(v) => update({ radius: v })} />
        </div>
      </div>

      {/* ----- Thứ tự menu ----- */}
      <div className="card p-4 sm:p-5">
        <p className="label">Thứ tự các mục trên menu</p>
        <p className="mb-3 text-sm text-muted">
          Bấm <b>↑ ↓</b> để đổi chỗ. Bỏ dấu ở cột <b>Hiện</b> để ẩn mục ít dùng. Trên điện thoại, chọn <b>4 ô ở thanh dưới</b> (các mục
          còn lại nằm trong ô &ldquo;Thêm&rdquo;).
        </p>
        <ol className="flex flex-col divide-y divide-line rounded-xl border border-line">
          {items.map((it, i) => {
            const hidden = p.navHidden.includes(it.href);
            const locked = NAV_LOCKED.includes(it.href);
            const onBottom = p.bottom.includes(it.href);
            const Icon = it.icon;
            return (
              <li key={it.href} className={`flex items-center gap-2 px-2 py-2 sm:px-3 ${hidden ? "opacity-50" : ""}`}>
                <span className="w-5 text-center text-sm text-muted tabular-nums">{i + 1}</span>
                <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-2">
                  <span className="flex min-w-0 flex-1 items-center gap-2 font-medium">
                    <Icon size={18} />
                    <span className="truncate">{it.label}</span>
                    {it.ai && !ai && <span className="chip shrink-0 text-[0.7rem]">chưa bật AI</span>}
                  </span>
                  <span className="flex items-center gap-3">
                    <label className="flex items-center gap-1 text-xs whitespace-nowrap text-muted" title={locked ? "Mục này luôn hiện" : "Hiện trên menu"}>
                      <input type="checkbox" checked={!hidden} disabled={locked} onChange={() => toggleHidden(it.href)} className="h-4 w-4 accent-[var(--color-accent)]" />
                      Hiện
                    </label>
                    <button
                      type="button"
                      disabled={hidden}
                      onClick={() => toggleBottom(it.href)}
                      aria-pressed={onBottom}
                      title={onBottom ? "Đang ở thanh dưới điện thoại" : "Đưa lên thanh dưới điện thoại"}
                      className={`rounded-xl border px-2 py-1 text-xs font-medium whitespace-nowrap ${onBottom ? "border-accent bg-accent/15 text-accent" : "border-line text-muted hover:border-line-hover"} disabled:opacity-40`}
                    >
                      {onBottom ? "Thanh dưới ✓" : "Thanh dưới"}
                    </button>
                  </span>
                </div>
                <div className="flex">
                  <button type="button" aria-label={`Đưa ${it.label} lên`} disabled={i === 0} onClick={() => move(i, -1)} className="flex h-9 w-9 items-center justify-center rounded-xl hover:bg-bg-alt disabled:opacity-30">
                    <Arrow up />
                  </button>
                  <button type="button" aria-label={`Đưa ${it.label} xuống`} disabled={i === items.length - 1} onClick={() => move(i, 1)} className="flex h-9 w-9 items-center justify-center rounded-xl hover:bg-bg-alt disabled:opacity-30">
                    <Arrow />
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
        <p className="mt-2 text-xs text-muted">Thanh dưới đang có: {p.bottom.map((h) => ITEMS.find((i) => i.href === h)?.label).join(" · ")}. Bấm &ldquo;Thanh dưới&rdquo; ở mục khác để thay ô cuối.</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="btn btn-primary"
          disabled={!dirty || pending}
          onClick={() =>
            start(async () => {
              await saveUiPrefs(p);
              setSaved(p);
              router.refresh();
            })
          }
        >
          {pending ? "Đang lưu…" : "Lưu giao diện & menu"}
        </button>
        {dirty && (
          <button type="button" className="btn btn-ghost" onClick={() => setP(saved)}>
            Huỷ thay đổi
          </button>
        )}
        <button type="button" className="btn btn-ghost ml-auto text-sm" onClick={() => setP(normalizeUi(DEFAULT_UI))}>
          Về mặc định
        </button>
      </div>
      {dirty && <p className="text-sm text-warn">Đang xem trước. Bấm &ldquo;Lưu&rdquo; để áp dụng cho mọi máy.</p>}
    </div>
  );
}
