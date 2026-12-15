import type { Metadata } from "next";
import Link from "next/link";
import { setClientStatusAction } from "@/app/v2-actions";
import { AutoSubmitForm } from "@/components/auto-submit-form";
import { ConfirmButton } from "@/components/confirm-button";
import { ClientForm } from "@/components/v2/client-form";
import { Drawer, Empty, PageTitle, PayChip, Stat, Tabs } from "@/components/ui/kit";
import { friendlyDate } from "@/lib/dates";
import { formatVnd } from "@/lib/money";
import { requireAccess } from "@/lib/v2/access";
import { listMilestones } from "@/lib/v2/bookings";
import { getClientDetail, listClients } from "@/lib/v2/clients";

export const metadata: Metadata = { title: "Khách hàng" };

type SP = Record<string, string | undefined>;

export default async function ClientsPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAccess({ staff: true });
  const sp = await searchParams;
  const status = sp.tt === "archived" ? "archived" : "active";
  const ms = await listMilestones();
  const milestoneId = Number(sp.milestone) || undefined;
  const rows = await listClients({ q: sp.q, status, milestoneId });
  const base = new URLSearchParams(Object.entries({ q: sp.q, tt: sp.tt, milestone: sp.milestone }).filter(([, v]) => v) as [string, string][]);
  const href = (extra: Record<string, string>) => {
    const p = new URLSearchParams(base);
    for (const [k, v] of Object.entries(extra)) p.set(k, v);
    const s = p.toString();
    return `/khach-hang${s ? `?${s}` : ""}`;
  };
  const closeHref = href({});

  return (
    <div>
      <PageTitle title="Khách hàng" desc="Danh sách khách của studio, mỗi khách có thể có tối đa 10 người liên hệ (cô dâu, chú rể, người nhà…).">
        <Link href={href({ them: "1" })} scroll={false} className="btn btn-primary">
          + Thêm khách hàng
        </Link>
      </PageTitle>

      <AutoSubmitForm action="/khach-hang" className="mb-4 flex flex-wrap gap-2">
        <input name="q" defaultValue={sp.q ?? ""} placeholder="Tìm tên, SĐT, email" className="field max-w-xs flex-1" />
        <select name="tt" defaultValue={status} className="field w-auto">
          <option value="active">Đang hoạt động</option>
          <option value="archived">Lưu trữ</option>
        </select>
        <select name="milestone" defaultValue={sp.milestone ?? ""} className="field w-auto">
          <option value="">Mọi milestone</option>
          {ms.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </AutoSubmitForm>

      {rows.length === 0 ? (
        <Empty title={sp.q || milestoneId ? "Không có khách nào khớp bộ lọc" : status === "archived" ? "Chưa có khách nào lưu trữ" : "Chưa có khách hàng"}>
          Khách hàng được tạo khi bạn thêm ở đây, khi tạo lịch chụp cho khách mới, hoặc khi chấp nhận yêu cầu đặt lịch từ website.
        </Empty>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[36rem] text-sm">
            <thead className="text-left text-xs text-muted">
              <tr className="border-b border-line">
                <th className="px-4 py-3 font-medium">Tên</th>
                <th className="px-4 py-3 font-medium">Liên hệ chính</th>
                <th className="px-4 py-3 font-medium">Số điện thoại</th>
                <th className="px-4 py-3 font-medium">Email</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-line last:border-0 hover:bg-bg-alt">
                  <td className="px-4 py-3 font-medium">
                    <Link href={href({ xem: r.id })} scroll={false} className="hover:underline">
                      {r.name}
                    </Link>
                    {r.contactCount > 1 && <span className="ml-2 text-xs text-muted">{r.contactCount} người</span>}
                  </td>
                  <td className="px-4 py-3">{r.primary?.name ?? "—"}</td>
                  <td className="px-4 py-3 tabular-nums">{r.primary?.phone ?? "—"}</td>
                  <td className="px-4 py-3 text-muted">{r.primary?.email ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-xs text-muted">{rows.length} khách hàng</p>

      {sp.them && (
        <Drawer closeHref={closeHref} title="Thêm khách hàng">
          <ClientForm id={null} name="" contacts={[]} doneHref={href({ xem: "__ID__" })} />
        </Drawer>
      )}
      {sp.xem && /^[0-9a-f-]{36}$/i.test(sp.xem) && <ClientDrawer id={sp.xem} tab={sp.tab} edit={sp.sua === "1"} closeHref={closeHref} href={href} />}
    </div>
  );
}

async function ClientDrawer({ id, tab, edit, closeHref, href }: { id: string; tab?: string; edit: boolean; closeHref: string; href: (x: Record<string, string>) => string }) {
  const d = await getClientDetail(id);
  if (!d) return null;
  const c = d.client;
  const active = tab === "album" || tab === "lien-he" ? tab : "lich";
  if (edit) {
    return (
      <Drawer closeHref={href({ xem: id })} title={`Sửa ${c.name}`}>
        <ClientForm
          id={c.id}
          name={c.name}
          contacts={d.contacts.map((x) => ({ id: x.id, name: x.name, email: x.email ?? "", phone: x.phone ?? "", isPrimary: x.isPrimary }))}
          doneHref={href({ xem: "__ID__" })}
        />
      </Drawer>
    );
  }
  const bookingsList = [...d.upcoming, ...d.past];
  return (
    <Drawer
      closeHref={closeHref}
      wide
      title={c.name}
      subtitle={
        <span className="flex flex-wrap gap-2">
          {d.contacts[0]?.phone && <a href={`tel:${d.contacts[0].phone}`}>{d.contacts[0].phone}</a>}
          {c.status === "archived" && <span className="chip">Lưu trữ</span>}
        </span>
      }
    >
      <div className="mb-5 flex flex-wrap gap-2">
        <Link href={`/lich-chup/moi?khach=${c.id}`} className="btn btn-primary">
          + Tạo lịch chụp
        </Link>
        <Link href={href({ xem: id, sua: "1" })} scroll={false} className="btn btn-ghost">
          Sửa
        </Link>
        <form action={setClientStatusAction.bind(null, c.id, c.status === "archived" ? "active" : "archived")}>
          <ConfirmButton message={c.status === "archived" ? "Đưa khách về Đang hoạt động?" : "Lưu trữ khách này? Lịch chụp và tiền vẫn giữ nguyên."} className="btn btn-ghost">
            {c.status === "archived" ? "Bỏ lưu trữ" : "Lưu trữ"}
          </ConfirmButton>
        </form>
      </div>
      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat label="Lịch chụp" value={d.stats.bookings} />
        <Stat label="Lần chụp tới" value={d.stats.next?.date ? friendlyDate(d.stats.next.date) : "—"} hint={d.stats.next?.title} />
        <Stat label="Đã thanh toán" value={formatVnd(d.stats.paid)} hint={`trên tổng ${formatVnd(d.stats.total)}`} />
      </div>
      <Tabs
        active={active}
        tabs={[
          { key: "lich", label: "Lịch chụp", href: href({ xem: id, tab: "lich" }), count: bookingsList.length },
          { key: "album", label: "Album", href: href({ xem: id, tab: "album" }), count: d.albums.length },
          { key: "lien-he", label: "Người liên hệ", href: href({ xem: id, tab: "lien-he" }), count: d.contacts.length },
        ]}
      />
      {active === "lich" &&
        (bookingsList.length === 0 ? (
          <p className="text-sm text-muted">Chưa có lịch chụp.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {bookingsList.map((b) => (
              <li key={b.id}>
                <Link href={`/lich-chup/${b.id}`} className="card flex flex-wrap items-center justify-between gap-2 p-3 text-sm hover:border-line-hover">
                  <span className="min-w-0">
                    <span className={`block font-medium ${b.cancelledAt ? "text-muted line-through" : ""}`}>{b.title}</span>
                    <span className="text-xs text-muted">
                      {b.date ? friendlyDate(b.date) : "Chưa có ngày"}
                      {b.time && ` · ${b.time}`}
                      {b.address && ` · ${b.address}`}
                    </span>
                  </span>
                  <PayChip total={b.total} paid={b.paid} />
                </Link>
              </li>
            ))}
          </ul>
        ))}
      {active === "album" &&
        (d.albums.length === 0 ? (
          <p className="text-sm text-muted">Chưa có album.</p>
        ) : (
          <ul className="flex flex-col gap-2 text-sm">
            {d.albums.map((a) => (
              <li key={a.id}>
                <Link href={`/album/${a.id}`} className="font-medium hover:underline">
                  {a.title}
                </Link>
                <span className="ml-2 font-mono text-xs text-muted">{a.code}</span>
              </li>
            ))}
          </ul>
        ))}
      {active === "lien-he" && (
        <ul className="flex flex-col gap-2 text-sm">
          {d.contacts.map((x) => (
            <li key={x.id} className="card p-3">
              <p className="font-medium">
                {x.name}
                {x.isPrimary && <span className="chip ml-2">Liên hệ chính</span>}
              </p>
              <p className="text-muted">{[x.phone, x.email].filter(Boolean).join(" · ") || "Không có SĐT / email"}</p>
            </li>
          ))}
        </ul>
      )}
    </Drawer>
  );
}
