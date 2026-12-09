import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Logo } from "@/components/nav";
import { getUser } from "@/lib/auth";
import { googleConfigured } from "@/lib/google";
import { devLoginEnabled } from "@/lib/session";

export const metadata: Metadata = { title: "Đăng nhập" };

const ERRORS: Record<string, string> = {
  "khong-duoc-phep": "Email này không có quyền vào MTK TASK.",
  huy: "Bạn đã huỷ đăng nhập.",
  phien: "Phiên đăng nhập hết hạn, thử lại nhé.",
  google: "Google báo lỗi khi đăng nhập, thử lại nhé.",
  "chua-cau-hinh": "Chưa cấu hình đăng nhập Google (xem README).",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ loi?: string }> }) {
  if (await getUser()) redirect("/");
  const { loi } = await searchParams;
  return (
    <main className="flex min-h-dvh items-center justify-center bg-dark px-6 text-on-dark">
      <div className="w-full max-w-sm text-center">
        <div className="flex justify-center"><span className="scale-150"><Logo dark /></span></div>
        <p className="eyebrow mt-4 text-on-dark/60">Quản lý công việc · MTK Photography</p>
        {loi && ERRORS[loi] && (
          <p className="mt-6 rounded-md bg-white/10 px-3 py-2 text-sm">{ERRORS[loi]}</p>
        )}
        <a
          href="/api/auth/google"
          className={`btn mt-10 w-full bg-on-dark text-dark hover:bg-white ${googleConfigured() ? "" : "pointer-events-none opacity-50"}`}
        >
          <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
          Đăng nhập bằng Google
        </a>
        {devLoginEnabled() && (
          <form action="/api/auth/dev" method="post" className="mt-3">
            <button className="btn w-full border-white/25 text-on-dark/80">Vào thử (chế độ chạy trên máy)</button>
          </form>
        )}
      </div>
    </main>
  );
}
