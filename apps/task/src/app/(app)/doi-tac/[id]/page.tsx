import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { deletePaymentAction } from "@/app/finance-actions";
import { deletePartnerAction, deletePartnerItemAction } from "@/app/partner-actions";
import { ConfirmButton } from "@/components/confirm-button";
import { IconPhone, IconTrash } from "@/components/icons";
import { MoneyText } from "@/components/money-text";
import { PageHeader, SectionTitle } from "@/components/page-header";
import { PartnerItemForm } from "@/components/partner-item-form";
import { PaymentDialog } from "@/components/payment-dialog";
import { EmptyState } from "@/components/task-bits";
import { todayYmd } from "@/lib/dates";
import { formatDateTime, formatVnd, formatYmd } from "@/lib/money";
import { getPartner } from "@/lib/partners";
import { getSetting } from "@/lib/settings";
import { formatPhone, phoneDigits, zaloUrl } from "@/lib/text";

export const metadata: Metadata = { title: "Đối tác" };

export default async function PartnerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [d, bank] = await Promise.all([getPartner(id), getSetting("bank")]);
  if (!d) notFound();
  const { partner: p, items, payments, total, paid } = d;
  const remaining = total - paid;
  const shootTotal = items.filter((i) => i.itemType === "shoot").reduce((s, i) => s + i.amount, 0);
  const extraTotal = total - shootTotal;

  return (
    <div className="max-w-4xl">
      <PageHeader eyebrow={[p.contactName, p.collabType].filter(Boolean).join(" · ") || "Đối tác"} title={p.shopName}>
        <PaymentDialog
          targetType="partner_contract"
          targetId={p.id}
          code={p.shopName}
          name={p.contactName ?? p.shopName}
          total={total}
          paid={paid}
          bank={bank}
          buttonLabel="Thu tiền đối tác"
        />
        <Link href={`/viec/moi?doi-tac=${p.id}`} className="btn btn-ghost">+ Thêm show</Link>
        <Link href={`/doi-tac/${p.id}/sua`} className="btn btn-ghost">Sửa</Link>
      </PageHeader>

      {p.phone && (
        <div className="-mt-3 mb-6 flex flex-wrap gap-2 text-sm">
          <a href={`tel:${phoneDigits(p.phone)}`} className="btn btn-ghost btn-sm"><IconPhone size={16} /> {formatPhone(p.phone)}</a>
          <a href={zaloUrl(p.phone)} target="_blank" rel="noopener" className="btn btn-ghost btn-sm text-zalo">Zalo</a>
        </div>
      )}

      <div className="mb-2 grid grid-cols-3 gap-3">
        <div className="card p-3 sm:p-4">
          <span className="block text-sm font-bold tabular-nums sm:text-xl"><MoneyText value={total} /></span>
          <span className="text-xs text-muted sm:text-sm">Tổng</span>
        </div>
        <div className="card p-3 sm:p-4">
          <span className="block text-sm font-bold text-ok tabular-nums sm:text-xl"><MoneyText value={paid} /></span>
          <span className="text-xs text-muted sm:text-sm">Đã thu</span>
        </div>
        <div className="card p-3 sm:p-4">
          <span className={`block text-sm font-bold tabular-nums sm:text-xl ${remaining > 0 ? "text-danger" : "text-ok"}`}>
            {remaining > 0 ? <MoneyText value={remaining} /> : "Đã đủ"}
          </span>
          <span className="text-xs text-muted sm:text-sm">{remaining > 0 ? "Còn nợ" : "Trạng thái"}</span>
        </div>
      </div>

      <p className="mb-4 text-xs text-muted">
        Gồm {formatVnd(shootTotal)} công chụp{extraTotal ? ` + ${formatVnd(extraTotal)} phụ phí` : ""}
      </p>

      <div className="mb-8 grid grid-cols-2 gap-3">
        <div className="card p-3 sm:p-4">
          <span className="text-xs text-muted sm:text-sm">Đơn giá gói Truyền thống</span>
          <span className="block font-semibold tabular-nums">{p.rateTraditional ? formatVnd(p.rateTraditional) : "Chưa đặt"}</span>
        </div>
        <div className="card p-3 sm:p-4">
          <span className="text-xs text-muted sm:text-sm">Đơn giá gói Phóng sự</span>
          <span className="block font-semibold tabular-nums">{p.rateReportage ? formatVnd(p.rateReportage) : "Chưa đặt"}</span>
        </div>
      </div>

      <section className="mb-8">
        <PartnerItemForm partnerId={p.id} defaultRate={p.rateTraditional} today={todayYmd()} />
      </section>

      <section className="mb-8">
        <SectionTitle count={items.length}>Công chụp & phụ phí</SectionTitle>
        {items.length === 0 ? (
          <EmptyState>Chưa có dòng nào. Thêm công chụp ở form phía trên.</EmptyState>
        ) : (
          <div className="card divide-y divide-line">
            {items.map((i) => (
              <div key={i.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
                <span className="w-24 text-sm text-muted tabular-nums">{i.workDate ? formatYmd(i.workDate) : "—"}</span>
                <span className={`chip ${i.itemType === "shoot" ? "bg-bg-alt" : "bg-warn-bg text-warn"}`}>
                  {i.itemType === "shoot" ? "Công chụp" : "Phụ phí"}
                </span>
                <span className="min-w-0 basis-full text-sm sm:basis-0 sm:flex-1">
                  {i.taskId ? <Link href={`/viec/${i.taskId}`} className="underline decoration-line underline-offset-4 hover:decoration-ink">{i.description}</Link> : i.description}
                </span>
                <strong className="mr-auto tabular-nums sm:mr-0">{formatVnd(i.amount)}</strong>
                <form action={deletePartnerItemAction}>
                  <input type="hidden" name="id" value={i.id} />
                  <ConfirmButton message={`Xoá dòng "${i.description}" (${formatVnd(i.amount)})?`} className="btn btn-sm px-2 text-danger">
                    <IconTrash size={16} />
                  </ConfirmButton>
                </form>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="mb-8">
        <SectionTitle count={payments.length}>Lịch sử thanh toán</SectionTitle>
        {payments.length === 0 ? (
          <EmptyState>Tiệm chưa trả đợt nào.</EmptyState>
        ) : (
          <div className="card divide-y divide-line">
            {payments.map((pay) => (
              <div key={pay.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
                <strong className="text-ok tabular-nums">+{formatVnd(pay.amount)}</strong>
                <span className="text-sm">{pay.method === "cash" ? "Tiền mặt" : "Chuyển khoản"}</span>
                <span className="text-sm text-muted">{formatDateTime(pay.paidAt)}</span>
                {pay.note && <span className="text-sm text-muted">· {pay.note}</span>}
                <form action={deletePaymentAction} className="ml-auto">
                  <input type="hidden" name="id" value={pay.id} />
                  <ConfirmButton message={`Xoá đợt thu ${formatVnd(pay.amount)}?`} className="btn btn-sm px-2 text-danger">
                    <IconTrash size={16} />
                  </ConfirmButton>
                </form>
              </div>
            ))}
          </div>
        )}
      </section>

      {(p.terms || p.notes) && (
        <section className="mb-8">
          <SectionTitle>Điều khoản & ghi chú</SectionTitle>
          <div className="card space-y-2 px-4 py-3 text-sm">
            {p.terms && (
              <p>
                <span className="text-muted">Công nợ: </span>
                {p.terms}
              </p>
            )}
            {p.notes && <p className="whitespace-pre-line">{p.notes}</p>}
          </div>
        </section>
      )}

      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4 text-xs text-muted">
        <span>
          Tạo lúc {formatDateTime(p.createdAt)}
        </span>
        <form action={deletePartnerAction} className="ml-auto">
          <input type="hidden" name="id" value={p.id} />
          <ConfirmButton message={`Xoá đối tác ${p.shopName}? Toàn bộ công chụp, phụ phí và lịch sử thu tiền của tiệm này sẽ bị xoá.`} className="btn btn-danger btn-sm">
            Xoá đối tác
          </ConfirmButton>
        </form>
      </div>
    </div>
  );
}
