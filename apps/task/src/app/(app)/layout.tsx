import { AutoSync } from "@/components/client-helpers";
import { MobileNav, TopBar } from "@/components/nav";
import { getSetting } from "@/lib/settings";
import { normalizeUi, uiBootScript } from "@/lib/ui-prefs";
import { requireAccess } from "@/lib/v2/access";
import { runCareReminders, runReminders, unreadCount } from "@/lib/v2/notify";

export const dynamic = "force-dynamic";
/** Vercel cắt sau 20 giây nếu trang vẫn chưa xong (để hiện trang lỗi thay vì quay mãi). */
export const maxDuration = 20;

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const access = await requireAccess();
  const ai = Boolean(process.env.ANTHROPIC_API_KEY);
  await runReminders().catch(() => {});
  if (access.staff) await runCareReminders().catch(() => {});
  const [uiRaw, unread] = await Promise.all([getSetting("ui"), unreadCount(access)]);
  const ui = normalizeUi(uiRaw);
  const user = { name: access.name, email: access.email, role: access.role };
  return (
    <>
      {/* Áp giao diện đã lưu trong Cài đặt (chung cho mọi máy). */}
      <script dangerouslySetInnerHTML={{ __html: uiBootScript(ui) }} />
      <TopBar ai={ai} ui={ui} user={user} unread={unread} />
      <MobileNav ai={ai} ui={ui} user={user} unread={unread} />
      <main className="pb-safe">
        <div className="mx-auto w-full max-w-7xl px-4 pt-5 sm:px-6 lg:px-8 lg:pt-8">{children}</div>
      </main>
      {access.staff && <AutoSync />}
    </>
  );
}
