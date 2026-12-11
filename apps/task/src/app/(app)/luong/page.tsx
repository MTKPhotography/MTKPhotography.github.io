import { MoneyText } from "@/components/money-text";
import type { Metadata } from "next";
import Link from "next/link";
import { desc } from "drizzle-orm";
import {
  addExpenseAction,
  addPayrollAction,
  deleteExpenseAction,
  deletePayrollAction,
  payPayrollAction,
  unpayPayrollAction,
} from "@/app/finance-actions";
import { ConfirmButton } from "@/components/confirm-button";
import { IconTrash } from "@/components/icons";
import { PageHeader, SectionTitle } from "@/components/page-header";
import { EmptyState } from "@/components/task-bits";
import { getDb } from "@/db";
import { expenses } from "@/db/schema";
import { listPayrolls, ROLE_LABEL, type PayrollRow } from "@/lib/contracts";
import { getLookups } from "@/lib/data";
import { todayYmd, toYmd } from "@/lib/dates";
import { formatDateTime, formatVnd, formatYmd } from "@/lib/money";

export const metadata: Metadata = { title: "Lương & Chi phí" };

const EXPENSE_CATEGORIES = ["Thuê đồ / váy", "Xăng xe, di chuyển", "In ảnh, album", "Quảng cáo", "Thiết bị", "Ăn uống", "Khác"];

const TABS = [
  { key: "chua-chi", label: "Chưa chi" },
  { key: "da-chi", label: "Đã chi" },
  { key: "chi-phi", label: "Chi phí khác" },
] as const;

