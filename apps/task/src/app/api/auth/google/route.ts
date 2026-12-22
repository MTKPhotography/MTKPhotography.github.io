import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { appUrl, buildAuthUrl, googleConfigured } from "@/lib/google";
import { getSetting } from "@/lib/settings";

export async function GET(req: NextRequest) {
  if (!googleConfigured()) {
    return NextResponse.redirect(new URL("/login?loi=chua-cau-hinh", req.url));
  }
  // Google luôn trả về địa chỉ chính (APP_URL). Nếu bắt đầu đăng nhập từ địa chỉ khác
  // (vd. mtk-crm-ten.vercel.app) thì mã kiểm tra nằm ở tên miền kia và bị báo "hết phiên".
  // Chuyển sang địa chỉ chính trước rồi mới bắt đầu.
  const main = new URL(appUrl());
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (host && host !== main.host) {
    return NextResponse.redirect(`${main.origin}/api/auth/google${req.nextUrl.search}`);
  }
  const state = crypto.randomUUID();
  const store = await cookies();
  store.set("mtk_oauth_state", state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  // Lần đầu (chưa có refresh token) hoặc khi bấm "Kết nối lại" thì xin quyền đầy đủ.
  const tokens = await getSetting("google").catch(() => null);
  const forceConsent = !tokens?.refreshToken || req.nextUrl.searchParams.has("connect");
  return NextResponse.redirect(buildAuthUrl(state, forceConsent, req.nextUrl.searchParams.has("gmail")));
}
