"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useSyncExternalStore, useTransition } from "react";
import {
  IconCalendar,
  IconContract,
  IconTag,
  IconHome,
  IconImage,
  IconList,
  IconMoon,
  IconMore,
  IconPlus,
  IconRefresh,
  IconSettings,
  IconSparkle,
  IconStore,
  IconSun,
  IconUser,
  IconWallet,
  IconX,
} from "./icons";
import { setThemePref } from "@/app/ui-actions";
import { DEFAULT_UI, type UiPrefs } from "@/lib/ui-prefs";

export type Item = { href: string; label: string; icon: (p: { size?: number; strokeWidth?: number }) => React.ReactNode; ai?: boolean };

export const ITEMS: Item[] = [
  { href: "/", label: "Tổng quan", icon: IconHome },
  { href: "/hop-dong", label: "Hợp đồng", icon: IconContract },
  { href: "/doi-tac", label: "Đối tác", icon: IconStore },
  { href: "/nhan-su", label: "Thợ", icon: IconUser },
  { href: "/bao-gia", label: "Báo giá", icon: IconTag },
  { href: "/luong", label: "Lương & Chi phí", icon: IconWallet },
  { href: "/viec", label: "Công việc", icon: IconList },
  { href: "/lich", label: "Lịch", icon: IconCalendar },
  { href: "/album", label: "Album", icon: IconImage },
  { href: "/nhap-nhanh", label: "Nhập nhanh", icon: IconSparkle, ai: true },
  { href: "/cai-dat", label: "Cài đặt", icon: IconSettings },
];

type MenuPrefs = Pick<UiPrefs, "navOrder" | "navHidden" | "bottom">;

/**
 * Các mục menu theo thứ tự đã chọn trong Cài đặt, bỏ mục đang ẩn.
 * Ẩn "Nhập nhanh" khi chưa bật AI (chưa có ANTHROPIC_API_KEY).
 */
const navItems = (ai: boolean, ui: MenuPrefs = DEFAULT_UI) =>
  ui.navOrder
    .map((h) => ITEMS.find((i) => i.href === h))
    .filter((i): i is Item => Boolean(i) && (ai || !i!.ai) && !ui.navHidden.includes(i!.href));

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(href + "/");
}

export function Logo({ dark = false }: { dark?: boolean }) {
  return (
    <span className="flex items-baseline gap-2">
      <span className={`h-display text-xl ${dark ? "text-on-dark" : ""}`}>MTK</span>
      <span className={`h-display text-[0.7rem] tracking-[0.2em] ${dark ? "text-on-dark/70" : "text-muted"}`}>
        CRM
      </span>
    </span>
  );
}

/** Nút tạo mới đổi theo trang: đang ở Hợp đồng thì tạo hợp đồng, còn lại thì thêm công việc. */
function createAction(pathname: string) {
  if (pathname.startsWith("/hop-dong")) return { href: "/hop-dong/moi", label: "Tạo hợp đồng" };
  return { href: "/viec/moi", label: "Thêm công việc" };
}

