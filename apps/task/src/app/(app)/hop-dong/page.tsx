import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/task-bits";
import { IconPlus } from "@/components/icons";
import { listContracts } from "@/lib/contracts";
import { formatDateTime, formatVnd, formatYmd } from "@/lib/money";

export const metadata: Metadata = { title: "Hợp đồng" };

const FILTERS = [
  { key: "no", label: "Còn nợ" },
  { key: "du", label: "Đã thu đủ" },
  { key: "tat-ca", label: "Tất cả" },
] as const;

export default async function ContractsPage({ searchParams }: { searchParams: Promise<{ loc?: string; q?: string }> }) {
  const { loc = "tat-ca", q = "" } = await searchParams;
  const all = await listContracts();
  const needle = q.trim().toLowerCase();
  const rows = all.filter((c) => {
    const remaining = c.totalAmount - c.paid;
    if (loc === "no" && remaining <= 0) return false;
    if (loc === "du" && remaining > 0) return false;
    if (needle && !`${c.code} ${c.clientName} ${c.phone ?? ""} ${c.packageName}`.toLowerCase().includes(needle)) return false;
    return true;
  });
  const owed = all.reduce((s, c) => s + Math.max(0, c.totalAmount - c.paid), 0);

  return (
    <>
      <PageHeader eyebrow={`${all.length} hợp đồng · khách còn nợ ${formatVnd(owed)}`} title="Hợp đồng">
        <Link href="/hop-dong/moi" className="btn btn-primary">
          <IconPlus size={18} /> Tạo hợp đồng
        </Link>
      </PageHeader>

      <form className="mb-5 flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-full border border-line p-0.5 text-sm font-semibold">
          {FILTERS.map((f) => (
            <Link
              key={f.key}
              href={`/hop-dong?loc=${f.key}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
              className={`rounded-full px-3.5 py-1.5 ${loc === f.key ? "bg-inv text-on-inv" : "text-muted"}`}
            >
              {f.label}
            </Link>
          ))}
        </div>
        <input type="hidden" name="loc" value={loc} />
        <input name="q" defaultValue={q} placeholder="Tìm tên khách, SĐT, mã HĐ..." className="field max-w-xs flex-1" />
      </form>

      {rows.length === 0 ? (
        <EmptyState>
          {all.length ? "Không có hợp đồng nào khớp." : "Chưa có hợp đồng nào."}{" "}
          <Link href="/hop-dong/moi" className="underline">Tạo hợp đồng</Link>
        </EmptyState>
      ) : (
        <div className="card overflow-hidden">
          <div className="hidden grid-cols-[7rem_1.6fr_1.2fr_7rem_7rem_7rem_9rem] gap-3 border-b border-line px-4 py-2.5 text-[0.72rem] font-bold tracking-[0.1em] text-muted uppercase md:grid">
            <span>Mã HĐ</span>
            <span>Khách hàng</span>
            <span>Gói · buổi tới</span>
            <span className="text-right">Tổng</span>
            <span className="text-right">Đã thu</span>
            <span className="text-right">Còn lại</span>
            <span className="text-right">Thu gần nhất</span>
          </div>
          <div className="divide-y divide-line">
            {rows.map((c) => {
              const remaining = c.totalAmount - c.paid;
              return (
                <Link
                  key={c.id}
                  href={`/hop-dong/${c.id}`}
                  className="grid grid-cols-2 gap-x-3 gap-y-1 px-4 py-3.5 transition-colors hover:bg-bg-alt md:grid-cols-[7rem_1.6fr_1.2fr_7rem_7rem_7rem_9rem] md:items-center"
                >
                  <span className="text-xs font-semibold text-muted tabular-nums md:text-sm">{c.code}</span>
                  <span className="order-first col-span-2 font-semibold md:order-none md:col-span-1">{c.clientName}</span>
                  <span className="text-sm text-muted">
                    {c.packageName}
                    {c.nextDate ? ` · ${formatYmd(c.nextDate)}` : c.shootCount ? "" : " · chưa có buổi"}
                  </span>
                  <span className="text-sm tabular-nums md:text-right"><span className="text-muted md:hidden">Tổng </span>{formatVnd(c.totalAmount)}</span>
                  <span className="text-sm text-ok tabular-nums md:text-right"><span className="text-muted md:hidden">Đã thu </span>{formatVnd(c.paid)}</span>
                  <span className={`text-sm font-semibold tabular-nums md:text-right ${remaining > 0 ? "text-danger" : "text-ok"}`}>
                    {remaining > 0 ? formatVnd(remaining) : "Đã đủ"}
                  </span>
                  <span className="col-span-2 text-xs text-muted md:col-span-1 md:text-right">
                    {c.lastPaidAt ? formatDateTime(c.lastPaidAt) : "Chưa thu"}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
