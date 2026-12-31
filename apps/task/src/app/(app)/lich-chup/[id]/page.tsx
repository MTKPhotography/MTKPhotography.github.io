import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cancelBookingAction, cancelTransactionAction, recordBookingPayment, setBookingMilestoneAction } from "@/app/v2-actions";
import { AutoSubmitSelect } from "@/components/v2/auto-submit-select";
import { ConfirmButton } from "@/components/confirm-button";
import { CopyButton } from "@/components/copy-button";
import { MoneyField } from "@/components/v2/money-field";
import { Avatar, PayChip } from "@/components/ui/kit";
import { vietQrUrl, type BankInfo } from "@/lib/banks";
import { friendlyDate, todayYmd } from "@/lib/dates";
import { formatVnd, transferNote } from "@/lib/money";
import { getSetting } from "@/lib/settings";
import { requireAccess } from "@/lib/v2/access";
import { getBooking, listMilestones } from "@/lib/v2/bookings";

export const metadata: Metadata = { title: "Chi tiết lịch chụp" };

const KIND_LABEL: Record<string, string> = { deposit: "Đặt cọc", payment: "Thanh toán", delivered: "Đã giao (tự ghi)", reversal: "Khoản đảo" };

export default async function BookingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const a = await requireAccess();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [d, ms, banks, oldBank] = await Promise.all([getBooking(id), listMilestones(), getSetting("banks"), getSetting("bank")]);
  if (!d) notFound();
  const b = d.booking;
  if (!a.staff && b.assigneeId !== a.personId) notFound();
  const m = ms.find((x) => x.id === b.milestoneId);
  const bank: BankInfo | null = banks?.find((x) => x.isDefault) ?? banks?.[0] ?? oldBank ?? null;
  const remaining = Math.max(0, d.total - d.paid);
  const pct = d.total > 0 ? Math.min(100, Math.round((d.paid / d.total) * 100)) : 0;
  const note = transferNote(b.code, d.client?.name ?? b.title);
  const sessions = d.sessions.filter((s) => s.status !== "cancelled");
  const cancelled = Boolean(b.cancelledAt);

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href="/lich-chup" className="text-sm text-muted hover:text-ink">
            ← Lịch chụp
          </Link>
          <h1 className="mt-1 text-[1.6rem] font-bold tracking-tight sm:text-[2rem]">{b.title}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
            <span className="font-mono">{b.code}</span>
            {m && (
              <span className="chip" style={{ borderColor: m.color, color: m.color }}>
                {m.name}
              </span>
            )}
            {cancelled && <span className="chip bg-danger-bg text-danger">Đã huỷ</span>}
            {a.staff && <PayChip total={d.total} paid={d.paid} />}
          </div>
        </div>
        {a.staff && (
          <div className="flex flex-wrap gap-2">
            <Link href={`/lich-chup/${b.id}/sua`} className="btn btn-ghost">
              Sửa
            </Link>
            <Link href={`/in/hop-dong/${b.id}`} className="btn btn-ghost">
              Hợp đồng
            </Link>
            <form action={cancelBookingAction.bind(null, b.id, !cancelled)}>
              <ConfirmButton message={cancelled ? "Khôi phục lịch chụp này?" : "Huỷ lịch chụp này? Các buổi chụp sẽ bị gỡ khỏi Google Calendar."} className="btn btn-ghost">
                {cancelled ? "Khôi phục" : "Huỷ lịch chụp"}
              </ConfirmButton>
            </form>
          </div>
        )}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_22rem]">
        <div className="flex min-w-0 flex-col gap-5">
          <section className="card p-4 sm:p-5">
            <h2 className="mb-3 font-semibold">Thời gian & địa điểm</h2>
            {sessions.length === 0 ? (
              <p className="text-sm text-muted">Chưa có ngày chụp.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-line">
                {sessions.map((s, i) => (
                  <li key={s.id} className="py-2.5 text-sm first:pt-0 last:pb-0">
                    <p className="font-medium">
                      {sessions.length > 1 && <span className="text-muted">Buổi {i + 1} · </span>}
                      {s.dueDate ? friendlyDate(s.dueDate) : "Chưa có ngày"}
                      {s.dueTime && ` · ${s.dueTime}${s.endTime ? `–${s.endTime}` : ""}`}
                      {s.status === "done" && <span className="chip ml-2 bg-ok-bg text-ok">Đã chụp</span>}
                    </p>
                    {s.address && <p className="text-muted">{s.address}</p>}
                    {s.brideAddress && <p className="text-muted">Nhà cô dâu: {s.brideAddress}</p>}
                    {s.groomAddress && <p className="text-muted">Nhà chú rể: {s.groomAddress}</p>}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card p-4 sm:p-5">
            <h2 className="mb-3 font-semibold">Khách hàng</h2>
            {d.client ? (
              <div className="text-sm">
                <Link href={a.staff ? `/khach-hang?xem=${d.client.id}` : "#"} className="text-base font-semibold hover:underline">
                  {d.client.name}
                </Link>
                <ul className="mt-2 flex flex-col gap-1.5">
                  {d.contacts.map((c) => (
                    <li key={c.id} className="flex flex-wrap items-center gap-x-3 text-muted">
                      <span className="text-ink">{c.name}</span>
                      {c.phone && (
                        <a href={`tel:${c.phone}`} className="hover:text-ink">
                          {c.phone}
                        </a>
                      )}
                      {c.email && <span>{c.email}</span>}
                      {c.isPrimary && d.contacts.length > 1 && <span className="chip">Liên hệ chính</span>}
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="text-sm text-muted">Chưa gắn khách hàng.</p>
            )}
          </section>

          {a.staff && (
            <section className="card p-4 sm:p-5">
              <h2 className="mb-3 font-semibold">Buổi chụp</h2>
              <table className="w-full text-sm">
                <tbody>
                  <tr>
                    <td className="py-1.5">{b.packageName ?? d.pkg?.name ?? "Tuỳ chỉnh"}</td>
                    <td className="py-1.5 text-right tabular-nums">{formatVnd(b.price)}</td>
                  </tr>
                  {d.extras.map((e) => (
                    <tr key={e.id}>
                      <td className="py-1.5 text-muted">
                        + {e.name}
                        {e.qty > 1 && ` ×${e.qty}`}
                      </td>
                      <td className="py-1.5 text-right tabular-nums">{formatVnd(e.price * e.qty)}</td>
                    </tr>
                  ))}
                  <tr className="border-t border-line font-semibold">
                    <td className="py-1.5">Tổng</td>
                    <td className="py-1.5 text-right tabular-nums">{formatVnd(d.total)}</td>
                  </tr>
                  {(d.extraCost > 0 || b.crewFee > 0) && (
                    <tr>
                      <td className="py-1.5 text-muted">Thu nhập ròng (sau chi phí dịch vụ và lương)</td>
                      <td className="py-1.5 text-right tabular-nums">{formatVnd(d.total - d.extraCost - b.crewFee)}</td>
                    </tr>
                  )}
                </tbody>
              </table>
              {b.notes && <p className="mt-3 whitespace-pre-line rounded-xl bg-bg-alt p-3 text-sm">{b.notes}</p>}
            </section>
          )}

          <section className="card p-4 sm:p-5">
            <h2 className="mb-3 font-semibold">Người phụ trách</h2>
            {d.person || d.team ? (
              <div className="flex items-center gap-3 text-sm">
                <Avatar name={d.person?.name ?? d.team!.name} color={d.person?.color} />
                <span className="font-medium">{d.person?.name ?? `Team ${d.team!.name}`}</span>
                {b.crewFee > 0 && <span className="ml-auto text-muted">Lương buổi chụp: {formatVnd(b.crewFee)}</span>}
              </div>
            ) : (
              <p className="text-sm text-muted">Chưa giao cho ai.</p>
            )}
            {d.payrolls.length > 0 && (
              <ul className="mt-3 flex flex-col gap-1 text-sm text-muted">
                {d.payrolls.map((p) => (
                  <li key={p.id}>
                    {p.description}: {formatVnd(p.amount)} · {p.status === "paid" ? "đã trả" : "chưa trả"}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold">Album</h2>
              {a.staff && (
                <Link href={`/album/moi?lich=${b.id}`} className="text-sm text-accent">
                  + Tạo album
                </Link>
              )}
            </div>
            {d.albums.length === 0 ? (
              <p className="text-sm text-muted">Chưa có album cho lịch chụp này.</p>
            ) : (
              <ul className="flex flex-col gap-2 text-sm">
                {d.albums.map((al) => (
                  <li key={al.id}>
                    <Link href={`/album/${al.id}`} className="font-medium hover:underline">
                      {al.title}
                    </Link>
                    <span className="ml-2 font-mono text-xs text-muted">{al.code}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="flex flex-col gap-5 lg:sticky lg:top-32 lg:self-start">
          {a.staff ? (
            <form action={setBookingMilestoneAction} className="card p-4">
              <input type="hidden" name="id" value={b.id} />
              <label>
                <span className="label">Milestone</span>
                <AutoSubmitSelect name="milestoneId" defaultValue={String(b.milestoneId ?? "")} options={ms.map((x) => ({ value: String(x.id), label: x.isDelivered ? `${x.name} (cộng đủ tiền vào Đã thu)` : x.name }))} />
              </label>
            </form>
          ) : null}

          {a.staff && (
            <section className="card p-4">
              <h2 className="mb-2 font-semibold">Thanh toán</h2>
              <p className="text-sm">
                <span className="text-xl font-bold tabular-nums">{formatVnd(d.paid)}</span>
                <span className="text-muted"> / {formatVnd(d.total)}</span>
              </p>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-bg-alt">
                <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
              </div>
              <p className="mt-1 text-xs text-muted">{remaining > 0 ? `Còn phải thu ${formatVnd(remaining)}` : "Đã thu đủ"}</p>

              {!cancelled && remaining > 0 && (
                <form key={d.paid} action={recordBookingPayment} className="mt-4 flex flex-col gap-3 border-t border-line pt-4">
                  <input type="hidden" name="bookingId" value={b.id} />
                  <div className="flex rounded-xl border border-line p-0.5 text-sm">
                    <label className="flex-1">
                      <input type="radio" name="kind" value="deposit" defaultChecked={d.paid === 0} className="peer sr-only" />
                      <span className="block cursor-pointer rounded-lg px-2 py-1.5 text-center text-muted peer-checked:bg-bg-alt peer-checked:font-semibold peer-checked:text-ink">Đã đặt cọc</span>
                    </label>
                    <label className="flex-1">
                      <input type="radio" name="kind" value="payment" defaultChecked={d.paid > 0} className="peer sr-only" />
                      <span className="block cursor-pointer rounded-lg px-2 py-1.5 text-center text-muted peer-checked:bg-bg-alt peer-checked:font-semibold peer-checked:text-ink">Đã thanh toán</span>
                    </label>
                  </div>
                  <label>
                    <span className="label">Số tiền</span>
                    <MoneyField name="amount" defaultValue={d.paid > 0 ? remaining : 0} />
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <label>
                      <span className="label">Ngày</span>
                      <input type="date" name="date" className="field" defaultValue={todayYmd()} required />
                    </label>
                    <label>
                      <span className="label">Hình thức</span>
                      <select name="method" className="field" defaultValue="transfer">
                        <option value="transfer">Chuyển khoản</option>
                        <option value="cash">Tiền mặt</option>
                      </select>
                    </label>
                  </div>
                  <button className="btn btn-primary">Ghi khoản thu</button>
                </form>
              )}

              {bank && remaining > 0 && !cancelled && (
                <details className="mt-4 border-t border-line pt-3 text-sm">
                  <summary className="cursor-pointer font-medium">Mã VietQR gửi khách ({formatVnd(remaining)})</summary>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={vietQrUrl(bank, remaining, note)} alt="Mã VietQR" className="mx-auto mt-3 w-56 rounded-xl bg-white p-2" loading="lazy" />
                  <div className="mt-2 flex items-center justify-center gap-2 text-xs text-muted">
                    Nội dung: <span className="font-mono">{note}</span>
                    <CopyButton text={note} label="Chép" />
                  </div>
                </details>
              )}

              {d.txs.length > 0 && (
                <ul className="mt-4 flex flex-col gap-2 border-t border-line pt-3 text-sm">
                  {d.txs.map((t) => (
                    <li key={t.id} className={`flex items-center justify-between gap-2 ${t.reversed ? "text-muted line-through" : ""}`}>
                      <span className="min-w-0">
                        <span className="block">{KIND_LABEL[t.kind] ?? (t.direction === "out" ? "Chi" : "Thu")}</span>
                        <span className="text-xs text-muted">{t.occurredOn.split("-").reverse().join("/")}</span>
                      </span>
                      <span className="flex items-center gap-1">
                        <span className={`tabular-nums ${t.amount < 0 || t.direction === "out" ? "text-danger" : ""}`}>{formatVnd(t.direction === "out" ? -t.amount : t.amount)}</span>
                        {!t.reversed && t.kind !== "reversal" && (
                          <form action={cancelTransactionAction.bind(null, t.id)}>
                            <ConfirmButton message="Huỷ khoản tiền này? Nếu tháng đã khoá sổ, MTK Manager sẽ ghi một khoản đảo vào hôm nay." className="rounded-full px-1.5 text-muted hover:text-danger">
                              ×
                            </ConfirmButton>
                          </form>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
