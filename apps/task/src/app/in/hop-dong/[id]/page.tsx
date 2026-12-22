import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ContractTerms } from "@/components/v2/contract-terms";
import { PrintButton } from "@/components/v2/print-button";
import { bankName } from "@/lib/banks";
import { contractText } from "@/lib/contract-template";
import { todayYmd } from "@/lib/dates";
import { formatVnd } from "@/lib/money";
import { getSetting } from "@/lib/settings";
import { requireAccess } from "@/lib/v2/access";
import { getBooking } from "@/lib/v2/bookings";
import { defaultBank } from "@/lib/v2/finance";

export const metadata: Metadata = { title: "Hợp đồng" };

const dmy = (ymd: string | null | undefined) => (ymd ? ymd.split("-").reverse().join("/") : "—");

function Clause({ n, title, text }: { n: number; title: string; text: string }) {
  return (
    <section>
      <h2 className="mt-6 mb-2 font-bold">
        Điều {n}. {title}
      </h2>
      <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed">
        {text
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean)
          .map((l, i) => (
            <li key={i}>{l}</li>
          ))}
      </ul>
    </section>
  );
}

/** Hợp đồng dịch vụ chụp ảnh, điền sẵn từ lịch chụp. In hoặc lưu PDF (nền trắng). */
export default async function ContractPrint({ params }: { params: Promise<{ id: string }> }) {
  await requireAccess({ staff: true });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [d, studio, tax, bank, tpl] = await Promise.all([getBooking(id), getSetting("studio"), getSetting("tax"), defaultBank(), getSetting("contract")]);
  if (!d) notFound();
  const b = d.booking;
  const t = contractText(tpl);
  const studioName = studio?.name || "MTK Fotography";
  const contact = d.contacts.find((c) => c.isPrimary) ?? d.contacts[0];
  const deposit = Math.round(d.total / 2 / 1000) * 1000;
  const remaining = Math.max(0, d.total - d.paid);
  const today = todayYmd();

  return (
    <div className="min-h-screen bg-white px-4 py-8 text-zinc-900 print:p-0">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-2 print:hidden">
          <Link href={`/lich-chup/${b.id}`} className="text-sm text-zinc-500 hover:text-zinc-900">
            ← Về lịch chụp
          </Link>
          <div className="flex items-center gap-3">
            <Link href="/cai-dat?section=hop-dong" className="text-sm text-zinc-500 underline hover:text-zinc-900">
              Sửa mẫu chung
            </Link>
            <PrintButton />
          </div>
        </div>

        <article className="rounded-2xl border border-zinc-200 p-6 sm:p-10 print:border-0 print:p-0">
          <header className="text-center">
            <p className="text-sm font-semibold">CỘNG HOÀ XÃ HỘI CHỦ NGHĨA VIỆT NAM</p>
            <p className="text-sm">Độc lập – Tự do – Hạnh phúc</p>
            <p className="mx-auto mt-1 w-40 border-b border-zinc-400" />
            <h1 className="mt-6 text-2xl font-bold tracking-tight">HỢP ĐỒNG DỊCH VỤ CHỤP ẢNH</h1>
            <p className="mt-1 font-mono text-sm">Số: {b.code}</p>
            <p className="text-sm text-zinc-600">Ngày lập: {dmy(today)}</p>
          </header>

          <section className="mt-8 grid gap-6 text-sm sm:grid-cols-2">
            <div>
              <p className="mb-1 font-bold">BÊN A (Bên cung cấp dịch vụ)</p>
              <p className="font-semibold">{studioName}</p>
              {studio?.address && <p>Địa chỉ: {studio.address}</p>}
              {studio?.phone && <p>Điện thoại: {studio.phone}</p>}
              {tax?.taxCode && <p>MST: {tax.taxCode}</p>}
            </div>
            <div>
              <p className="mb-1 font-bold">BÊN B (Khách hàng)</p>
              <p className="font-semibold">{d.client?.name ?? "………………………………"}</p>
              <p>Điện thoại: {contact?.phone ?? "………………"}</p>
              {contact?.email && <p>Email: {contact.email}</p>}
              <p>Địa chỉ / CCCD: ………………………………</p>
            </div>
          </section>

          <p className="mt-6 text-sm">Hai bên thống nhất ký hợp đồng dịch vụ chụp ảnh với các điều khoản sau:</p>

          <section>
            <h2 className="mt-6 mb-2 font-bold">Điều 1. Nội dung dịch vụ</h2>
            <p className="text-sm">
              Dịch vụ: <span className="font-semibold">{b.title}</span>
              {(d.pkg?.name ?? b.packageName) && (
                <>
                  {" "}
                  · Gói: <span className="font-semibold">{d.pkg?.name ?? b.packageName}</span>
                </>
              )}
            </p>
            {d.pkg?.description && <p className="mt-1 text-sm whitespace-pre-line text-zinc-700">{d.pkg.description}</p>}
            <table className="mt-3 w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-zinc-300 text-left">
                  <th className="py-1.5 pr-2 font-semibold">Buổi</th>
                  <th className="py-1.5 pr-2 font-semibold">Ngày</th>
                  <th className="py-1.5 pr-2 font-semibold">Giờ</th>
                  <th className="py-1.5 font-semibold">Địa điểm</th>
                </tr>
              </thead>
              <tbody>
                {d.sessions.map((s, i) => (
                  <tr key={s.id} className="border-b border-zinc-200 align-top">
                    <td className="py-1.5 pr-2">{i + 1}</td>
                    <td className="py-1.5 pr-2 whitespace-nowrap">{dmy(s.dueDate)}</td>
                    <td className="py-1.5 pr-2 whitespace-nowrap">{s.dueTime ? `${s.dueTime}${s.endTime ? `–${s.endTime}` : ""}` : "—"}</td>
                    <td className="py-1.5">
                      {[s.address, s.brideAddress && `Nhà cô dâu: ${s.brideAddress}`, s.groomAddress && `Nhà chú rể: ${s.groomAddress}`].filter(Boolean).join(" · ") || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section>
            <h2 className="mt-6 mb-2 font-bold">Điều 2. Giá trị hợp đồng và thanh toán</h2>
            <table className="w-full text-sm">
              <tbody>
                <tr className="border-b border-zinc-200">
                  <td className="py-1.5">{d.pkg?.name ?? b.packageName ?? "Buổi chụp"}</td>
                  <td className="py-1.5 text-right tabular-nums">{formatVnd(b.price)}</td>
                </tr>
                {d.extras.map((e) => (
                  <tr key={e.id} className="border-b border-zinc-200">
                    <td className="py-1.5">
                      {e.name}
                      {e.qty > 1 ? ` × ${e.qty}` : ""}
                    </td>
                    <td className="py-1.5 text-right tabular-nums">{formatVnd(e.price * e.qty)}</td>
                  </tr>
                ))}
                <tr className="border-t-2 border-zinc-900 font-bold">
                  <td className="py-2">Tổng giá trị hợp đồng</td>
                  <td className="py-2 text-right tabular-nums">{formatVnd(d.total)}</td>
                </tr>
                <tr>
                  <td className="py-1">Đặt cọc 50%</td>
                  <td className="py-1 text-right tabular-nums">{formatVnd(deposit)}</td>
                </tr>
                {d.paid > 0 && (
                  <>
                    <tr>
                      <td className="py-1">Bên B đã thanh toán</td>
                      <td className="py-1 text-right tabular-nums">{formatVnd(d.paid)}</td>
                    </tr>
                    <tr>
                      <td className="py-1">Còn lại</td>
                      <td className="py-1 text-right tabular-nums">{formatVnd(remaining)}</td>
                    </tr>
                  </>
                )}
              </tbody>
            </table>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm leading-relaxed">
              {t.payment
                .split("\n")
                .map((l) => l.trim())
                .filter(Boolean)
                .map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
            </ul>
            {bank && (
              <p className="mt-2 text-sm">
                Tài khoản Bên A: <span className="font-semibold">{bankName(bank.bin)}</span> · {bank.accountNo} · {bank.accountName}
              </p>
            )}
          </section>

          <Clause n={3} title="Thời gian giao sản phẩm" text={t.delivery} />
          <Clause n={4} title="Đổi lịch, huỷ hợp đồng" text={t.reschedule} />
          <Clause n={5} title="Quyền sử dụng hình ảnh" text={t.imageRights} />
          <ContractTerms bookingId={b.id} initial={b.contractTerms ?? ""} />

          <p className="mt-6 text-sm leading-relaxed">
            Hợp đồng có hiệu lực từ ngày ký, được lập thành 02 bản, mỗi bên giữ 01 bản có giá trị như nhau. Hai bên cam kết thực hiện đúng các điều khoản đã thoả thuận.
          </p>

          <section className="mt-10 grid grid-cols-2 gap-6 text-center text-sm break-inside-avoid">
            <div>
              <p className="font-bold">ĐẠI DIỆN BÊN A</p>
              <p className="text-xs text-zinc-500">(Ký, ghi rõ họ tên)</p>
              <div className="h-24" />
              <p className="font-semibold">{studioName}</p>
            </div>
            <div>
              <p className="font-bold">ĐẠI DIỆN BÊN B</p>
              <p className="text-xs text-zinc-500">(Ký, ghi rõ họ tên)</p>
              <div className="h-24" />
              <p className="font-semibold">{d.client?.name ?? ""}</p>
            </div>
          </section>
        </article>
      </div>
    </div>
  );
}
