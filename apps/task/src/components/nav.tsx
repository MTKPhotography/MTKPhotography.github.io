"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconCalendar, IconHome, IconImage, IconList, IconPlus, IconSettings, IconSparkle } from "./icons";

const ITEMS = [
  { href: "/", label: "Tổng quan", icon: IconHome },
  { href: "/viec", label: "Công việc", icon: IconList },
  { href: "/lich", label: "Lịch", icon: IconCalendar },
  { href: "/album", label: "Album", icon: IconImage },
  { href: "/nhap-nhanh", label: "Nhập nhanh", icon: IconSparkle },
  { href: "/cai-dat", label: "Cài đặt", icon: IconSettings },
];

/** Ẩn "Nhập nhanh" khi chưa bật AI (chưa có ANTHROPIC_API_KEY). */
const navItems = (ai: boolean) => ITEMS.filter((i) => ai || i.href !== "/nhap-nhanh");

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

export function Sidebar({ ai }: { ai: boolean }) {
  const pathname = usePathname();
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-dark px-4 py-6 text-on-dark lg:flex">
      <Link href="/" className="px-3">
        <Logo dark />
        <p className="eyebrow mt-1 text-sm text-on-dark/60">MTK Fotography</p>
      </Link>
      <Link href="/viec/moi" className="btn mt-8 bg-on-dark text-dark hover:bg-white">
        <IconPlus size={18} /> Thêm công việc
      </Link>
      <nav className="mt-6 flex flex-col gap-1">
        {navItems(ai).map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors ${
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

export function BottomNav({ ai }: { ai: boolean }) {
  const pathname = usePathname();
  // Ẩn nút "+" khi đang ở trang thêm/sửa việc để không che ô nhập.
  const showFab = !pathname.startsWith("/viec/");
  return (
    <>
      {showFab && (
      <Link
        href="/viec/moi"
        aria-label="Thêm công việc"
        className="fixed right-4 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-dark text-on-dark shadow-lg shadow-black/25 lg:hidden"
        style={{ bottom: "calc(env(safe-area-inset-bottom) + 5rem)" }}
      >
        <IconPlus size={26} />
      </Link>
      )}
      <nav
        className={`fixed inset-x-0 bottom-0 z-30 grid ${ai ? "grid-cols-6" : "grid-cols-5"} border-t border-line bg-surface/95 backdrop-blur lg:hidden`}
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        {navItems(ai).map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              className={`flex flex-col items-center gap-0.5 py-2 text-[0.68rem] font-medium ${
                active ? "text-ink" : "text-muted"
              }`}
            >
              <Icon size={22} strokeWidth={active ? 2.2 : 1.7} />
              {label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
