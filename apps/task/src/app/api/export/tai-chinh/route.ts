import ExcelJS from "exceljs";
import { NextResponse, type NextRequest } from "next/server";
import { getAccess } from "@/lib/v2/access";
import { KIND_LABEL, listInvoices, listTransactions, payrollMonth, receivables, SOURCE_LABEL } from "@/lib/v2/finance";
import { getDb } from "@/db";
import { people } from "@/db/schema";
import { todayYmd } from "@/lib/dates";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MONEY = '#,##0 "₫"';
const dmy = (ymd: string | null) => (ymd ? ymd.split("-").reverse().join("/") : "");

function sheet(wb: ExcelJS.Workbook, name: string, cols: { header: string; key: string; width: number; money?: boolean }[], rows: Record<string, unknown>[]) {
  const ws = wb.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = cols.map((c) => ({ header: c.header, key: c.key, width: c.width, style: c.money ? { numFmt: MONEY } : {} }));
  ws.getRow(1).font = { bold: true };
  ws.addRows(rows);
  const total: Record<string, unknown> = {};
  let any = false;
  for (const c of cols)
    if (c.money) {
      total[c.key] = rows.reduce((s, r) => s + (Number(r[c.key]) || 0), 0);
      any = true;
    }
  if (any && rows.length) {
    total[cols[0].key] = "Tổng";
    ws.addRow(total).font = { bold: true };
  }
  return ws;
}

/** Xuất tài chính một tháng ra file Excel: giao dịch, hoá đơn, còn phải thu, bảng lương. */
export async function GET(req: NextRequest) {
  const a = await getAccess();
  if (!a?.staff) return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
  const t = req.nextUrl.searchParams.get("thang") ?? "";
  const ym = /^\d{4}-(0[1-9]|1[0-2])$/.test(t) ? t : todayYmd().slice(0, 7);
  const db = await getDb();
  const [txs, invs, rec, pay, staff] = await Promise.all([listTransactions(ym), listInvoices(ym), receivables(ym), payrollMonth(ym), db.select().from(people)]);

  const wb = new ExcelJS.Workbook();
  wb.creator = "MTK Manager";
  sheet(
    wb,
    "Giao dịch",
    [
      { header: "Ngày", key: "date", width: 12 },
      { header: "Thu/Chi", key: "dir", width: 8 },
      { header: "Nguồn", key: "source", width: 14 },
      { header: "Loại", key: "kind", width: 16 },
      { header: "Lịch chụp", key: "booking", width: 34 },
      { header: "Khách", key: "client", width: 24 },
      { header: "Nhóm", key: "category", width: 16 },
      { header: "Ghi chú", key: "note", width: 34 },
      { header: "Hình thức", key: "method", width: 12 },
      { header: "Số tiền", key: "amount", width: 16, money: true },
      { header: "Đã đảo", key: "reversed", width: 8 },
    ],
    txs.map(({ t, bookingTitle, clientName, personName }) => ({
      date: dmy(t.occurredOn),
      dir: t.direction === "in" ? "Thu" : "Chi",
      source: SOURCE_LABEL[t.source] ?? t.source,
      kind: KIND_LABEL[t.kind] ?? t.kind,
      booking: bookingTitle ?? "",
      client: clientName ?? personName ?? "",
      category: t.category ?? "",
      note: t.note ?? "",
      method: t.method === "cash" ? "Tiền mặt" : "Chuyển khoản",
      amount: t.direction === "out" ? -t.amount : t.amount,
      reversed: t.reversed ? "Có" : "",
    })),
  );
  sheet(
    wb,
    "Hoá đơn",
    [
      { header: "Số", key: "no", width: 16 },
      { header: "Ngày", key: "date", width: 12 },
      { header: "Khách", key: "client", width: 26 },
      { header: "Lịch chụp / đơn thuê", key: "what", width: 34 },
      { header: "Loại", key: "kind", width: 12 },
      { header: "Trạng thái", key: "status", width: 12 },
      { header: "Thuế suất %", key: "rate", width: 11 },
      { header: "Tiền VAT", key: "vat", width: 14, money: true },
      { header: "Số tiền", key: "amount", width: 16, money: true },
    ],
    invs.map(({ inv, bookingTitle, clientName, rentalCode }) => ({
      no: inv.number,
      date: dmy(inv.issuedOn),
      client: clientName ?? "",
      what: bookingTitle ?? (rentalCode ? `Đơn thuê ${rentalCode}` : ""),
      kind: inv.kind === "deposit" ? "Đặt cọc" : "Thanh toán",
      status: inv.status === "void" ? "Đã huỷ" : "Đã lập",
      rate: inv.vatRate,
      vat: inv.status === "void" ? 0 : inv.vatAmount,
      amount: inv.status === "void" ? 0 : inv.amount,
    })),
  );
  sheet(
    wb,
    "Còn phải thu",
    [
      { header: "Lịch chụp", key: "title", width: 34 },
      { header: "Khách", key: "client", width: 26 },
      { header: "Ngày chụp cuối", key: "due", width: 14 },
      { header: "Tổng", key: "total", width: 16, money: true },
      { header: "Đã thu", key: "paid", width: 16, money: true },
      { header: "Còn lại", key: "left", width: 16, money: true },
    ],
    rec.list.map((r) => ({ title: r.title, client: r.clientName ?? "", due: dmy(r.due), total: r.total, paid: r.paid, left: r.left })),
  );
  sheet(
    wb,
    "Bảng lương",
    [
      { header: "Người", key: "person", width: 22 },
      { header: "Nội dung", key: "desc", width: 40 },
      { header: "Lịch chụp", key: "booking", width: 30 },
      { header: "Trạng thái", key: "status", width: 12 },
      { header: "Số tiền", key: "amount", width: 16, money: true },
    ],
    pay.rows.map(({ p, bookingTitle }) => ({
      person: staff.find((s) => s.id === p.personId)?.name ?? "",
      desc: p.description,
      booking: bookingTitle ?? "",
      status: p.status === "paid" ? "Đã trả" : "Chưa trả",
      amount: p.amount,
    })),
  );
  const buf = await wb.xlsx.writeBuffer();
  return new NextResponse(new Uint8Array(buf as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="mtk-tai-chinh-${ym}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
