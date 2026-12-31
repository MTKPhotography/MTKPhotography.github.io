import Link from "next/link";
import { asc } from "drizzle-orm";
import { getDb } from "@/db";
import { people } from "@/db/schema";
import { cancelTransactionAction } from "@/app/v2-actions";
import {
  addBankAction,
  addExpenseAction,
  addPayrollAction,
  deleteBankAction,
  deletePayrollAction,
  generateSalaryAction,
  lockBooksAction,
  payPayrollAction,
  savePersonAction,
  saveTaxAction,
  setDefaultBankAction,
  setPersonActiveAction,
  unpayPayrollAction,
} from "@/app/finance-v2-actions";
import { AutoSubmitForm } from "@/components/auto-submit-form";
import { ConfirmButton } from "@/components/confirm-button";
import { MoneyField } from "@/components/v2/money-field";
import { Avatar, Empty, Stat } from "@/components/ui/kit";
import { addMonths } from "@/lib/dashboard";
import { BANKS, bankName } from "@/lib/banks";
import { friendlyDate, MONTH_NAMES, todayYmd, weekdayLong } from "@/lib/dates";
import { formatVnd } from "@/lib/money";
import { getSetting } from "@/lib/settings";
import { normalize } from "@/lib/text";
import { financeOverview, getBanks, KIND_LABEL, listInvoices, listTransactions, payrollMonth, rulesFor, SOURCE_LABEL } from "@/lib/v2/finance";
import { lockedThrough } from "@/lib/v2/ledger";

type SP = Record<string, string | undefined>;
export const monthLabel = (ym: string) => `${MONTH_NAMES[Number(ym.slice(5)) - 1]}/${ym.slice(0, 4)}`;
const short = (n: number) => {
  const a = Math.abs(n);
  const f = (x: number) => (Math.round(x * 10) / 10).toLocaleString("vi-VN");
  return a >= 1e9 ? `${f(n / 1e9)} tỷ` : a >= 1e6 ? `${f(n / 1e6)}tr` : a >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n);
};

/** Chọn tháng: ‹ Tháng 12/2026 › giữ các tham số khác. */
export function MonthNav({ ym, base, sp }: { ym: string; base: string; sp: SP }) {
  const link = (m: string) => {
    const p = new URLSearchParams(Object.entries(sp).filter(([k, v]) => v && k !== "thang") as [string, string][]);
    p.set("thang", m);
    return `${base}?${p}`;
  };
  const cur = todayYmd().slice(0, 7);
  return (
    <div className="flex items-center gap-1 rounded-xl border border-line p-0.5 text-sm">
      <Link href={link(addMonths(ym, -1))} className="rounded-lg px-2.5 py-1.5 hover:bg-bg-alt" aria-label="Tháng trước">
        ‹
      </Link>
      <span className="min-w-28 px-1 text-center font-semibold">{monthLabel(ym)}</span>
      <Link href={link(addMonths(ym, 1))} className="rounded-lg px-2.5 py-1.5 hover:bg-bg-alt" aria-label="Tháng sau">
        ›
      </Link>
      {ym !== cur && (
        <Link href={link(cur)} className="rounded-lg px-2 py-1.5 text-muted hover:bg-bg-alt hover:text-ink">
          Tháng này
        </Link>
      )}
    </div>
  );
}

// ======================= Tổng quan =======================

