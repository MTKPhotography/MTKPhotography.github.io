import type { Metadata } from "next";
import Link from "next/link";
import { markAllReadAction } from "@/app/v2-actions";
import { Empty, PageTitle } from "@/components/ui/kit";
import { requireAccess } from "@/lib/v2/access";
import { listNotifications, NOTIFY_TYPES } from "@/lib/v2/notify";

export const metadata: Metadata = { title: "Thông báo" };

export default async function NotificationsPage() {
  const a = await requireAccess();
  const rows = await listNotifications(a);
  const unread = rows.filter((r) => !r.readAt).length;
  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle title="Thông báo" desc="Thông báo chỉ hiện trong MTK Manager: yêu cầu đặt lịch mới, khách gửi ảnh đã chọn, buổi chụp được giao, lương.">
        {unread > 0 && (
          <form action={markAllReadAction}>
            <button className="btn btn-ghost">Đánh dấu đã đọc tất cả</button>
          </form>
        )}
      </PageTitle>
      {rows.length === 0 ? (
        <Empty title="Chưa có thông báo">Khi có việc mới liên quan đến bạn, thông báo sẽ hiện ở đây và trên biểu tượng chuông.</Empty>
      ) : (
        <ul className="card divide-y divide-line">
          {rows.map((n) => {
            const body = (
              <>
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.readAt ? "bg-transparent" : "bg-accent"}`} />
                <span className="min-w-0 flex-1">
                  <span className={`block ${n.readAt ? "" : "font-semibold"}`}>{n.title}</span>
                  <span className="text-xs text-muted">
                    {NOTIFY_TYPES[n.type as keyof typeof NOTIFY_TYPES] ?? "Thông báo"} · {n.createdAt.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" })}
                  </span>
                </span>
              </>
            );
            return (
              <li key={n.id}>
                {n.href ? (
                  <Link href={n.href} className="flex gap-3 px-4 py-3 text-sm hover:bg-bg-alt">
                    {body}
                  </Link>
                ) : (
                  <div className="flex gap-3 px-4 py-3 text-sm">{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
