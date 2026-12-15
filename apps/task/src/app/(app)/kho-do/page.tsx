import type { Metadata } from "next";
import Link from "next/link";
import { deleteItemAction } from "@/app/stock-actions";
import { AutoSubmitForm } from "@/components/auto-submit-form";
import { ConfirmButton } from "@/components/confirm-button";
import { ItemForm } from "@/components/v2/item-form";
import { Drawer, Empty, PageTitle, Tabs } from "@/components/ui/kit";
import { formatVnd } from "@/lib/money";
import { requireAccess } from "@/lib/v2/access";
import { fmtVn, ITEM_TYPE_LABEL, listItems, listRentals, RENTAL_STATUS_LABEL } from "@/lib/v2/stock";

export const metadata: Metadata = { title: "Kho đồ" };

const STATUS_TONE: Record<string, string> = { booked: "bg-warn-bg text-warn", out: "bg-accent/15 text-accent", returned: "bg-ok-bg text-ok", cancelled: "bg-bg-alt text-muted" };

export default async function StockPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAccess({ staff: true });
  const sp = await searchParams;
  const section = sp.section === "don" ? "don" : "do";
  return (
    <div>
      <PageTitle title="Kho đồ" desc="Trang phục, phụ kiện, đạo cụ của studio và các đơn khách thuê đồ: giữ đồ, giao, nhận lại, thu tiền và hoàn cọc.">
        {section === "do" ? (
          <Link href="/kho-do?them=1" scroll={false} className="btn btn-primary">
            + Thêm món đồ
          </Link>
        ) : (
          <Link href="/kho-do/thue/moi" className="btn btn-primary">
            + Tạo đơn thuê
          </Link>
        )}
      </PageTitle>
      <Tabs
        active={section}
        tabs={[
          { key: "do", label: "Món đồ", href: "/kho-do" },
          { key: "don", label: "Đơn thuê", href: "/kho-do?section=don" },
        ]}
      />
      {section === "do" ? <Items sp={sp} /> : <Rentals status={sp.tt} />}
    </div>
  );
}

async function Items({ sp }: { sp: Record<string, string | undefined> }) {
  const list = await listItems({ q: sp.q, type: sp.loai });
  const editing = sp.sua ? list.find((i) => i.id === Number(sp.sua)) : null;
  return (
    <>
      <AutoSubmitForm action="/kho-do" className="mb-4 flex flex-wrap gap-2">
        <input name="q" defaultValue={sp.q ?? ""} placeholder="Tìm tên, mã" className="field max-w-xs flex-1" />
        <select name="loai" defaultValue={sp.loai ?? ""} className="field w-auto">
          <option value="">Mọi loại</option>
          {Object.entries(ITEM_TYPE_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </AutoSubmitForm>
      {list.length === 0 ? (
        <Empty title="Kho đồ còn trống" action={<Link href="/kho-do?them=1" className="btn btn-primary">+ Thêm món đồ</Link>}>
          Thêm váy, vest, phụ kiện, đạo cụ… kèm ảnh, số lượng và giá thuê. Món cho thuê sẽ chọn được khi tạo đơn thuê.
        </Empty>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {list.map((i) => (
            <li key={i.id}>
              <Link href={`/kho-do?sua=${i.id}`} scroll={false} className="card block overflow-hidden hover:border-line-hover">
                {i.photoIds[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/api/kho-do/anh/${i.photoIds[0]}`} alt={i.name} className="aspect-[4/5] w-full object-cover" loading="lazy" />
                ) : (
                  <div className="flex aspect-[4/5] w-full items-center justify-center bg-bg-alt text-xs text-muted">Chưa có ảnh</div>
                )}
                <div className="p-3 text-sm">
                  <p className="truncate font-semibold">{i.name}</p>
                  <p className="text-xs text-muted">
                    {i.code && `${i.code} · `}
                    {ITEM_TYPE_LABEL[i.type]}
                  </p>
                  <p className="mt-1 flex items-center justify-between text-xs">
                    <span className={i.free === 0 ? "text-danger" : "text-ok"}>
                      Còn {i.free}/{i.quantity}
                    </span>
                    {i.rentable && <span className="tabular-nums">{formatVnd(i.rentPrice)}</span>}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {sp.them && (
        <Drawer closeHref="/kho-do" title="Thêm món đồ">
          <ItemForm doneHref="/kho-do" initial={{ id: null, name: "", code: "", type: "costume", description: "", quantity: 1, rentable: true, rentPrice: 0, photoIds: [] }} />
        </Drawer>
      )}
      {editing && (
        <Drawer closeHref="/kho-do" title={editing.name}>
          <ItemForm
            doneHref="/kho-do"
            initial={{
              id: editing.id,
              name: editing.name,
              code: editing.code ?? "",
              type: editing.type,
              description: editing.description ?? "",
              quantity: editing.quantity,
              rentable: editing.rentable,
              rentPrice: editing.rentPrice,
              photoIds: editing.photoIds,
            }}
          />
          <form action={deleteItemAction.bind(null, editing.id)} className="mt-4">
            <ConfirmButton message={`Xoá "${editing.name}" khỏi kho? Đơn thuê cũ vẫn giữ tên món.`} className="text-sm text-danger">
              Xoá món đồ
            </ConfirmButton>
          </form>
        </Drawer>
      )}
    </>
  );
}

async function Rentals({ status }: { status?: string }) {
  const st = status && status in RENTAL_STATUS_LABEL ? status : undefined;
  const list = await listRentals(st);
  return (
    <>
      <nav className="mb-4 flex flex-wrap gap-2 text-sm">
        {[["", "Tất cả"], ...Object.entries(RENTAL_STATUS_LABEL)].map(([k, l]) => (
          <Link key={k} href={`/kho-do?section=don${k ? `&tt=${k}` : ""}`} className={`chip ${(st ?? "") === k ? "border-accent text-accent" : ""}`}>
            {l}
          </Link>
        ))}
      </nav>
      {list.length === 0 ? (
        <Empty title="Chưa có đơn thuê" action={<Link href="/kho-do/thue/moi" className="btn btn-primary">+ Tạo đơn thuê</Link>}>
          Đơn thuê giữ đồ theo khoảng thời gian, để không cho 2 khách thuê trùng một món.
        </Empty>
      ) : (
        <ul className="flex flex-col gap-2">
          {list.map(({ r, clientName, lines, money }) => (
            <li key={r.id}>
              <Link href={`/kho-do/thue/${r.id}`} className="card flex flex-wrap items-center justify-between gap-2 p-4 text-sm hover:border-line-hover">
                <span className="min-w-0">
                  <span className="block font-semibold">
                    {clientName ?? "Khách lẻ"} <span className="font-mono text-xs text-muted">{r.code}</span>
                  </span>
                  <span className="block text-xs text-muted">
                    {fmtVn(r.pickupAt)} → {fmtVn(r.returnAt)}
                  </span>
                  <span className="block truncate text-xs text-muted">{lines.map((l) => `${l.name}${l.qty > 1 ? ` ×${l.qty}` : ""}`).join(", ")}</span>
                </span>
                <span className="flex flex-col items-end gap-1">
                  <span className={`chip ${STATUS_TONE[r.status]}`}>{RENTAL_STATUS_LABEL[r.status]}</span>
                  <span className="text-xs text-muted tabular-nums">
                    Đã thu {formatVnd(money.paid)} / {formatVnd(r.price)}
                    {money.held > 0 && ` · giữ cọc ${formatVnd(money.held)}`}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
