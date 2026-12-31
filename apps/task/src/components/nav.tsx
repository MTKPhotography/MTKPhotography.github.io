"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { logout } from "@/app/actions";
import { setThemePref } from "@/app/ui-actions";
import { DEFAULT_UI, type UiPrefs } from "@/lib/ui-prefs";
import {
  IconBell,
  IconBox,
  IconCalendar,
  IconHome,
  IconImage,
  IconKanban,
  IconLogout,
  IconMenu,
  IconMoon,
  IconMore,
  IconPlus,
  IconRefresh,
  IconSettings,
  IconSparkle,
  IconSun,
  IconTag,
  IconUsers,
  IconWallet,
  IconX,
} from "./icons";

export type Item = {
  href: string;
  label: string;
  icon: (p: { size?: number; strokeWidth?: number }) => React.ReactNode;
  ai?: boolean;
  /** Chỉ Chủ / Quản trị mới thấy */
  staff?: boolean;
};

export const ITEMS: Item[] = [
  { href: "/", label: "Tổng quan", icon: IconHome },
  { href: "/tai-chinh", label: "Tài chính", icon: IconWallet },
  { href: "/khach-hang", label: "Khách hàng", icon: IconUsers, staff: true },
  { href: "/lich-chup", label: "Lịch chụp", icon: IconCalendar },
  { href: "/kho-do", label: "Kho đồ", icon: IconBox, staff: true },
  { href: "/kanban", label: "Kanban", icon: IconKanban },
  { href: "/album", label: "Album", icon: IconImage, staff: true },
  { href: "/bao-gia", label: "Báo giá", icon: IconTag, staff: true },
  { href: "/nhap-nhanh", label: "Nhập nhanh", icon: IconSparkle, ai: true, staff: true },
  { href: "/cai-dat", label: "Cài đặt", icon: IconSettings },
];

type MenuPrefs = Pick<UiPrefs, "navOrder" | "navHidden" | "bottom">;
export type NavUser = { name: string; email: string; role: "owner" | "admin" | "photographer" };

/**
 * Các mục menu theo thứ tự đã chọn trong Cài đặt, bỏ mục đang ẩn.
 * Ẩn "Nhập nhanh" khi chưa bật AI; Photographer không thấy các mục quản lý.
 */
const navItems = (ai: boolean, ui: MenuPrefs = DEFAULT_UI, role: NavUser["role"] = "owner") =>
  ui.navOrder
    .map((h) => ITEMS.find((i) => i.href === h))
    .filter((i): i is Item => Boolean(i) && (ai || !i!.ai) && !ui.navHidden.includes(i!.href) && (role !== "photographer" || !i!.staff));

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(href + "/");
}

export function Logo() {
  return (
    <Link href="/" className="flex items-baseline gap-2">
      <span className="h-display text-xl">MTK</span>
      <span className="h-display text-[0.7rem] tracking-[0.2em] text-muted max-[359px]:tracking-[0.06em]">Manager</span>
    </Link>
  );
}

// ---------------- Giao diện ngày/đêm ----------------

function subscribeTheme(cb: () => void) {
  const obs = new MutationObserver(cb);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-theme-mode"] });
  return () => obs.disconnect();
}

function useTheme() {
  const theme = useSyncExternalStore(
    subscribeTheme,
    () => (document.documentElement.dataset.theme === "light" ? "light" : "dark"),
    () => "dark" as const,
  );
  const set = (next: "dark" | "light" | "system") => {
    const d = document.documentElement;
    const t = next === "system" ? (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark") : next;
    d.dataset.theme = t;
    d.dataset.themeMode = next;
    try {
      const cur = JSON.parse(localStorage.getItem("mtk-ui") || "{}");
      localStorage.setItem("mtk-ui", JSON.stringify({ ...cur, theme: next }));
    } catch {
      /* chế độ riêng tư: vẫn đổi được, chỉ không nhớ */
    }
    // Lưu lên MTK Manager để mọi máy cùng đổi theo.
    setThemePref(next).catch(() => {});
  };
  const mode = useSyncExternalStore(
    subscribeTheme,
    () => (document.documentElement.dataset.themeMode as "dark" | "light" | "system" | undefined) ?? theme,
    () => "dark" as const,
  );
  return { theme, mode, set };
}

const THEME_OPTIONS = [
  ["light", "Sáng", IconSun],
  ["dark", "Tối", IconMoon],
  ["system", "Theo máy", IconMore],
] as const;

/** 3 nút Sáng / Tối / Theo máy, nút đang dùng được tô sáng. */
function ThemePicker({ big = false }: { big?: boolean }) {
  const { mode, set } = useTheme();
  return (
    <div className={`grid grid-cols-3 ${big ? "gap-2" : "gap-1 p-2"}`} role="radiogroup" aria-label="Giao diện">
      {THEME_OPTIONS.map(([v, label, I]) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={mode === v}
          onClick={() => set(v)}
          className={`flex flex-col items-center gap-1 border text-xs ${big ? "rounded-2xl py-3 text-sm font-medium" : "rounded-xl py-2"} ${mode === v ? "border-accent bg-accent/10 text-ink" : "border-line hover:bg-bg-alt"}`}
        >
          <I size={big ? 20 : 16} />
          {label}
        </button>
      ))}
    </div>
  );
}