export function Sidebar({ ai, ui }: { ai: boolean; ui?: MenuPrefs }) {
  const pathname = usePathname();
  const create = createAction(pathname);
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-line bg-dark px-4 py-6 text-on-dark lg:flex">
      <div className="flex items-start justify-between gap-2 pl-3">
        <Link href="/">
          <Logo dark />
          <p className="eyebrow mt-1 text-sm text-on-dark/60">MTK Fotography</p>
        </Link>
        <TopTools onDark />
      </div>
      <Link href={create.href} className="btn mt-8 bg-on-dark text-dark hover:opacity-90">
        <IconPlus size={18} /> {create.label}
      </Link>
      <nav className="mt-6 flex flex-col gap-1">
        {navItems(ai, ui).map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                active ? "bg-white/12 text-white" : "text-on-dark/75 hover:bg-white/6 hover:text-white"
              }`}
            >
              <Icon size={19} />
              {label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}

// ---------------- Nút tải lại và đổi ngày/đêm ----------------

/** Giao diện đang dùng, đọc từ thẻ <html data-theme> (đã đặt sẵn trước khi trang hiện ra). */
function subscribeTheme(cb: () => void) {
  const obs = new MutationObserver(cb);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => obs.disconnect();
}

function useTheme() {
  const theme = useSyncExternalStore(
    subscribeTheme,
    () => (document.documentElement.dataset.theme === "light" ? "light" : "dark"),
    () => "dark" as const,
  );
  const toggle = () => {
    const next = theme === "dark" ? "light" : "dark";
    const d = document.documentElement;
    d.dataset.theme = next;
    d.dataset.themeMode = next;
    try {
      const cur = JSON.parse(localStorage.getItem("mtk-ui") || "{}");
      localStorage.setItem("mtk-ui", JSON.stringify({ ...cur, theme: next }));
    } catch {
      /* chế độ riêng tư: vẫn đổi được, chỉ không nhớ */
    }
    // Lưu lên CRM để mọi máy cùng đổi theo.
    setThemePref(next).catch(() => {});
  };
  return { theme, toggle };
}

export function TopTools({ className = "", onDark = false }: { className?: string; onDark?: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const { theme, toggle } = useTheme();
  const btn = `flex h-10 w-10 items-center justify-center rounded-full border transition-colors ${
    onDark ? "border-white/15 bg-white/5 text-on-dark hover:bg-white/12" : "border-line bg-surface text-ink hover:bg-bg-alt"
  }`;
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <button
        type="button"
        className={btn}
        aria-label="Tải lại dữ liệu mới nhất"
        title="Tải lại"
        onClick={() => start(() => router.refresh())}
      >
        <IconRefresh size={18} className={pending ? "animate-spin" : ""} />
      </button>
      <button
        type="button"
        className={btn}
        aria-label={theme === "dark" ? "Chuyển sang giao diện ban ngày" : "Chuyển sang giao diện ban đêm"}
        title={theme === "dark" ? "Ban ngày" : "Ban đêm"}
        onClick={toggle}
      >
        {theme === "dark" ? <IconSun size={18} /> : <IconMoon size={18} />}
      </button>
    </div>
  );
}

// ---------------- Thanh dưới trên điện thoại ----------------

export function BottomNav({ ai, ui = DEFAULT_UI }: { ai: boolean; ui?: MenuPrefs }) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const items = navItems(ai, ui);
  // 4 ô ở thanh dưới (chọn trong Cài đặt); nếu thiếu (vd. mục AI chưa bật) thì lấy thêm mục kế tiếp.
  const main = items.filter((i) => ui.bottom.includes(i.href));
  for (const i of items) if (main.length < 4 && !main.includes(i)) main.push(i);
  main.sort((a, b) => items.indexOf(a) - items.indexOf(b));
  const more = items.filter((i) => !main.includes(i));
  const moreActive = more.some((i) => isActive(pathname, i.href));
  const create = createAction(pathname);
  // Ẩn nút "+" khi đang ở trang thêm/sửa để không che ô nhập.
  const showFab = !/^\/(viec|hop-dong)\/./.test(pathname) && !/^\/(luong|bao-gia|doi-tac)/.test(pathname);

  return (
    <>
      {showFab && (
        <Link
          href={create.href}
          aria-label={create.label}
          className="fixed right-4 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-inv text-on-inv shadow-lg shadow-black/25 lg:hidden"
          style={{ bottom: "calc(env(safe-area-inset-bottom) + 5rem)" }}
        >
          <IconPlus size={26} />
        </Link>
      )}

      {moreOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" onClick={() => setMoreOpen(false)}>
          <div className="absolute inset-0 bg-black/50" />
          <div
            className="absolute inset-x-0 bottom-0 rounded-t-2xl border-t border-line bg-surface p-4"
            style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 1rem)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[0.78rem] font-bold tracking-[0.14em] text-muted uppercase">Mục khác</span>
              <button type="button" aria-label="Đóng" className="p-2" onClick={() => setMoreOpen(false)}>
                <IconX size={20} />
              </button>
            </div>
            <nav className="flex flex-col">
              {more.map(({ href, label, icon: Icon }) => (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setMoreOpen(false)}
                  className={`flex items-center gap-3 rounded-xl px-3 py-3.5 font-medium ${isActive(pathname, href) ? "bg-bg-alt" : ""}`}
                >
                  <Icon size={21} />
                  {label}
                </Link>
              ))}
            </nav>
          </div>
        </div>
      )}

      <nav
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-surface/95 backdrop-blur lg:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        {main.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              className={`flex flex-col items-center gap-0.5 py-2 text-[0.68rem] font-medium ${active ? "text-ink" : "text-muted"}`}
            >
              <Icon size={22} strokeWidth={active ? 2.2 : 1.7} />
              {label}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          className={`flex flex-col items-center gap-0.5 py-2 text-[0.68rem] font-medium ${moreActive ? "text-ink" : "text-muted"}`}
        >
          <IconMore size={22} strokeWidth={moreActive ? 2.2 : 1.7} />
          Thêm
        </button>
      </nav>
    </>
  );
}
