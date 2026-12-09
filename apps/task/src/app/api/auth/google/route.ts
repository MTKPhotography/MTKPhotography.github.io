import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { buildAuthUrl, googleConfigured } from "@/lib/google";
import { getSetting } from "@/lib/settings";

export async function GET(req: NextRequest) {
  if (!googleConfigured()) {
    return NextResponse.redirect(new URL("/login?loi=chua-cau-hinh", req.url));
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
  return NextResponse.redirect(buildAuthUrl(state, forceConsent));
}
