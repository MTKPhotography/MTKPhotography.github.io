import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { StarField } from "@/components/star-field";
import { getUser } from "@/lib/auth";
import { googleConfigured } from "@/lib/google";
import { devLoginEnabled } from "@/lib/session";

export const metadata: Metadata = { title: "Đăng nhập" };

const ERRORS: Record<string, string> = {
  "khong-duoc-phep": "Email này không có quyền vào MTK CRM.",
  huy: "Bạn đã huỷ đăng nhập.",
  phien: "Phiên đăng nhập hết hạn, thử lại nhé.",
  google: "Google báo lỗi khi đăng nhập, thử lại nhé.",
  "chua-cau-hinh": "Chưa cấu hình đăng nhập Google (xem README).",
  thieu: "Bạn nhập đủ tên đăng nhập và mật khẩu nhé.",
  "sai-mat-khau": "Sai tên đăng nhập hoặc mật khẩu.",
  "tam-khoa": "Nhập sai quá nhiều lần. Thử lại sau 15 phút, hoặc đăng nhập bằng Google.",
  "chua-dat-mat-khau": "Chưa đặt mật khẩu. Đăng nhập bằng Google, vào Cài đặt → Đăng nhập bằng mật khẩu.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ loi?: string }> }) {
  if (await getUser()) redirect("/");
  const { loi } = await searchParams;
  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-[#05060d] px-5 text-on-dark">
      {/* Trời đêm: dải tinh vân mờ + sao + sao băng */}
      <div
        aria-hidden
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 60% 45% at 85% 90%, rgba(120,60,90,.22), transparent 70%)," +
            "radial-gradient(ellipse 55% 40% at 10% 15%, rgba(40,60,140,.18), transparent 70%)," +
            "radial-gradient(ellipse 90% 70% at 50% 50%, #0b0d1c, #05060d)",
        }}
      />
      <StarField />

      <div className="relative w-full max-w-[400px] rounded-[32px] border border-white/12 bg-white/[0.06] px-8 pb-8 pt-10 text-center shadow-[0_30px_80px_-20px_rgba(0,0,0,.8)] backdrop-blur-xl sm:px-9">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-[32px]"
          style={{ background: "radial-gradient(120% 60% at 50% 115%, rgba(201,168,106,.20), transparent 60%)" }}
        />
        <div className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-light.png" alt="MTK Fotography" width={648} height={132} className="mx-auto h-auto w-[230px]" />
          <p className="mt-4 text-sm text-on-dark/75">Quản lý studio</p>

          {loi && ERRORS[loi] && (
            <p className="mt-6 rounded-2xl border border-white/10 bg-white/10 px-4 py-2.5 text-sm">{ERRORS[loi]}</p>
          )}

          <form action="/api/auth/password" method="post" className="mt-8 flex flex-col gap-4 text-left">
            <label className="block">
              <span className="mb-2 block pl-1 text-[13px] font-semibold text-on-dark/85">Tên đăng nhập</span>
              <input name="username" required defaultValue="Admin" autoComplete="username" className="h-[52px] w-full rounded-full border border-white/12 bg-white/[0.08] px-5 text-[15px] text-on-dark outline-none transition placeholder:text-on-dark/40 focus:border-[#c9a86a]/70 focus:ring-2 focus:ring-[#c9a86a]/30" />
            </label>
            <label className="block">
              <span className="mb-2 block pl-1 text-[13px] font-semibold text-on-dark/85">Mật khẩu</span>
              <input name="password" type="password" required autoComplete="current-password" placeholder="Nhập mật khẩu" className="h-[52px] w-full rounded-full border border-white/12 bg-white/[0.08] px-5 text-[15px] text-on-dark outline-none transition placeholder:text-on-dark/40 focus:border-[#c9a86a]/70 focus:ring-2 focus:ring-[#c9a86a]/30" />
            </label>
            <button className="mt-2 h-[52px] w-full rounded-full bg-gradient-to-b from-[#dcc08a] to-[#b8955a] text-[15px] font-semibold text-[#1a150e] shadow-[0_10px_30px_-8px_rgba(201,168,106,.65)] transition hover:brightness-105">
              Đăng nhập
            </button>
          </form>

          <div className="my-6 flex items-center gap-3 text-xs text-on-dark/50">
            <span className="h-px flex-1 bg-white/12" /> hoặc <span className="h-px flex-1 bg-white/12" />
          </div>

          <a
            href="/api/auth/google"
            className={`flex h-[52px] w-full items-center justify-center gap-3 rounded-full bg-[#f4f1ec] text-[15px] font-semibold text-[#161412] shadow-[0_8px_24px_-8px_rgba(0,0,0,.6)] transition hover:bg-white ${googleConfigured() ? "" : "pointer-events-none opacity-50"}`}
          >
            <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
            Đăng nhập bằng Google
          </a>
          {devLoginEnabled() && (
            <form action="/api/auth/dev" method="post" className="mt-3">
              <button className="h-11 w-full rounded-full border border-white/20 text-sm text-on-dark/80 hover:bg-white/5">Vào thử (chế độ chạy trên máy)</button>
            </form>
          )}

          <p className="mt-7 font-serif text-[13px] italic text-on-dark/55">Lưu giữ từng khoảnh khắc</p>
        </div>
      </div>
    </main>
  );
}