export default async function PayrollPage({ searchParams }: { searchParams: Promise<{ tab?: string; nguoi?: string }> }) {
  const { tab = "chua-chi", nguoi } = await searchParams;
  const db = await getDb();
  const [all, { people }, expenseRows] = await Promise.all([
    listPayrolls(),
    getLookups(),
    db.select().from(expenses).orderBy(desc(expenses.spentOn), desc(expenses.id)).limit(300),
  ]);
  const personId = Number(nguoi) || null;
  const mine = personId ? all.filter((p) => p.personId === personId) : all;
  const unpaid = mine.filter((p) => p.status === "unpaid");
  const paid = mine.filter((p) => p.status === "paid").sort((a, b) => +(b.paidAt ?? 0) - +(a.paidAt ?? 0));
  const month = todayYmd().slice(0, 7);
  const owedTotal = all.filter((p) => p.status === "unpaid").reduce((s, p) => s + p.amount, 0);
  const paidThisMonth = all
    .filter((p) => p.status === "paid" && p.paidAt && toYmd(p.paidAt).startsWith(month))
    .reduce((s, p) => s + p.amount, 0);
  const expenseThisMonth = expenseRows.filter((e) => e.spentOn.startsWith(month)).reduce((s, e) => s + e.amount, 0);

  const byPerson = new Map<string, PayrollRow[]>();
  for (const p of unpaid) {
    const k = p.personName ?? "Chưa rõ người";
    byPerson.set(k, [...(byPerson.get(k) ?? []), p]);
  }
  const href = (patch: Record<string, string | null>) => {
    const q = new URLSearchParams();
    const merged = { tab, nguoi: nguoi ?? null, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) q.set(k, v);
    return `/luong?${q}`;
  };

  return (
    <>
      <PageHeader eyebrow="Tiền công ê-kíp và các khoản chi" title="Lương & Chi phí" />

      <div className="mb-8 grid grid-cols-3 gap-3">
        <div className="card p-3 sm:p-4">
          <span className={`block text-sm font-bold tabular-nums sm:text-xl ${owedTotal ? "text-danger" : ""}`}><MoneyText value={owedTotal} /></span>
          <span className="text-xs text-muted sm:text-sm">Nợ lương nhân sự</span>
        </div>
        <div className="card p-3 sm:p-4">
          <span className="block text-sm font-bold tabular-nums sm:text-xl"><MoneyText value={paidThisMonth} /></span>
          <span className="text-xs text-muted sm:text-sm">Đã chi lương tháng này</span>
        </div>
        <div className="card p-3 sm:p-4">
          <span className="block text-sm font-bold tabular-nums sm:text-xl"><MoneyText value={expenseThisMonth} /></span>
          <span className="text-xs text-muted sm:text-sm">Chi phí khác tháng này</span>
        </div>
      </div>

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-full border border-line p-0.5 text-sm font-semibold">
          {TABS.map((t) => (
            <Link key={t.key} href={href({ tab: t.key })} className={`rounded-full px-3.5 py-1.5 ${tab === t.key ? "bg-inv text-on-inv" : "text-muted"}`}>
              {t.label}
            </Link>
          ))}
        </div>
        {tab !== "chi-phi" && (
          <div className="flex flex-wrap gap-1.5 text-sm">
            <Link href={href({ nguoi: null })} className={`chip px-3 py-1 ${!personId ? "bg-inv text-on-inv" : "bg-bg-alt"}`}>Tất cả</Link>
            {people.map((p) => (
              <Link key={p.id} href={href({ nguoi: String(p.id) })} className={`chip px-3 py-1 ${personId === p.id ? "bg-inv text-on-inv" : "bg-bg-alt"}`}>
                {p.name}
              </Link>
            ))}
          </div>
        )}
      </div>

      {tab === "chua-chi" && (
        <div className="flex flex-col gap-6">
          {byPerson.size === 0 ? (
            <EmptyState>Không còn khoản công nào chưa chi.</EmptyState>
          ) : (
            [...byPerson.entries()].map(([name, rows]) => {
              const sum = rows.reduce((s, r) => s + r.amount, 0);
              return (
                <section key={name} className="card">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
                    <div>
                      <strong>{name}</strong>
                      <span className="ml-2 text-sm text-muted">{rows.length} khoản · <strong className="text-danger tabular-nums">{formatVnd(sum)}</strong></span>
                    </div>
                    {rows.length > 1 && (
                      <form action={payPayrollAction}>
                        {rows.map((r) => <input key={r.id} type="hidden" name="id" value={r.id} />)}
                        <ConfirmButton message={`Chi trả cả ${rows.length} khoản cho ${name}, tổng ${formatVnd(sum)}?`} className="btn btn-primary btn-sm">
                          Chi trả tất cả
                        </ConfirmButton>
                      </form>
                    )}
                  </div>
                  <div className="divide-y divide-line">
                    {rows.map((r) => (
                      <div key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
                        <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto sm:flex-1">
                          <span className="chip shrink-0 bg-bg-alt">{ROLE_LABEL[r.role]}</span>
                          <span className="min-w-0 text-sm">{r.description}</span>
                        </div>
                        <strong className="mr-auto tabular-nums sm:mr-0">{formatVnd(r.amount)}</strong>
                        <form action={payPayrollAction}>
                          <input type="hidden" name="id" value={r.id} />
                          <button className="btn btn-ghost btn-sm">Thanh toán</button>
                        </form>
                        {!r.shootId && (
                          <form action={deletePayrollAction}>
                            <input type="hidden" name="id" value={r.id} />
                            <ConfirmButton message="Xoá khoản công này?" className="btn btn-sm px-2 text-danger">
                              <IconTrash size={16} />
                            </ConfirmButton>
                          </form>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              );
            })
          )}

          <section>
            <SectionTitle>+ Công khác (Retouch, phụ quay...)</SectionTitle>
            <form action={addPayrollAction} className="card grid gap-3 p-4 sm:grid-cols-[1fr_9rem_1.4fr_9rem_auto] sm:items-end">
              <label>
                <span className="label">Người</span>
                <select name="personId" required className="field" defaultValue={personId ?? ""}>
                  <option value="">Chọn người</option>
                  {people.filter((p) => p.active).map((p) => (
                    <option key={p.id} value={p.id}>{p.name}{p.role ? ` (${p.role})` : ""}</option>
                  ))}
                </select>
              </label>
              <label>
                <span className="label">Loại công</span>
                <select name="role" className="field" defaultValue="retouch">
                  {(["retouch", "photo", "makeup", "video", "other"] as const).map((r) => (
                    <option key={r} value={r}>{ROLE_LABEL[r]}</option>
                  ))}
                </select>
              </label>
              <label>
                <span className="label">Nội dung</span>
                <input name="description" className="field" placeholder="VD: Retouch 40 ảnh album Vinh & Nga" />
              </label>
              <label>
                <span className="label">Số tiền</span>
                <input name="amount" required inputMode="numeric" className="field" placeholder="VD: 800.000" />
              </label>
              <button className="btn btn-primary">Thêm</button>
            </form>
          </section>
        </div>
      )}

      {tab === "da-chi" &&
        (paid.length === 0 ? (
          <EmptyState>Chưa có khoản nào đã chi.</EmptyState>
        ) : (
          <div className="card divide-y divide-line">
            {paid.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
                <strong className="w-full sm:w-36">{r.personName ?? "—"}</strong>
                <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto sm:flex-1">
                  <span className="chip shrink-0 bg-bg-alt">{ROLE_LABEL[r.role]}</span>
                  <span className="min-w-0 text-sm">{r.description}</span>
                </div>
                <strong className="tabular-nums">{formatVnd(r.amount)}</strong>
                <span className="mr-auto text-xs sm:mr-0">
                  <span className="chip bg-ok-bg text-ok">Đã chi trả</span>
                  <span className="ml-1.5 text-muted">{r.paidAt ? formatDateTime(r.paidAt) : ""}</span>
                </span>
                <form action={unpayPayrollAction}>
                  <input type="hidden" name="id" value={r.id} />
                  <ConfirmButton message="Chuyển khoản này về Chưa chi?" className="text-xs text-muted underline">
                    Hoàn tác
                  </ConfirmButton>
                </form>
              </div>
            ))}
          </div>
        ))}

      {tab === "chi-phi" && (
        <div className="flex flex-col gap-6">
          <section>
            <SectionTitle>+ Chi phí</SectionTitle>
            <form action={addExpenseAction} className="card grid gap-3 p-4 sm:grid-cols-[9.5rem_1fr_1.4fr_9rem_auto] sm:items-end">
              <label>
                <span className="label">Ngày</span>
                <input type="date" name="spentOn" required defaultValue={todayYmd()} className="field" />
              </label>
              <label>
                <span className="label">Loại</span>
                <input name="category" required list="expense-cats" className="field" placeholder="Chọn hoặc gõ" />
                <datalist id="expense-cats">
                  {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c} />)}
                </datalist>
              </label>
              <label>
                <span className="label">Nội dung</span>
                <input name="description" className="field" placeholder="VD: Thuê váy cưới buổi pre-wedding" />
              </label>
              <label>
                <span className="label">Số tiền</span>
                <input name="amount" required inputMode="numeric" className="field" placeholder="VD: 500.000" />
              </label>
              <button className="btn btn-primary">Thêm</button>
            </form>
          </section>
          {expenseRows.length === 0 ? (
            <EmptyState>Chưa ghi chi phí nào.</EmptyState>
          ) : (
            <div className="card divide-y divide-line">
              {expenseRows.map((e) => (
                <div key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
                  <span className="w-24 text-sm text-muted tabular-nums">{formatYmd(e.spentOn)}</span>
                  <span className="chip bg-bg-alt">{e.category}</span>
                  <span className="min-w-0 basis-full text-sm sm:basis-0 sm:flex-1">{e.description}</span>
                  <strong className="mr-auto tabular-nums sm:mr-0">{formatVnd(e.amount)}</strong>
                  <form action={deleteExpenseAction}>
                    <input type="hidden" name="id" value={e.id} />
                    <ConfirmButton message={`Xoá chi phí ${formatVnd(e.amount)}?`} className="btn btn-sm px-2 text-danger">
                      <IconTrash size={16} />
                    </ConfirmButton>
                  </form>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
}
