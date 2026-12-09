import { AutoSync } from "@/components/client-helpers";
import { BottomNav, Logo, Sidebar } from "@/components/nav";
import { requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  const ai = Boolean(process.env.ANTHROPIC_API_KEY);
  return (
    <>
      <Sidebar ai={ai} />
      <header
        className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-bg/90 px-4 py-3 backdrop-blur lg:hidden"
        style={{ paddingTop: "calc(env(safe-area-inset-top) + 0.75rem)" }}
      >
        <Logo />
        <span className="eyebrow text-sm">MTK Fotography</span>
      </header>
      <main className="pb-safe lg:pl-60">
        <div className="mx-auto w-full max-w-5xl px-4 pt-5 sm:px-6 lg:px-10 lg:pt-10">{children}</div>
      </main>
      <BottomNav ai={ai} />
      <AutoSync />
    </>
  );
}
