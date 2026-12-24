import Link from "next/link";
import { IconX } from "@/components/icons";

/** Tiêu đề trang + một câu mô tả (mẫu dùng chung). */
export function PageTitle({ title, desc, children }: { title: string; desc?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-[1.6rem] font-bold tracking-tight sm:text-[2rem]">{title}</h1>
        {desc && <p className="mt-1 max-w-2xl text-sm text-muted">{desc}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

/** Tab ngang, mỗi tab có đường dẫn riêng (?section=...). */
export function Tabs({ tabs, active }: { tabs: { key: string; label: string; href: string; count?: number }[]; active: string }) {
  return (
    <nav className="mb-6 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-line pb-px">
      {tabs.map((t) => {
        const on = t.key === active;
        return (
          <Link
            key={t.key}
            href={t.href}
            scroll={false}
            aria-current={on ? "page" : undefined}
            className={`relative shrink-0 px-3 py-2.5 text-sm font-medium whitespace-nowrap ${
              on ? "text-ink after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:rounded-full after:bg-accent" : "text-muted hover:text-ink"
            }`}
          >
            {t.label}
            {t.count !== undefined && <span className="ml-1.5 rounded-full bg-bg-alt px-1.5 text-xs">{t.count}</span>}
          </Link>
        );
      })}
    </nav>
  );
}

/** Menu con dọc bên trái (Lịch chụp). Trên điện thoại thành hàng tab cuộn ngang. */
export function SideMenu({ items, active }: { items: { key: string; label: string; href: string; count?: number }[]; active: string }) {
  return (
    <nav className="-mx-4 mb-5 flex gap-1 overflow-x-auto px-4 lg:sticky lg:top-32 lg:mx-0 lg:mb-0 lg:w-52 lg:shrink-0 lg:flex-col lg:self-start lg:overflow-visible lg:px-0">
      {items.map((i) => {
        const on = i.key === active;
        return (
          <Link
            key={i.key}
            href={i.href}
            className={`flex shrink-0 items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-medium whitespace-nowrap ${on ? "bg-bg-alt text-ink" : "text-muted hover:bg-bg-alt hover:text-ink"}`}
          >
            {i.label}
            {i.count ? <span className="rounded-full bg-accent px-1.5 text-xs text-on-inv">{i.count}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}

export function Stat({ label, value, hint, tone }: { label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: "ok" | "warn" | "danger" | "accent" }) {
  const color = tone === "ok" ? "text-ok" : tone === "warn" ? "text-warn" : tone === "danger" ? "text-danger" : tone === "accent" ? "text-accent" : "";
  return (
    <div className="card p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className={`mt-1 text-xl font-bold tabular-nums sm:text-2xl ${color}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

/** Trạng thái rỗng: lời giải thích + nút hành động. */
export function Empty({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="card flex flex-col items-center gap-2 px-6 py-10 text-center">
      <p className="font-semibold">{title}</p>
      {children && <p className="max-w-md text-sm text-muted">{children}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/**
 * Hộp thoại bên phải (chi tiết khách, chi tiết lịch chụp...). Hiển thị khi trang có tham số, đóng bằng link.
 * Trên điện thoại chiếm cả màn hình.
 */
export function Drawer({ closeHref, title, subtitle, children, wide }: { closeHref: string; title: React.ReactNode; subtitle?: React.ReactNode; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-50">
      <Link href={closeHref} scroll={false} aria-label="Đóng" className="absolute inset-0 bg-black/55" />
      <aside className={`absolute inset-y-0 right-0 flex w-full flex-col border-l border-line bg-bg shadow-2xl ${wide ? "sm:max-w-3xl" : "sm:max-w-xl"}`}>
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4" style={{ paddingTop: "calc(env(safe-area-inset-top) + 1rem)" }}>
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold">{title}</h2>
            {subtitle && <div className="mt-0.5 text-sm text-muted">{subtitle}</div>}
          </div>
          <Link href={closeHref} scroll={false} aria-label="Đóng" className="rounded-full p-2 hover:bg-bg-alt">
            <IconX size={20} />
          </Link>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-5" style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 1.5rem)" }}>
          {children}
        </div>
      </aside>
    </div>
  );
}

export function Avatar({ name, color, size = 28 }: { name: string; color?: string | null; size?: number }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
  return (
    <span
      title={name}
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-bg-alt font-bold text-ink ring-2 ring-surface"
      style={{ width: size, height: size, fontSize: size * 0.38, background: color ?? undefined, color: color ? "#09090b" : undefined }}
    >
      {initials}
    </span>
  );
}

export function PayChip({ total, paid }: { total: number; paid: number }) {
  const vnd = new Intl.NumberFormat("vi-VN");
  if (total <= 0) return null;
  if (paid >= total) return <span className="chip bg-ok-bg text-ok">Đã thanh toán</span>;
  if (paid > 0) return <span className="chip bg-warn-bg text-warn">Đã cọc · còn {vnd.format(total - paid)} ₫</span>;
  return <span className="chip bg-danger-bg text-danger">Chưa thanh toán · {vnd.format(total)} ₫</span>;
}
