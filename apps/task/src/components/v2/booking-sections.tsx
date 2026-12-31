import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { bookingRequests } from "@/db/schema";
import { acceptRequestAction, declineRequestAction } from "@/app/v2-actions";
import { ConfirmButton } from "@/components/confirm-button";
import { Empty, Tabs } from "@/components/ui/kit";
import { InvoicesSection, MonthNav, PaymentSettingsSection } from "@/components/v2/finance-sections";
import { todayYmd } from "@/lib/dates";
import { AddOnsSection, AvailabilitySection, PackagesSection } from "@/components/v2/catalog-sections";

const REQ_TABS = [
  { key: "pending", label: "Đang chờ" },
  { key: "accepted", label: "Đã chấp nhận" },
  { key: "declined", label: "Đã từ chối" },
] as const;

/** Các mục con của Lịch chụp (trừ Lịch tháng). */
export async function BookingSections({ section, sp }: { section: string; sp: Record<string, string | undefined> }) {
  if (section === "yeu-cau") return <Requests status={(REQ_TABS.find((t) => t.key === sp.tt)?.key ?? "pending") as (typeof REQ_TABS)[number]["key"]} />;
  if (section === "goi-chup") return <PackagesSection />;
  if (section === "dich-vu") return <AddOnsSection />;
  if (section === "lich-lam-viec") return <AvailabilitySection />;
  if (section === "thanh-toan") return <PaymentSettingsSection />;
  if (section === "hoa-don") {
    const ym = /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.thang ?? "") ? sp.thang! : todayYmd().slice(0, 7);
    return (
      <div>
        <div className="mb-4">
          <MonthNav ym={ym} base="/lich-chup" sp={{ ...sp, section: "hoa-don" }} />
        </div>
        <InvoicesSection ym={ym} sp={sp} base="/lich-chup" />
      </div>
    );
  }
  return <Empty title="Không tìm thấy mục này" />;
}

async function Requests({ status }: { status: "pending" | "accepted" | "declined" }) {
  const db = await getDb();
  const rows = await db.select().from(bookingRequests).where(eq(bookingRequests.status, status)).orderBy(desc(bookingRequests.createdAt)).limit(200);
  return (
    <div>
      <Tabs active={status} tabs={REQ_TABS.map((t) => ({ key: t.key, label: t.label, href: `/lich-chup?section=yeu-cau&tt=${t.key}` }))} />
      {rows.length === 0 ? (
        <Empty title={status === "pending" ? "Chưa có yêu cầu nào đang chờ" : "Chưa có yêu cầu nào"}>
          Khi khách gửi form đặt lịch trên website MTK, yêu cầu sẽ hiện ở đây. Bấm Chấp nhận thì MTK Manager tạo khách hàng và lịch chụp ở cột đầu tiên của Kanban.
        </Empty>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((r) => (
            <li key={r.id} className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 text-sm">
                <p className="text-base font-semibold">{r.name}</p>
                <p className="text-muted">
                  {[r.phone, r.email].filter(Boolean).join(" · ") || "Không có liên hệ"}
                </p>
                <p className="mt-1">
                  {r.packageName ?? "Chưa chọn gói"}
                  {r.wantedDate && ` · ${r.wantedDate.split("-").reverse().join("/")}`}
                  {r.wantedTime && ` ${r.wantedTime}`}
                </p>
                {r.addOns.length > 0 && <p className="text-muted">Thêm: {r.addOns.map((x) => `${x.name}${x.qty > 1 ? ` ×${x.qty}` : ""}`).join(", ")}</p>}
                {r.message && <p className="mt-1 whitespace-pre-line text-muted">“{r.message}”</p>}
                <p className="mt-1 text-xs text-muted">Gửi lúc {r.createdAt.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</p>
              </div>
              <div className="flex shrink-0 gap-2">
                {r.status === "pending" ? (
                  <>
                    <form action={declineRequestAction.bind(null, r.id)}>
                      <ConfirmButton message={`Từ chối yêu cầu của ${r.name}?`} className="btn btn-ghost">
                        Từ chối
                      </ConfirmButton>
                    </form>
                    <form action={acceptRequestAction.bind(null, r.id)}>
                      <button className="btn btn-primary">Chấp nhận</button>
                    </form>
                  </>
                ) : r.bookingId ? (
                  <Link href={`/lich-chup/${r.bookingId}`} className="btn btn-ghost">
                    Xem lịch chụp
                  </Link>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
