import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { payPayrollAction, unpayPayrollAction } from "@/app/finance-actions";
import { IconPhone } from "@/components/icons";
import { PageHeader, SectionTitle } from "@/components/page-header";
import { EmptyState, TaskCard } from "@/components/task-bits";
import { crewDetail } from "@/lib/crew";
import { getLookups } from "@/lib/data";
import { todayYmd } from "@/lib/dates";
import { formatDateTime, formatVnd } from "@/lib/money";
import { formatPhone, phoneDigits, zaloUrl } from "@/lib/text";

export const metadata: Metadata = { title: "Thợ" };

export default async function CrewDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const [d, { groups, people }] = await Promise.all([crewDetail(Number(id)), getLookups()]);
  if (!d) notFound();
  const { person, jobs, pays } = d;
  const today = todayYmd();
  const upcoming = jobs.filter((t) => (t.status === "todo" || t.status === "doing") && (!t.dueDate || t.dueDate >= today)).reverse();
  const past = jobs.filter((t) => !upcoming.includes(t) && t.status !== "cancelled").slice(0, 30);
  const unpaid = pays.filter((p) => p.status === "unpaid");
  const unpaidTotal = unpaid.reduce((s, p) => s + p.amount, 0);
  const paidTotal = pays.filter((p) => p.status === "paid").reduce((s, p) => s + p.amount, 0);

  return (
    <div className="max-w-4xl">
      <PageHeader eyebrow={person.role ?? "Thợ"} title={person.name}>
        {person.phone && (
          <>
            <a href={`tel:${phoneDigits(person.phone)}`} className="btn btn-ghost"><IconPhone size={16} /> {formatPhone(person.phone)}</a>
            <a href={zaloUrl(person.phone)} target="_blank" rel="noopener" className="btn btn-ghost text-zalo">Zalo</a>
          </>
        )}
      </PageHeader>

      <div className="mb-8 grid grid-cols-3 gap-3">
        <div className="card p-3 sm:p-4">
          <span className="block text-sm font-bold tabular-nums sm:text-xl">{upcoming.length}</span>
          <span className="text-xs text-muted sm:text-sm">Show sắp tới</span>
        </div>
        <div className="card p-3 sm:p-4">
          <span className={`block text-sm font-bold tabular-nums sm:text-xl ${unpaidTotal ? "text-danger" : "text-ok"}`}>{formatVnd(unpaidTotal)}</span>
          <span className="text-xs text-muted sm:text-sm">Chưa trả</span>
        </div>
        <div className="card p-3 sm:p-4">
          <span className="block text-sm font-bold tabular-nums sm:text-xl">{formatVnd(paidTotal)}</span>
          <span className="text-xs text-muted sm:text-sm">Đã trả</span>
        </div>
      </div>

      <section className="mb-8">
        <SectionTitle count={unpaid.length}>Lương chưa trả</SectionTitle>
        {unpaid.length === 0 ? (
          <EmptyState>Không còn khoản nào chưa trả.</EmptyState>
        ) : (
          <div className="card divide-y divide-line">
            {unpaid.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
                <span className="min-w-0 flex-1 text-sm">{p.description}</span>
                <strong className="tabular-nums">{formatVnd(p.amount)}</strong>
                <form action={payPayrollAction}>
                  <input type="hidden" name="id" value={p.id} />
                  <button className="btn btn-primary btn-sm">Đã trả</button>
                </form>
              </div>
            ))}
            {unpaid.length > 1 && (
              <form action={payPayrollAction} className="flex items-center justify-end gap-3 px-4 py-3">
                {unpaid.map((p) => <input key={p.id} type="hidden" name="id" value={p.id} />)}
                <span className="text-sm text-muted">Tổng {formatVnd(unpaidTotal)}</span>
                <button className="btn btn-ghost btn-sm">Trả hết</button>
              </form>
            )}
          </div>
        )}
      </section>

      <section className="mb-8">
        <SectionTitle count={upcoming.length}>Show sắp tới</SectionTitle>
        {upcoming.length ? (
          <div className="flex flex-col gap-2.5">
            {upcoming.map((t) => <TaskCard key={t.id} task={t} groups={groups} people={people} />)}
          </div>
        ) : (
          <EmptyState>Chưa có show nào sắp tới.</EmptyState>
        )}
      </section>

      <section className="mb-8">
        <SectionTitle count={past.length}>Show đã làm</SectionTitle>
        {past.length ? (
          <div className="flex flex-col gap-2.5">
            {past.map((t) => <TaskCard key={t.id} task={t} groups={groups} people={people} />)}
          </div>
        ) : (
          <EmptyState>Chưa có show nào.</EmptyState>
        )}
      </section>

      {pays.some((p) => p.status === "paid") && (
        <section className="mb-8">
          <SectionTitle>Đã trả</SectionTitle>
          <div className="card divide-y divide-line">
            {pays
              .filter((p) => p.status === "paid")
              .map((p) => (
                <div key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-sm">
                  <span className="min-w-0 flex-1">{p.description}</span>
                  <span className="text-muted">{p.paidAt ? formatDateTime(p.paidAt) : ""}</span>
                  <strong className="text-ok tabular-nums">{formatVnd(p.amount)}</strong>
                  <form action={unpayPayrollAction}>
                    <input type="hidden" name="id" value={p.id} />
                    <button className="btn btn-sm text-muted">Hoàn tác</button>
                  </form>
                </div>
              ))}
          </div>
        </section>
      )}
    </div>
  );
}