export async function OverviewSection({ ym, sp }: { ym: string; sp: SP }) {
  const [o, txs, locked] = await Promise.all([financeOverview(ym), listTransactions(ym, { dir: sp.loai, source: sp.nguon, q: sp.q }), lockedThrough()]);
  const max = Math.max(1, ...o.chart.flatMap((c) => [c.in, c.out]));
  const today = todayYmd();
  const lockable: string[] = [];
  for (let m = addMonths(today.slice(0, 7), -1), i = 0; i < 24 && (!locked || m > locked); m = addMonths(m, -1), i++) lockable.push(m);

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat
          label="Đã thu"
          tone="ok"
          value={formatVnd(o.cashIn)}
          hint={
            <>
              Lịch chụp {formatVnd(o.inBooking)} · Đơn thuê {formatVnd(o.inRental)}
              {o.inOther ? ` · Khác ${formatVnd(o.inOther)}` : ""}
            </>
          }
        />
        <Stat
          label="Đã chi"
          tone="danger"
          value={formatVnd(o.cashOut)}
          hint={
            <>
              Chi phí {formatVnd(o.outExpense)} · Lương {formatVnd(o.outPayroll)} · Dịch vụ thêm {formatVnd(o.outAddon)}
            </>
          }
        />
        <Stat label="Thu nhập ròng" tone={o.net >= 0 ? "accent" : "danger"} value={formatVnd(o.net)} hint={o.held ? `Đang giữ cọc đồ thuê ${formatVnd(o.held)} (không tính vào thu)` : "Đã thu trừ Đã chi"} />
      </div>

      <section className="card p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">Còn phải thu · {formatVnd(o.receivable.total)}</h2>
          <span className="text-xs text-muted">Kỳ tính theo ngày chụp cuối của lịch chụp</span>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["Quá hạn", o.receivable.overdue, "text-danger"],
            ["Trước kỳ", o.receivable.before, ""],
            ["Kỳ này", o.receivable.current, "text-accent"],
            ["Sau kỳ / chưa có ngày", o.receivable.after, ""],
          ].map(([label, v, c]) => {
            const x = v as { n: number; amount: number };
            return (
              <div key={label as string} className="rounded-xl bg-bg-alt p-3">
                <p className="text-xs text-muted">{label as string}</p>
                <p className={`mt-1 font-bold tabular-nums ${c}`}>{formatVnd(x.amount)}</p>
                <p className="text-xs text-muted">{x.n} lịch chụp</p>
              </div>
            );
          })}
        </div>
        {o.receivable.list.length > 0 && (
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer text-muted">Xem {o.receivable.list.length} lịch chụp còn nợ</summary>
            <ul className="mt-2 divide-y divide-line">
              {o.receivable.list.map((r) => (
                <li key={r.id}>
                  <Link href={`/lich-chup/${r.id}`} className="flex items-center justify-between gap-2 py-2 hover:text-accent">
                    <span className="min-w-0">
                      <span className="block truncate">{r.title}</span>
                      <span className={`text-xs ${r.due && r.due < today ? "text-danger" : "text-muted"}`}>
                        {r.clientName ?? "—"} · {r.due ? friendlyDate(r.due) : "Chưa có ngày"}
                      </span>
                    </span>
                    <span className="shrink-0 tabular-nums">{formatVnd(r.left)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <section className="card p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">12 tháng gần nhất</h2>
          <span className="flex gap-3 text-xs text-muted">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-cash-in" /> Thu
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-cash-out" /> Chi
            </span>
          </span>
        </div>
        <div className="flex h-44 items-end gap-1 sm:gap-2">
          {o.chart.map((c) => (
            <Link key={c.ym} href={`/tai-chinh?thang=${c.ym}`} className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${monthLabel(c.ym)}: thu ${formatVnd(c.in)}, chi ${formatVnd(c.out)}`}>
              <span className="hidden text-[0.6rem] text-muted tabular-nums group-hover:block">{short(c.in - c.out)}</span>
              <span className="flex w-full flex-1 items-end justify-center gap-0.5">
                <span className="w-1/2 max-w-4 rounded-t bg-cash-in" style={{ height: `${(c.in / max) * 100}%` }} />
                <span className="w-1/2 max-w-4 rounded-t bg-cash-out" style={{ height: `${(c.out / max) * 100}%` }} />
              </span>
              <span className={`text-[0.65rem] ${c.ym === ym ? "font-bold text-accent" : "text-muted"}`}>T{Number(c.ym.slice(5))}</span>
            </Link>
          ))}
        </div>
      </section>

      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Giao dịch {monthLabel(ym)}</h2>
          <details className="relative">
            <summary className="btn btn-primary cursor-pointer list-none">+ Thêm chi phí</summary>
            <form action={addExpenseAction} className="card absolute right-0 z-20 mt-2 flex w-80 max-w-[90vw] flex-col gap-3 p-4 shadow-2xl">
              <label>
                <span className="label">Số tiền</span>
                <MoneyField name="amount" />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label>
                  <span className="label">Ngày</span>
                  <input type="date" name="date" className="field" defaultValue={today} required />
                </label>
                <label>
                  <span className="label">Loại</span>
                  <select name="source" className="field">
                    <option value="expense">Chi phí</option>
                    <option value="addon">Dịch vụ thêm</option>
                  </select>
                </label>
              </div>
              <label>
                <span className="label">Nhóm</span>
                <input name="category" className="field" placeholder="Thuê xe, in ảnh, quảng cáo…" maxLength={60} />
              </label>
              <label>
                <span className="label">Ghi chú</span>
                <input name="note" className="field" maxLength={300} />
              </label>
              <button className="btn btn-primary">Lưu chi phí</button>
            </form>
          </details>
        </div>
        <AutoSubmitForm action="/tai-chinh" className="mb-3 grid grid-cols-2 gap-2 md:flex">
          <input type="hidden" name="thang" value={ym} />
          <select name="loai" aria-label="Thu hay chi" defaultValue={sp.loai ?? ""} className="field md:w-auto">
            <option value="">Thu và chi</option>
            <option value="in">Chỉ khoản thu</option>
            <option value="out">Chỉ khoản chi</option>
          </select>
          <select name="nguon" aria-label="Nguồn tiền" defaultValue={sp.nguon ?? ""} className="field md:w-auto">
            <option value="">Mọi nguồn</option>
            {Object.entries(SOURCE_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <input name="q" defaultValue={sp.q ?? ""} aria-label="Tìm giao dịch" placeholder="Tìm ghi chú, khách, lịch chụp" className="field col-span-2 md:max-w-xs md:flex-1" />
        </AutoSubmitForm>
        {txs.length === 0 ? (
          <Empty title="Chưa có giao dịch trong tháng">Khoản thu được ghi khi bạn đánh dấu cọc / thanh toán ở lịch chụp hoặc kéo thẻ sang Đã giao. Khoản chi gồm chi phí và lương đã trả.</Empty>
        ) : (
          <>
            <TxList rows={txs} />
            <div className="card hidden overflow-x-auto md:block">
              <table className="w-full min-w-[40rem] text-sm">
                <thead className="text-left text-xs text-muted">
                  <tr className="border-b border-line">
                    <th className="px-4 py-3 font-medium">Ngày</th>
                    <th className="px-4 py-3 font-medium">Loại</th>
                    <th className="px-4 py-3 font-medium">Nội dung</th>
                    <th className="px-4 py-3 text-right font-medium">Số tiền</th>
                    <th className="w-8" />
                  </tr>
                </thead>
                <tbody>
                  {txs.map((r) => (
                    <tr key={r.t.id} className={`border-b border-line last:border-0 ${r.t.reversed ? "text-muted line-through" : ""}`}>
                      <td className="px-4 py-2.5 whitespace-nowrap tabular-nums">{dayMonth(r.t.occurredOn)}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        {SOURCE_LABEL[r.t.source] ?? r.t.source}
                        <span className="block text-xs text-muted">{KIND_LABEL[r.t.kind] ?? ""}</span>
                      </td>
                      <td className="px-4 py-2.5">
                        <TxTitle r={r} />
                        <span className="block text-xs text-muted">{txDetails(r).join(" · ")}</span>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <TxAmount r={r} />
                      </td>
                      <td className="pr-2">
                        <TxCancel r={r} className="px-1.5" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <section className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="text-sm">
          <h2 className="font-semibold">Khoá sổ</h2>
          <p className="text-muted">
            {locked ? `Đã khoá đến hết ${monthLabel(locked)}. ` : "Chưa khoá tháng nào. "}
            Tháng đã khoá không sửa / xoá được khoản tiền; ghi nhầm thì MTK Manager ghi khoản đảo vào hôm nay. Không mở khoá lại được.
          </p>
        </div>
        {lockable.length > 0 && (
          <form action={lockBooksAction} className="flex shrink-0 gap-2">
            <select name="ym" className="field w-auto" defaultValue={lockable[0]}>
              {lockable.map((m) => (
                <option key={m} value={m}>
                  Đến hết {monthLabel(m)}
                </option>
              ))}
            </select>
            <ConfirmButton message="Khoá sổ? Sau khi khoá không mở lại được." className="btn btn-ghost">
              Khoá sổ
            </ConfirmButton>
          </form>
        )}
      </section>
    </div>
  );
}

// ======================= Hoá đơn =======================

export async function InvoicesSection({ ym, sp, base }: { ym: string; sp: SP; base: string }) {
  const rows = await listInvoices(ym, sp.q);
  const live = rows.filter((r) => r.inv.status === "issued");
  const total = live.reduce((s, r) => s + r.inv.amount, 0);
  const vat = live.reduce((s, r) => s + r.inv.vatAmount, 0);
  return (
    <div>
      <AutoSubmitForm action={base} className="mb-3 flex flex-wrap gap-2">
        <input type="hidden" name="thang" value={ym} />
        <input type="hidden" name="section" value="hoa-don" />
        <input name="q" defaultValue={sp.q ?? ""} placeholder="Tìm số hoá đơn, khách" className="field max-w-xs flex-1" />
      </AutoSubmitForm>
      <p className="mb-3 text-sm text-muted">
        {live.length} hoá đơn · Tổng {formatVnd(total)}
        {vat > 0 && ` · VAT ${formatVnd(vat)}`}
      </p>
      {rows.length === 0 ? (
        <Empty title="Chưa có hoá đơn trong tháng">Mỗi khoản thu của lịch chụp / đơn thuê được MTK Manager tự lập hoá đơn, đánh số HD-YYMM-xxxx.</Empty>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[40rem] text-sm">
            <thead className="text-left text-xs text-muted">
              <tr className="border-b border-line">
                <th className="px-4 py-3 font-medium">Số</th>
                <th className="px-4 py-3 font-medium">Ngày</th>
                <th className="px-4 py-3 font-medium">Khách / lịch chụp</th>
                <th className="px-4 py-3 text-right font-medium">Số tiền</th>
                <th className="px-4 py-3 text-right font-medium">VAT</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ inv, bookingTitle, clientName, rentalCode }) => (
                <tr key={inv.id} className={`border-b border-line last:border-0 ${inv.status === "void" ? "text-muted line-through" : ""}`}>
                  <td className="px-4 py-2.5 font-mono whitespace-nowrap">
                    <Link href={`/in/hoa-don/${inv.id}`} target="_blank" className="hover:underline">
                      {inv.number}
                    </Link>
                    {inv.status === "void" && <span className="ml-1 text-xs">(huỷ)</span>}
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap tabular-nums">{inv.issuedOn.split("-").reverse().join("/")}</td>
                  <td className="px-4 py-2.5">
                    {clientName ?? "—"}
                    <span className="block text-xs text-muted">
                      {bookingTitle ?? (rentalCode ? `Đơn thuê ${rentalCode}` : "")}
                      {inv.kind === "deposit" ? " · Đặt cọc" : ""}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{formatVnd(inv.amount)}</td>
                  <td className="px-4 py-2.5 text-right text-muted tabular-nums">{inv.vatRate ? `${formatVnd(inv.vatAmount)} (${inv.vatRate}%)` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ======================= Thanh toán =======================

export async function PaymentSettingsSection() {
  const [banks, tax] = await Promise.all([getBanks(), getSetting("tax")]);
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="card p-4 sm:p-5">
        <h2 className="font-semibold">Tài khoản nhận tiền (VietQR)</h2>
        <p className="mb-3 text-sm text-muted">Tài khoản mặc định dùng để tạo mã VietQR gửi khách ở trang lịch chụp.</p>
        <ul className="mb-4 flex flex-col gap-2">
          {banks.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-bg-alt p-3 text-sm">
              <span>
                <span className="font-medium">{bankName(b.bin)}</span> · <span className="font-mono">{b.accountNo}</span>
                <span className="block text-xs text-muted">{b.accountName}</span>
              </span>
              <span className="flex items-center gap-1">
                {b.isDefault ? (
                  <span className="chip bg-ok-bg text-ok">Mặc định</span>
                ) : (
                  <form action={setDefaultBankAction.bind(null, b.id)}>
                    <button className="btn btn-ghost btn-sm">Đặt mặc định</button>
                  </form>
                )}
                {b.id !== "cu" && (
                  <form action={deleteBankAction.bind(null, b.id)}>
                    <ConfirmButton message="Xoá tài khoản này?" className="rounded-full px-2 text-muted hover:text-danger">
                      ×
                    </ConfirmButton>
                  </form>
                )}
              </span>
            </li>
          ))}
          {banks.length === 0 && <li className="text-sm text-muted">Chưa có tài khoản.</li>}
        </ul>
        <form action={addBankAction} className="grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
          <label className="sm:col-span-2">
            <span className="label">Ngân hàng</span>
            <select name="bin" className="field" required defaultValue="">
              <option value="" disabled>
                Chọn ngân hàng
              </option>
              {BANKS.map((b) => (
                <option key={b.bin} value={b.bin}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="label">Số tài khoản</span>
            <input name="accountNo" className="field" inputMode="numeric" required maxLength={30} />
          </label>
          <label>
            <span className="label">Tên chủ tài khoản</span>
            <input name="accountName" className="field uppercase" required maxLength={80} />
          </label>
          <button className="btn btn-ghost sm:col-span-2">+ Thêm tài khoản</button>
        </form>
      </section>

      <section className="card p-4 sm:p-5">
        <h2 className="font-semibold">Thuế VAT</h2>
        <p className="mb-3 text-sm text-muted">Áp dụng cho hoá đơn tự lập từ lúc lưu trở đi. Để 0 nếu studio không tính VAT.</p>
        <form action={saveTaxAction} className="flex flex-col gap-3">
          <label>
            <span className="label">Thuế suất (%)</span>
            <input name="rate" type="number" min={0} max={20} defaultValue={tax?.rate ?? 0} className="field w-32" />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="included" defaultChecked={tax?.included ?? true} />
            Giá bán đã gồm VAT
          </label>
          <label>
            <span className="label">Mã số thuế (in trên hoá đơn)</span>
            <input name="taxCode" defaultValue={tax?.taxCode ?? ""} className="field" maxLength={20} />
          </label>
          <button className="btn btn-primary self-start">Lưu</button>
        </form>
      </section>
    </div>
  );
}

// ======================= Bảng lương =======================

export async function PayrollSection({ ym, personId, staff }: { ym: string; personId?: number; staff: boolean }) {
  const db = await getDb();
  const [{ rows, older }, list] = await Promise.all([payrollMonth(ym, personId), db.select().from(people).orderBy(asc(people.name))]);
  const ids = [...new Set([...rows.map((r) => r.p.personId), ...older.map((o) => o.personId)])];
  const groups = ids.map((id) => ({ person: list.find((p) => p.id === id) ?? null, id, rows: rows.filter((r) => r.p.personId === id), older: older.find((o) => o.personId === id)?.total ?? 0 }));
  const total = rows.reduce((s, r) => s + r.p.amount, 0);
  const unpaid = rows.filter((r) => r.p.status === "unpaid").reduce((s, r) => s + r.p.amount, 0);
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat label={`Lương ${monthLabel(ym)}`} value={formatVnd(total)} />
        <Stat label="Chưa trả" value={formatVnd(unpaid)} tone={unpaid ? "warn" : "ok"} />
        <Stat label="Nợ các tháng trước" value={formatVnd(older.reduce((s, o) => s + o.total, 0))} tone={older.length ? "danger" : undefined} />
      </div>
      {staff && (
        <div className="flex flex-wrap gap-2">
          <form action={generateSalaryAction}>
            <input type="hidden" name="month" value={ym} />
            <button className="btn btn-ghost">Tạo lương cứng & hoa hồng {monthLabel(ym)}</button>
          </form>
          <details className="relative">
            <summary className="btn btn-ghost cursor-pointer list-none">+ Thêm khoản lương</summary>
            <form action={addPayrollAction} className="card absolute z-20 mt-2 flex w-80 max-w-[90vw] flex-col gap-3 p-4 shadow-2xl">
              <input type="hidden" name="month" value={ym} />
              <label>
                <span className="label">Người nhận</span>
                <select name="personId" className="field" required>
                  {list
                    .filter((p) => p.active)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                <span className="label">Nội dung</span>
                <input name="description" className="field" required maxLength={200} placeholder="Thưởng, phụ cấp, chỉnh ảnh…" />
              </label>
              <label>
                <span className="label">Số tiền</span>
                <MoneyField name="amount" />
              </label>
              <button className="btn btn-primary">Thêm</button>
            </form>
          </details>
        </div>
      )}
      {groups.length === 0 ? (
        <Empty title="Chưa có khoản lương trong tháng">Lương buổi chụp tự có khi lịch chụp sang cột Đã chụp (có người phụ trách và tiền công). Lương cứng / hoa hồng tạo bằng nút ở trên theo mức lương trong Nhân sự.</Empty>
      ) : (
        groups.map((g) => {
          const sum = g.rows.reduce((s, r) => s + r.p.amount, 0);
          const left = g.rows.filter((r) => r.p.status === "unpaid").reduce((s, r) => s + r.p.amount, 0);
          return (
            <section key={g.id ?? "none"} className="card overflow-hidden">
              <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
                <span className="flex items-center gap-2 font-semibold">
                  <Avatar name={g.person?.name ?? "?"} color={g.person?.color} />
                  {g.person?.name ?? "Chưa gán người"}
                </span>
                <span className="text-sm text-muted">
                  {formatVnd(sum)}
                  {left > 0 && <span className="text-warn"> · chưa trả {formatVnd(left)}</span>}
                  {g.older > 0 && <span className="text-danger"> · nợ tháng trước {formatVnd(g.older)}</span>}
                </span>
              </header>
              <ul className="divide-y divide-line text-sm">
                {g.rows.map(({ p, bookingTitle }) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                    <span className="min-w-0">
                      {p.description}
                      {p.bookingId && (
                        <Link href={`/lich-chup/${p.bookingId}`} className="block text-xs text-muted hover:underline">
                          {bookingTitle}
                        </Link>
                      )}
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="tabular-nums">{formatVnd(p.amount)}</span>
                      {p.status === "paid" ? <span className="chip bg-ok-bg text-ok">Đã trả</span> : <span className="chip bg-warn-bg text-warn">Chưa trả</span>}
                      {staff &&
                        (p.status === "paid" ? (
                          <form action={unpayPayrollAction.bind(null, p.id)}>
                            <ConfirmButton message="Chuyển khoản lương này về chưa trả? Khoản chi lương sẽ được huỷ (hoặc đảo nếu tháng đã khoá)." className="btn btn-ghost btn-sm">
                              Bỏ
                            </ConfirmButton>
                          </form>
                        ) : (
                          <>
                            <form action={payPayrollAction.bind(null, p.id)}>
                              <button className="btn btn-primary btn-sm">Trả</button>
                            </form>
                            <form action={deletePayrollAction.bind(null, p.id)}>
                              <ConfirmButton message="Xoá khoản lương chưa trả này?" className="rounded-full px-1.5 text-muted hover:text-danger">
                                ×
                              </ConfirmButton>
                            </form>
                          </>
                        ))}
                    </span>
                  </li>
                ))}
                {g.rows.length === 0 && <li className="px-4 py-2.5 text-muted">Không có khoản trong tháng này.</li>}
              </ul>
            </section>
          );
        })
      )}
    </div>
  );
}

// ======================= Nhân sự =======================

const PERSON_COLORS = ["#d6b27a", "#8b5cf6", "#10b981", "#f97316", "#3b82f6", "#ec4899", "#14b8a6", "#eab308"];

function PersonForm({ p, rule }: { p?: typeof people.$inferSelect; rule?: { baseMonthly: number; perShoot: number; commissionPct: number } }) {
  return (
    <form action={savePersonAction} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="id" value={p?.id ?? ""} />
      <label>
        <span className="label">Tên *</span>
        <input name="name" className="field" defaultValue={p?.name ?? ""} required maxLength={80} />
      </label>
      <label>
        <span className="label">Vai trò</span>
        <input name="role" className="field" defaultValue={p?.role ?? ""} maxLength={60} placeholder="Photographer, makeup, quay phim…" />
      </label>
      <label>
        <span className="label">Số điện thoại</span>
        <input name="phone" className="field" inputMode="tel" defaultValue={p?.phone ?? ""} maxLength={30} />
      </label>
      <label>
        <span className="label">Loại</span>
        <select name="internal" className="field" defaultValue={p && !p.internal ? "out" : "in"}>
          <option value="in">Thành viên nội bộ</option>
          <option value="out">Người ngoài studio (cộng tác)</option>
        </select>
      </label>
      <label>
        <span className="label">Lương cứng / tháng</span>
        <MoneyField name="baseMonthly" defaultValue={rule?.baseMonthly ?? 0} />
      </label>
      <label>
        <span className="label">Tiền công mỗi buổi chụp</span>
        <MoneyField name="perShoot" defaultValue={rule?.perShoot ?? 0} />
      </label>
      <label>
        <span className="label">Hoa hồng (% giá lịch chụp phụ trách)</span>
        <input name="commissionPct" type="number" min={0} max={100} className="field" defaultValue={rule?.commissionPct ?? 0} />
      </label>
      <fieldset>
        <span className="label">Màu</span>
        <div className="flex flex-wrap gap-2">
          {PERSON_COLORS.map((c, i) => (
            <label key={c} className="cursor-pointer">
              <input type="radio" name="color" value={c} defaultChecked={p?.color ? p.color === c : i === 0} className="peer sr-only" />
              <span className="block h-7 w-7 rounded-full ring-offset-2 ring-offset-bg peer-checked:ring-2 peer-checked:ring-ink" style={{ background: c }} />
            </label>
          ))}
        </div>
      </fieldset>
      <button className="btn btn-primary sm:col-span-2">{p ? "Lưu" : "Thêm người"}</button>
    </form>
  );
}

export async function PeopleSection() {
  const db = await getDb();
  const ym = todayYmd().slice(0, 7);
  const [list, rules] = await Promise.all([db.select().from(people).orderBy(asc(people.name)), rulesFor(ym)]);
  const active = list.filter((p) => p.active);
  const hidden = list.filter((p) => !p.active);
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">Người phụ trách buổi chụp và mức lương. Đăng nhập MTK Manager bằng Google và phân quyền nằm ở Cài đặt › Thành viên.</p>
      <details className="card p-4">
        <summary className="cursor-pointer font-semibold">+ Thêm người</summary>
        <div className="mt-4">
          <PersonForm />
        </div>
      </details>
      {active.map((p) => {
        const r = rules.get(p.id);
        return (
          <details key={p.id} className="card p-4">
            <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-3">
                <Avatar name={p.name} color={p.color} size={34} />
                <span>
                  <span className="block font-semibold">{p.name}</span>
                  <span className="text-xs text-muted">{[p.role, p.phone, p.internal ? "Nội bộ" : "Cộng tác"].filter(Boolean).join(" · ")}</span>
                </span>
              </span>
              <span className="text-xs text-muted">
                {r ? [r.baseMonthly ? `Cứng ${formatVnd(r.baseMonthly)}` : null, r.perShoot ? `${formatVnd(r.perShoot)}/buổi` : null, r.commissionPct ? `HH ${r.commissionPct}%` : null].filter(Boolean).join(" · ") || "Chưa đặt lương" : "Chưa đặt lương"}
              </span>
            </summary>
            <div className="mt-4 border-t border-line pt-4">
              <PersonForm p={p} rule={r} />
              <form action={setPersonActiveAction.bind(null, p.id, false)} className="mt-3">
                <ConfirmButton message={`Ẩn ${p.name}? Lịch chụp và lương cũ vẫn giữ.`} className="text-sm text-danger">
                  Ẩn người này
                </ConfirmButton>
              </form>
            </div>
          </details>
        );
      })}
      {hidden.length > 0 && (
        <div className="text-sm text-muted">
          Đã ẩn:{" "}
          {hidden.map((p) => (
            <form key={p.id} action={setPersonActiveAction.bind(null, p.id, true)} className="inline">
              <button className="mr-2 underline">{p.name}</button>
            </form>
          ))}
        </div>
      )}
    </div>
  );
}

// ======================= Giao dịch: dùng chung cho danh sách (điện thoại) và bảng (máy tính) =======================

type TxRow = Awaited<ReturnType<typeof listTransactions>>[number];

const dayMonth = (ymd: string) => `${ymd.slice(8)}/${ymd.slice(5, 7)}`;
const txTitle = (r: TxRow) => r.bookingTitle ?? (r.rentalCode ? `Đơn thuê ${r.rentalCode}` : null) ?? r.t.note ?? r.t.category ?? "—";

/** Dòng phụ: chỉ những gì tên khoản chưa nói. */
function txDetails(r: TxRow) {
  const title = txTitle(r);
  const has = (s: string) => normalize(title).includes(normalize(s));
  // Câu MTK Manager tự ghi khi kéo thẻ sang Đã giao, trùng với loại khoản "Đã giao"
  const note = r.t.kind === "delivered" ? null : r.t.note;
  return [r.clientName, r.personName, r.t.category, note].filter((x): x is string => Boolean(x) && !has(x as string));
}

/** Loại khoản, viết gọn trên điện thoại. */
function txKind(r: TxRow) {
  const kind = r.t.kind === "delivered" ? "Đã giao" : KIND_LABEL[r.t.kind];
  const source = r.t.source === "booking" ? null : (SOURCE_LABEL[r.t.source] ?? r.t.source);
  return [...new Set([source, kind].filter((x): x is string => Boolean(x)))];
}

function TxTitle({ r }: { r: TxRow }) {
  return r.t.bookingId ? (
    <Link href={`/lich-chup/${r.t.bookingId}`} className="hover:underline">
      {txTitle(r)}
    </Link>
  ) : (
    <>{txTitle(r)}</>
  );
}

function TxAmount({ r }: { r: TxRow }) {
  const signed = r.t.direction === "out" ? -r.t.amount : r.t.amount;
  return (
    <span className={`whitespace-nowrap tabular-nums ${signed < 0 ? "text-danger" : "text-ok"}`}>
      {signed > 0 ? "+" : ""}
      {formatVnd(signed)}
    </span>
  );
}

function TxCancel({ r, className }: { r: TxRow; className: string }) {
  if (r.t.reversed || r.t.kind === "reversal" || r.t.kind === "salary") return null;
  return (
    <form action={cancelTransactionAction.bind(null, r.t.id)}>
      <ConfirmButton label={`Huỷ khoản ${txTitle(r)}`} message="Huỷ khoản này? Nếu tháng đã khoá sổ, MTK Manager ghi một khoản đảo vào hôm nay." className={`rounded-full text-muted hover:text-danger ${className}`}>
        ×
      </ConfirmButton>
    </form>
  );
}

function TxList({ rows }: { rows: TxRow[] }) {
  const days = [...new Set(rows.map((r) => r.t.occurredOn))];
  return (
    <div className="card overflow-hidden md:hidden">
      {days.map((d) => (
        <section key={d}>
          <h3 className="border-b border-line bg-bg-alt px-4 py-2 text-xs font-semibold text-muted">
            {weekdayLong(d)} {dayMonth(d)}
          </h3>
          <ul>
            {rows
              .filter((r) => r.t.occurredOn === d)
              .map((r) => (
                <li key={r.t.id} className={`flex items-start gap-3 border-b border-line py-2.5 pl-4 text-sm ${r.t.reversed ? "text-muted line-through" : ""}`}>
                  <div className="min-w-0 flex-1 break-words">
                    <TxTitle r={r} />
                    <span className="block text-xs text-muted">{[...txKind(r), ...txDetails(r)].join(" · ")}</span>
                  </div>
                  <span className="shrink-0 font-semibold">
                    <TxAmount r={r} />
                  </span>
                  <span className="-my-2.5 -ml-3 w-10 shrink-0">
                    <TxCancel r={r} className="flex h-11 w-10 items-center justify-center text-lg" />
                  </span>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
