import { MoneyText } from "@/components/money-text";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteContractAction, deletePaymentAction } from "@/app/finance-actions";
import { ConfirmButton } from "@/components/confirm-button";
import { IconPhone, IconPin, IconTrash } from "@/components/icons";
import { PageHeader, SectionTitle } from "@/components/page-header";
import { PaymentDialog } from "@/components/payment-dialog";
import { EmptyState, STATUS_LABEL, STATUS_STYLE } from "@/components/task-bits";
import { CONFIRM_KEY, crewLinkPath, getContract, ROLE_LABEL } from "@/lib/contracts";
import { CrewShare } from "@/components/crew-share";
import { crmOrigin } from "@/lib/price-lists";
import { getLookups } from "@/lib/data";
import { weekdayShort } from "@/lib/dates";
import { formatDateTime, formatVnd, formatYmd } from "@/lib/money";
import { getSetting } from "@/lib/settings";
import { formatPhone, mapsUrl, phoneDigits, zaloUrl } from "@/lib/text";

export const metadata: Metadata = { title: "Hợp đồng" };

export default async function ContractPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [detail, { people }, bank, origin] = await Promise.all([getContract(id), getLookups(), getSetting("bank"), crmOrigin()]);
  if (!detail) notFound();
  const { contract: c, shoots, payments, payrolls, paid } = detail;
  const remaining = c.totalAmount - paid;
  const personName = (pid: number | null) => people.find((p) => p.id === pid)?.name ?? "—";

  return (
    <div className="max-w-4xl">
      <PageHeader eyebrow={`${c.code} · ${c.packageName}`} title={c.clientName}>
        <PaymentDialog
          targetType="client_contract"
          targetId={c.id}
          code={c.code}
          name={c.clientName}
          total={c.totalAmount}
          paid={paid}
          bank={bank}
        />
        <Link href={`/hop-dong/${c.id}/sua`} className="btn btn-ghost">Sửa</Link>
      </PageHeader>

      {c.phone && (
        <div className="-mt-3 mb-6 flex flex-wrap gap-2 text-sm">
          <a href={`tel:${phoneDigits(c.phone)}`} className="btn btn-ghost btn-sm"><IconPhone size={16} /> {formatPhone(c.phone)}</a>
          <a href={zaloUrl(c.phone)} target="_blank" rel="noopener" className="btn btn-ghost btn-sm text-zalo">Zalo</a>
        </div>
      )}

      <div className="mb-8 grid grid-cols-3 gap-3">
        {[
          { label: "Tổng hợp đồng", value: <MoneyText value={c.totalAmount} />, cls: "" },
          { label: "Đã thu", value: <MoneyText value={paid} />, cls: "text-ok" },
          { label: remaining > 0 ? "Còn lại" : "Trạng thái", value: remaining > 0 ? <MoneyText value={remaining} /> : "Đã đủ", cls: remaining > 0 ? "text-danger" : "text-ok" },
        ].map((s) => (
          <div key={s.label} className="card p-3 sm:p-4">
            <span className={`block text-sm font-bold tabular-nums sm:text-xl ${s.cls}`}>{s.value}</span>
            <span className="text-xs text-muted sm:text-sm">{s.label}</span>
          </div>
        ))}
      </div>

      <section className="mb-8">
        <SectionTitle count={shoots.length}>Buổi chụp & ê-kíp</SectionTitle>
        {shoots.length === 0 ? (
          <EmptyState>Chưa có buổi chụp. <Link href={`/hop-dong/${c.id}/sua`} className="underline">Thêm buổi</Link></EmptyState>
        ) : (
          <div className="flex flex-col gap-3">
            {shoots.map((s, i) => {
              const places =
                s.locationMode === "bride_groom"
                  ? [
                      ["Nhà Cô dâu", s.brideLocation],
                      ["Nhà Chú rể", s.groomLocation],
                    ]
                  : [["Địa điểm", s.location]];
              return (
                <article key={s.id} className="card flex flex-col gap-3 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong>Buổi {i + 1}{s.label ? ` · ${s.label}` : ""}</strong>
                    <span className={`chip ${STATUS_STYLE[s.status]}`}>{STATUS_LABEL[s.status]}</span>
                    <span className="text-sm text-muted">
                      {s.date ? `${weekdayShort(s.date)} ${formatYmd(s.date)}${s.time ? ` · ${s.time}` : ""}` : "Chưa chốt ngày"}
                    </span>
                    {s.taskId && (
                      <Link href={`/viec/${s.taskId}`} className="ml-auto text-sm text-muted underline underline-offset-4">Xem trong Công việc</Link>
                    )}
                  </div>
                  <div className="flex flex-col gap-1 text-sm">
                    {places.map(([label, addr]) => (
                      <p key={label} className="flex items-start gap-2">
                        <IconPin size={16} className="mt-0.5 shrink-0 text-muted" />
                        <span>
                          <span className="text-muted">{label}: </span>
                          {addr ? (
                            <a href={mapsUrl(addr)} target="_blank" rel="noopener" className="underline underline-offset-4">{addr}</a>
                          ) : (
                            "chưa có"
                          )}
                        </span>
                      </p>
                    ))}
                  </div>
                  <div className="grid gap-2 border-t border-line pt-3 text-sm sm:grid-cols-3">
                    {(["photo", "makeup", "video"] as const).map((r) => {
                      const pid = s[`${r}Id`];
                      if (!pid) return <p key={r} className="text-muted">{ROLE_LABEL[r]}: chưa chọn</p>;
                      const pr = payrolls.find((p) => p.shootId === s.id && p.role === r);
                      const confirmedAt = s[CONFIRM_KEY[r].at];
                      return (
                        <p key={r}>
                          <span className="text-muted">{ROLE_LABEL[r]}: </span>
                          <strong>{personName(pid)}</strong>
                          {s[CONFIRM_KEY[r].flag] ? (
                            <span className="chip ml-2 bg-ok-bg text-ok" title={confirmedAt ? `Nhận lịch lúc ${formatDateTime(confirmedAt)}` : undefined}>
                              ✓ Đã nhận
                            </span>
                          ) : (
                            <span className="chip ml-2 bg-bg-alt text-muted">Chưa nhận</span>
                          )}
                          <br />
                          <span className="tabular-nums">{formatVnd(s[`${r}Fee`])}</span>
                          {pr && (
                            <span className={`chip ml-2 ${pr.status === "paid" ? "bg-ok-bg text-ok" : "bg-warn-bg text-warn"}`}>
                              {pr.status === "paid" ? "Đã chi" : "Chưa chi"}
                            </span>
                          )}
                        </p>
                      );
                    })}
                  </div>
                  <CrewShare
                    brief={{
                      contractCode: c.code,
                      clientName: c.clientName,
                      clientPhone: c.phone,
                      packageName: c.packageName,
                      label: s.label,
                      date: s.date,
                      time: s.time,
                      durationMinutes: s.durationMinutes,
                      locationMode: s.locationMode,
                      location: s.location,
                      brideLocation: s.brideLocation,
                      groomLocation: s.groomLocation,
                    }}
                    crew={(["photo", "makeup", "video"] as const).flatMap((r) => {
                      const pid = s[`${r}Id`];
                      if (!pid) return [];
                      const person = people.find((p) => p.id === pid);
                      return [
                        {
                          role: r,
                          name: person?.name ?? "?",
                          phone: person?.phone ?? null,
                          confirmed: s[CONFIRM_KEY[r].flag],
                          link: origin + crewLinkPath(s.id, r, s.shareToken),
                        },
                      ];
                    })}
                  />
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="mb-8">
        <SectionTitle count={payments.length}>Lịch sử thanh toán</SectionTitle>
        {payments.length === 0 ? (
          <EmptyState>Chưa thu đợt nào.</EmptyState>
        ) : (
          <div className="card divide-y divide-line">
            {payments.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
                <strong className="text-ok tabular-nums">+{formatVnd(p.amount)}</strong>
                <span className="text-sm">{p.method === "cash" ? "Tiền mặt" : "Chuyển khoản"}</span>
                <span className="text-sm text-muted">{formatDateTime(p.paidAt)}</span>
                {p.note && <span className="text-sm text-muted">· {p.note}</span>}
                <form action={deletePaymentAction} className="ml-auto">
                  <input type="hidden" name="id" value={p.id} />
                  <ConfirmButton message={`Xoá đợt thu ${formatVnd(p.amount)}?`} className="btn btn-sm px-2 text-danger">
                    <IconTrash size={16} />
                  </ConfirmButton>
                </form>
              </div>
            ))}
          </div>
        )}
      </section>

      {c.notes && (
        <section className="mb-8">
          <SectionTitle>Ghi chú</SectionTitle>
          <p className="card px-4 py-3 text-sm whitespace-pre-line">{c.notes}</p>
        </section>
      )}

      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4 text-xs text-muted">
        <span>Tạo lúc {formatDateTime(c.createdAt)}</span>
        {c.sourceTaskId && (
          <Link href={`/viec/${c.sourceTaskId}`} className="underline">Việc tư vấn gốc</Link>
        )}
        <form action={deleteContractAction.bind(null, c.id)} className="ml-auto">
          <ConfirmButton
            message="Xoá hợp đồng này? Các buổi chụp trong Lịch, lịch sử thu tiền và tiền công chưa chi sẽ bị xoá theo."
            className="btn btn-danger btn-sm"
          >
            Xoá hợp đồng
          </ConfirmButton>
        </form>
      </div>
    </div>
  );
}
