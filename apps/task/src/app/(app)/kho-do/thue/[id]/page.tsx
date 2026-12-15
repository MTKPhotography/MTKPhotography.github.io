import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { rentalMoneyAction, setRentalStatusAction } from "@/app/stock-actions";
import { cancelTransactionAction } from "@/app/v2-actions";
import { ConfirmButton } from "@/components/confirm-button";
import { MoneyField } from "@/components/v2/money-field";
import { formatVnd } from "@/lib/money";
import { requireAccess } from "@/lib/v2/access";
import { fmtVn, getRental, RENTAL_STATUS_LABEL } from "@/lib/v2/stock";

export const metadata: Metadata = { title: "Đơn thuê" };

function MoneyForm({ rid, what, label, amount }: { rid: number; what: string; label: string; amount: number }) {
  return (
    <form action={rentalMoneyAction} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="id" value={rid} />
      <input type="hidden" name="what" value={what} />
      <label className="min-w-36 flex-1">
        <span className="label">{label}</span>
        <MoneyField key={`${what}-${amount}`} name="amount" defaultValue={amount} />
      </label>
      <select name="method" className="field w-auto" aria-label="Hình thức">
        <option value="transfer">Chuyển khoản</option>
        <option value="cash">Tiền mặt</option>
      </select>
      <button className="btn btn-ghost">Ghi</button>
    </form>
  );
}

export default async function RentalPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAccess({ staff: true });
  const id = Number((await params).id);
  const d = id ? await getRental(id) : null;
  if (!d) notFound();
  const { r } = d;
  const left = Math.max(0, r.price - d.money.paid);
  const depositLeft = Math.max(0, r.deposit - d.money.held);
  const next: Record<string, [string, "out" | "returned"] | null> = { booked: ["Đã giao đồ cho khách", "out"], out: ["Khách đã trả đồ", "returned"], returned: null, cancelled: null };
  const step = next[r.status];
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/kho-do?section=don" className="text-sm text-muted hover:text-ink">
        ← Đơn thuê
      </Link>
      <div className="mt-1 mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[1.6rem] font-bold tracking-tight">{d.clientName ?? "Khách lẻ"}</h1>
          <p className="text-sm text-muted">
            <span className="font-mono">{r.code}</span> · {RENTAL_STATUS_LABEL[r.status]}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {r.status !== "cancelled" && r.status !== "returned" && (
            <Link href={`/kho-do/thue/${r.id}/sua`} className="btn btn-ghost">
              Sửa
            </Link>
          )}
          {step && (
            <form action={setRentalStatusAction.bind(null, r.id, step[1])}>
              <button className="btn btn-primary">{step[0]}</button>
            </form>
          )}
          {r.status === "booked" && (
            <form action={setRentalStatusAction.bind(null, r.id, "cancelled")}>
              <ConfirmButton message="Huỷ đơn thuê? Đồ được nhả ra cho khách khác." className="btn btn-ghost">
                Huỷ đơn
              </ConfirmButton>
            </form>
          )}
        </div>
      </div>

      <ol className="mb-5 grid grid-cols-4 gap-1 text-center text-xs">
        {[
          ["Giữ đồ", true],
          ["Giao đồ", r.status === "out" || r.status === "returned"],
          ["Nhận lại", r.status === "returned"],
          ["Hoàn cọc", Boolean(r.depositReturnedAt) || (r.status === "returned" && r.deposit === 0)],
        ].map(([l, on]) => (
          <li key={l as string} className={`rounded-lg py-2 ${on ? "bg-accent/15 font-semibold text-accent" : "bg-bg-alt text-muted"}`}>
            {l as string}
          </li>
        ))}
      </ol>

      <section className="card mb-5 p-4 text-sm sm:p-5">
        <p>
          <span className="text-muted">Nhận đồ:</span> {fmtVn(r.pickupAt)}
        </p>
        <p>
          <span className="text-muted">Trả đồ:</span> {fmtVn(r.returnAt)}
        </p>
        <ul className="mt-3 divide-y divide-line border-t border-line">
          {d.lines.map((l) => (
            <li key={l.id} className="flex justify-between py-2">
              <span>
                {l.name}
                {l.code && <span className="text-muted"> · {l.code}</span>}
              </span>
              <span>×{l.qty}</span>
            </li>
          ))}
        </ul>
        {r.note && <p className="mt-3 whitespace-pre-line rounded-xl bg-bg-alt p-3">{r.note}</p>}
      </section>

      <section className="card flex flex-col gap-4 p-4 sm:p-5">
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-xl bg-bg-alt p-3">
            <p className="text-xs text-muted">Tiền thuê</p>
            <p className="font-bold tabular-nums">
              {formatVnd(d.money.paid)} / {formatVnd(r.price)}
            </p>
          </div>
          <div className="rounded-xl bg-bg-alt p-3">
            <p className="text-xs text-muted">Cọc đang giữ</p>
            <p className="font-bold tabular-nums">
              {formatVnd(d.money.held)}
              {r.deposit > 0 && <span className="font-normal text-muted"> / {formatVnd(r.deposit)}</span>}
            </p>
          </div>
        </div>
        {r.status !== "cancelled" && (
          <>
            {left > 0 && <MoneyForm rid={r.id} what="rent" label="Thu tiền thuê (vào Đã thu, có hoá đơn)" amount={left} />}
            {depositLeft > 0 && r.status !== "returned" && <MoneyForm rid={r.id} what="deposit" label="Nhận cọc giữ đồ" amount={depositLeft} />}
            {d.money.held > 0 && <MoneyForm rid={r.id} what="refund" label="Hoàn cọc cho khách" amount={d.money.held} />}
          </>
        )}
        {d.txs.length > 0 && (
          <ul className="flex flex-col gap-1.5 border-t border-line pt-3 text-sm">
            {d.txs.map((t) => (
              <li key={t.id} className={`flex items-center justify-between gap-2 ${t.reversed ? "text-muted line-through" : ""}`}>
                <span>
                  {t.note ?? (t.source === "deposit_hold" ? "Cọc" : "Tiền thuê")}
                  <span className="ml-2 text-xs text-muted">{t.occurredOn.split("-").reverse().join("/")}</span>
                </span>
                <span className="flex items-center gap-1">
                  <span className={`tabular-nums ${t.direction === "out" || t.amount < 0 ? "text-danger" : ""}`}>{formatVnd(t.direction === "out" ? -t.amount : t.amount)}</span>
                  {!t.reversed && t.kind !== "reversal" && (
                    <form action={cancelTransactionAction.bind(null, t.id)}>
                      <ConfirmButton message="Huỷ khoản này?" className="rounded-full px-1.5 text-muted hover:text-danger">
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
    </div>
  );
}
