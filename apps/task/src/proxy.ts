import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

/** Chặn sớm: chưa đăng nhập thì chuyển về /login. (Mỗi trang và action vẫn tự kiểm tra lại.) */
export async function proxy(req: NextRequest) {
  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (session) return NextResponse.next();
  if (req.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const url = new URL("/login", req.url);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    "/((?!login|offline|bang-gia|tho/|api/auth|api/cms|api/cron|api/public|_next/static|_next/image|manifest.webmanifest|sw.js|icons|favicon.ico|apple-icon.png|icon.png|logo-light.png|og-bang-gia.jpg|og-bao-gia.jpg|robots.txt).*)",
  ],
};
