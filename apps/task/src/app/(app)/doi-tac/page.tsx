import type { Metadata } from "next";
import Link from "next/link";
import { MoneyText } from "@/components/money-text";
import { PageHeader } from "@/components/page-header";
import { PartnerForm } from "@/components/partner-form";
import { EmptyState } from "@/components/task-bits";
import { getDb } from "@/db";
import { paymentLogs } from "@/db/schema";
import { toYmd, todayYmd } from "@/lib/dates";
import { formatDateTime, formatVnd, formatYmd } from "@/lib/money";
import { listPartners } from "@/lib/partners";
import { eq } from "drizzle-orm";

export const metadata: Metadata = { title: "Đối tác" };

const FILTERS = [
  { key: "no", label: "Còn nợ" },
  { key: "du", label: "Đã đủ" },
  { key: "tat-ca", label: "Tất cả" },
] as const;

export default async function PartnersPage({ searchParams }: { searchParams: Promise<{ loc?: string }> }) {
  const { loc = "tat-ca" } = await searchParams;
  const all = await listPartners();
  const db = await getDb();
  const month = todayYmd().slice(0, 7);
  const partnerPayments = await db.select({ amount: paymentLogs.amount, paidAt: paymentLogs.paidAt }).from(paymentLogs).where(eq(paymentLogs.targetType, "partner_contract"));
  const paidThisMonth = partnerPayments.filter((p) => toYmd(p.paidAt).startsWith(month)).reduce((s, p) => s + p.amount, 0);
  const owed = all.reduce((s, p) => s + Math.max(0, p.total - p.paid), 0);
  const rows = all.filter((p) => {
    const remaining = p.total - p.paid;
    if (loc === "no") return remaining > 0;
    if (loc === "du") return remaining <= 0;
    return true;
  });

  return (
    <div className="max-w-4xl">
      <PageHeader eyebrow="Tiệm gửi việc cho MTK" title="Đối tác" />

      <div className="mb-8 grid grid-cols-3 gap-3">
        <div className="card p-3 sm:p-4">
          <span className={`block text-sm font-bold tabular-nums sm:text-xl ${owed ? "text-danger" : ""}`}>
            <MoneyText value={owed} />
          </span>
          <span className="text-xs text-muted sm:text-sm">Đối tác còn nợ</span>
        </div>
        <div className="card p-3 sm:p-4">
          <span className="block text-sm font-bold text-ok tabular-nums sm:text-xl">
            <MoneyText value={paidThisMonth} />
          </span>
          <span className="text-xs text-muted sm:text-sm">Đã thu tháng này</span>
        </div>
        <div className="card p-3 sm:p-4">
          <span className="block text-sm font-bold tabular-nums sm:text-xl">{all.length}</span>
          <span className="text-xs text-muted sm:text-sm">Đối tác</span>
        </div>
      </div>

      <div className="mb-4 inline-flex rounded-full border border-line p-0.5 text-sm font-semibold">
        {FILTERS.map((f) => (
          <Link key={f.key} href={`/doi-tac?loc=${f.key}`} className={`rounded-full px-3.5 py-1.5 ${loc === f.key ? "bg-inv text-on-inv" : "text-muted"}`}>
            {f.label}
          </Link>
        ))}
      </div>

      {rows.length === 0 ? (
        <EmptyState>{all.length ? "Không có đối tác nào khớp bộ lọc." : "Chưa có đối tác nào. Thêm đối tác ở form bên dưới."}</EmptyState>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {rows.map((p) => {
            const remaining = p.total - p.paid;
            return (
              <Link key={p.id} href={`/doi-tac/${p.id}`} className="card flex flex-col gap-3 p-4 transition-colors hover:bg-bg-alt">
                <div>
                  <p className="text-lg font-bold">{p.shopName}</p>
                  <p className="text-sm text-muted">
                    {[p.contactName, p.collabType].filter(Boolean).join(" · ") || "—"}
                  </p>
                </div>
                <div className="grid grid-cols-3 gap-2 text-sm">
                  <span>
                    <span className="block text-xs text-muted">Tổng</span>
                    <span className="tabular-nums">{formatVnd(p.total)}</span>
                  </span>
                  <span>
                    <span className="block text-xs text-muted">Đã thu</span>
                    <span className="text-ok tabular-nums">{formatVnd(p.paid)}</span>
                  </span>
                  <span>
                    <span className="block text-xs text-muted">Còn nợ</span>
                    <span className={`font-semibold tabular-nums ${remaining > 0 ? "text-danger" : "text-ok"}`}>
                      {remaining > 0 ? formatVnd(remaining) : "Đã đủ"}
                    </span>
                  </span>
                </div>
                <p className="text-xs text-muted">
                  {p.itemCount} dòng công việc
                  {p.lastWorkDate ? ` · làm gần nhất ${formatYmd(p.lastWorkDate)}` : ""}
                  {" · "}
                  {p.lastPaidAt ? `thu gần nhất ${formatDateTime(p.lastPaidAt)}` : "chưa thu"}
                </p>
              </Link>
            );
          })}
        </div>
      )}

      <section className="card mt-8 p-4 sm:p-5">
        <p className="mb-3 text-[0.78rem] font-bold tracking-[0.14em] text-muted uppercase">+ Thêm đối tác</p>
        <PartnerForm submitLabel="Thêm đối tác" />
      </section>
    </div>
  );
}
