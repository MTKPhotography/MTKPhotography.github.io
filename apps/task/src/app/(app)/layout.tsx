import { AutoSync } from "@/components/client-helpers";
import { BottomNav, Logo, Sidebar, TopTools } from "@/components/nav";
import { requireUser } from "@/lib/auth";
import { getSetting } from "@/lib/settings";
import { normalizeUi, uiBootScript } from "@/lib/ui-prefs";

export const dynamic = "force-dynamic";
/** Vercel cắt sau 20 giây nếu trang vẫn chưa xong (để hiện trang lỗi thay vì quay mãi). */
export const maxDuration = 20;

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  const ai = Boolean(process.env.ANTHROPIC_API_KEY);
  const ui = normalizeUi(await getSetting("ui"));
  return (
    <>
      {/* Áp giao diện đã lưu trong Cài đặt (chung cho mọi máy). */}
      <script dangerouslySetInnerHTML={{ __html: uiBootScript(ui) }} />
      <Sidebar ai={ai} ui={ui} />
      <header
        className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-bg/90 px-4 py-3 backdrop-blur lg:hidden"
        style={{ paddingTop: "calc(env(safe-area-inset-top) + 0.75rem)" }}
      >
        <Logo />
        <TopTools />
      </header>
      <main className="pb-safe lg:pl-60">
        <div className="mx-auto w-full max-w-5xl px-4 pt-5 sm:px-6 lg:px-10 lg:pt-10">{children}</div>
      </main>
      <BottomNav ai={ai} ui={ui} />
      <AutoSync />
    </>
  );
}