const roundBtn = "flex h-10 w-10 items-center justify-center rounded-full border border-line bg-surface text-ink transition-colors hover:bg-bg-alt";

function RefreshButton() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button type="button" className={roundBtn} aria-label="Tải lại dữ liệu mới nhất" title="Tải lại" onClick={() => start(() => router.refresh())}>
      <IconRefresh size={18} className={pending ? "animate-spin" : ""} />
    </button>
  );
}

function Bell({ unread }: { unread: number }) {
  return (
    <Link href="/thong-bao" className={`${roundBtn} relative`} aria-label={`Thông báo${unread ? ` (${unread} chưa đọc)` : ""}`} title="Thông báo">
      <IconBell size={18} />
      {unread > 0 && (
        <span className="absolute -top-1 -right-1 min-w-5 rounded-full bg-danger px-1 text-center text-[0.68rem] leading-5 font-bold text-white">{unread > 99 ? "99+" : unread}</span>
      )}
    </Link>
  );
}

/** Avatar + menu tài khoản: giao diện Sáng/Tối/Theo máy, Cài đặt, Đăng xuất. */
function AccountMenu({ user }: { user: NavUser }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  const initials = user.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
  const ROLE = { owner: "Chủ sở hữu", admin: "Quản trị viên", photographer: "Photographer" } as const;
  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Tài khoản" className="flex h-10 w-10 items-center justify-center rounded-full bg-inv text-sm font-bold text-on-inv">
        {initials || "MTK"}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-64 rounded-2xl border border-line bg-surface p-2 shadow-xl shadow-black/30">
          <div className="px-3 py-2">
            <p className="font-semibold">{user.name}</p>
            <p className="truncate text-xs text-muted">{user.email}</p>
            <p className="mt-1 text-xs text-accent">{ROLE[user.role]}</p>
          </div>
          <div className="my-1 border-t border-line" />
          <p className="px-3 pt-1 text-xs text-muted">Giao diện</p>
          <ThemePicker />
          <Link href="/cai-dat" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-bg-alt">
            <IconSettings size={17} /> Cài đặt
          </Link>
          <form action={logout}>
            <button className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-danger hover:bg-bg-alt">
              <IconLogout size={17} /> Đăng xuất
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

// ---------------- Thanh trên cùng (máy tính) ----------------

export function TopBar({ ai, ui, user, unread }: { ai: boolean; ui?: MenuPrefs; user: NavUser; unread: number }) {
  const pathname = usePathname();
  const items = navItems(ai, ui, user.role);
  const main = items.filter((i) => i.href !== "/cai-dat");
  const settings = items.find((i) => i.href === "/cai-dat");
  const tab = (i: Item) => {
    const active = isActive(pathname, i.href);
    const Icon = i.icon;
    return (
      <Link
        key={i.href}
        href={i.href}
        aria-current={active ? "page" : undefined}
        className={`relative flex shrink-0 items-center gap-2 px-3 py-3 text-sm font-medium transition-colors ${
          active ? "text-ink after:absolute after:inset-x-3 after:-bottom-px after:h-0.5 after:rounded-full after:bg-accent" : "text-muted hover:text-ink"
        }`}
      >
        <Icon size={18} />
        {i.label}
      </Link>
    );
  };
  return (
    <header className="sticky top-0 z-30 hidden border-b border-line bg-bg/90 backdrop-blur lg:block">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-8 pt-3">
        <div className="flex items-center gap-4">
          <Logo />
          <span className="eyebrow text-sm">MTK Fotography</span>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/lich-chup/moi" className="btn btn-primary min-h-10 py-1.5">
            <IconPlus size={18} /> Tạo lịch chụp
          </Link>
          <RefreshButton />
          <Bell unread={unread} />
          <AccountMenu user={user} />
        </div>
      </div>
      <nav className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-5">
        <div className="flex min-w-0 overflow-x-auto">{main.map(tab)}</div>
        {settings && tab(settings)}
      </nav>
    </header>
  );
}

// ---------------- Điện thoại: thanh trên + bảng menu + thanh dưới ----------------

export function MobileNav({ ai, ui = DEFAULT_UI, user, unread }: { ai: boolean; ui?: MenuPrefs; user: NavUser; unread: number }) {
  const pathname = usePathname();
  const [sheet, setSheet] = useState(false);
  const items = navItems(ai, ui, user.role);
  // 4 ô ở thanh dưới (chọn trong Cài đặt); nếu thiếu thì lấy thêm mục kế tiếp.
  const main = items.filter((i) => ui.bottom.includes(i.href));
  for (const i of items) if (main.length < 4 && !main.includes(i)) main.push(i);
  main.sort((a, b) => items.indexOf(a) - items.indexOf(b));
  const moreActive = items.some((i) => !main.includes(i) && isActive(pathname, i.href));
  const showFab = !/\/(moi|sua)(\/|$)/.test(pathname) && !pathname.startsWith("/cai-dat");

  return (
    <>
      <header
        className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-bg/90 px-4 py-3 backdrop-blur lg:hidden"
        style={{ paddingTop: "calc(env(safe-area-inset-top) + 0.75rem)" }}
      >
        <Logo />
        <div className="flex items-center gap-2">
          <RefreshButton />
          <Bell unread={unread} />
          <button type="button" className={roundBtn} aria-label="Mở menu" onClick={() => setSheet(true)}>
            <IconMenu size={19} />
          </button>
        </div>
      </header>

      {showFab && (
        <Link
          href="/lich-chup/moi"
          aria-label="Tạo lịch chụp"
          className="fixed right-4 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-inv text-on-inv shadow-lg shadow-black/25 lg:hidden"
          style={{ bottom: "calc(env(safe-area-inset-bottom) + 5rem)" }}
        >
          <IconPlus size={26} />
        </Link>
      )}

      {sheet && (
        <div className="fixed inset-0 z-50 lg:hidden" onClick={() => setSheet(false)}>
          <div className="absolute inset-0 bg-black/55" />
          <div
            className="absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-3xl border-t border-line bg-surface p-4"
            style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 1rem)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <div>
                <p className="font-semibold">MTK Fotography</p>
                <p className="text-xs text-muted">{user.name}</p>
              </div>
              <button type="button" aria-label="Đóng" className="p-2" onClick={() => setSheet(false)}>
                <IconX size={20} />
              </button>
            </div>
            <nav className="grid grid-cols-2 gap-2">
              {items
                .filter((i) => i.href !== "/cai-dat")
                .map(({ href, label, icon: Icon }) => (
                  <Link
                    key={href}
                    href={href}
                    onClick={() => setSheet(false)}
                    className={`flex items-center gap-3 rounded-2xl border px-3 py-3.5 font-medium ${isActive(pathname, href) ? "border-accent bg-accent/10" : "border-line"}`}
                  >
                    <Icon size={21} />
                    {label}
                  </Link>
                ))}
            </nav>
            <p className="mt-4 mb-2 px-1 text-xs font-medium text-muted">Giao diện</p>
            <ThemePicker big />
            <Link href="/cai-dat" onClick={() => setSheet(false)} className="mt-3 flex items-center gap-3 rounded-2xl border border-line px-3 py-3.5 font-medium">
              <IconSettings size={21} /> Cài đặt
            </Link>
            <form action={logout} className="mt-2">
              <button className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left text-danger">
                <IconLogout size={20} /> Đăng xuất
              </button>
            </form>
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
            <Link key={href} href={href} className={`flex flex-col items-center gap-0.5 py-2 text-[0.68rem] font-medium ${active ? "text-ink" : "text-muted"}`}>
              <Icon size={22} strokeWidth={active ? 2.2 : 1.7} />
              {label}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setSheet(true)}
          className={`flex flex-col items-center gap-0.5 py-2 text-[0.68rem] font-medium ${moreActive ? "text-ink" : "text-muted"}`}
        >
          <IconMore size={22} strokeWidth={moreActive ? 2.2 : 1.7} />
          Thêm
        </button>
      </nav>
    </>
  );
}
