import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/v2/print-button";
import { bankName } from "@/lib/banks";
import { formatVnd } from "@/lib/money";
import { getSetting } from "@/lib/settings";
import { requireAccess } from "@/lib/v2/access";
import { defaultBank, getInvoice } from "@/lib/v2/finance";

export const metadata: Metadata = { title: "Hoá đơn" };

/** Trang hoá đơn để in hoặc lưu PDF (nền trắng). */
export default async function InvoicePrint({ params }: { params: Promise<{ id: string }> }) {
  await requireAccess({ staff: true });
  const id = Number((await params).id);
  if (!id) notFound();
  const [r, studio, tax, bank] = await Promise.all([getInvoice(id), getSetting("studio"), getSetting("tax"), defaultBank()]);
  if (!r) notFound();
  const { inv } = r;
  const net = inv.amount - inv.vatAmount;
  return (
    <div className="min-h-screen bg-white px-4 py-8 text-zinc-900 print:p-0">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 flex justify-end print:hidden">
          <PrintButton />
        </div>
        <div className="rounded-2xl border border-zinc-200 p-8 print:border-0 print:p-0">
          <header className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-200 pb-6">
            <div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {studio?.logo && <img src={studio.logo} alt="" className="mb-2 h-14 w-auto object-contain" />}
              <p className="text-xl font-bold">{studio?.name || "MTK Fotography"}</p>
              {studio?.address && <p className="text-sm text-zinc-600">{studio.address}</p>}
              {studio?.phone && <p className="text-sm text-zinc-600">ĐT: {studio.phone}</p>}
              {tax?.taxCode && <p className="text-sm text-zinc-600">MST: {tax.taxCode}</p>}
            </div>
            <div className="text-right">
              <p className="text-2xl font-bold tracking-tight">HOÁ ĐƠN</p>
              <p className="font-mono text-sm">{inv.number}</p>
              <p className="text-sm text-zinc-600">Ngày {inv.issuedOn.split("-").reverse().join("/")}</p>
              {inv.status === "void" && <p className="mt-1 font-bold text-red-600">ĐÃ HUỶ</p>}
            </div>
          </header>
          <section className="grid gap-1 py-6 text-sm">
            <p>
              <span className="text-zinc-500">Khách hàng: </span>
              <span className="font-semibold">{r.clientName ?? "—"}</span>
            </p>
            <p>
              <span className="text-zinc-500">Nội dung: </span>
              {r.booking ? `${r.booking.title} (${r.booking.code})` : r.rentalCode ? `Đơn thuê ${r.rentalCode}` : "—"}
            </p>
            <p>
              <span className="text-zinc-500">Khoản: </span>
              {inv.kind === "deposit" ? "Đặt cọc" : "Thanh toán"} · {r.method === "cash" ? "Tiền mặt" : "Chuyển khoản"}
            </p>
          </section>
          <table className="w-full text-sm">
            <tbody>
              {inv.vatRate > 0 && (
                <>
                  <tr className="border-t border-zinc-200">
                    <td className="py-2">Tiền hàng / dịch vụ</td>
                    <td className="py-2 text-right tabular-nums">{formatVnd(net)}</td>
                  </tr>
                  <tr>
                    <td className="py-2">Thuế VAT {inv.vatRate}%</td>
                    <td className="py-2 text-right tabular-nums">{formatVnd(inv.vatAmount)}</td>
                  </tr>
                </>
              )}
              <tr className="border-t-2 border-zinc-900 text-base font-bold">
                <td className="py-3">Tổng cộng</td>
                <td className="py-3 text-right tabular-nums">{formatVnd(inv.amount)}</td>
              </tr>
            </tbody>
          </table>
          {bank && (
            <p className="mt-6 text-xs text-zinc-500">
              Tài khoản nhận tiền: {bankName(bank.bin)} · {bank.accountNo} · {bank.accountName}
            </p>
          )}
          <p className="mt-10 text-center text-sm text-zinc-500">Cảm ơn quý khách đã tin tưởng {studio?.name || "MTK Fotography"}.</p>
        </div>
      </div>
    </div>
  );
}
