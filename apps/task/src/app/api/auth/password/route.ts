import { NextResponse, type NextRequest } from "next/server";
import { startSession } from "@/lib/auth";
import { appUrl } from "@/lib/google";
import { checkPassword } from "@/lib/password";
import { allowedEmails } from "@/lib/session";
import { deleteSetting, getSetting, setSetting } from "@/lib/settings";

const MAX_FAILS = 8;
const WINDOW_MS = 15 * 60_000;

function back(code: string) {
  return NextResponse.redirect(`${appUrl()}/login?loi=${code}`, 303);
}

/** Đăng nhập bằng tên đăng nhập + mật khẩu Admin (đặt trong Cài đặt). */
export async function POST(req: NextRequest) {
  const fd = await req.formData().catch(() => null);
  const username = String(fd?.get("username") ?? "").trim();
  const password = String(fd?.get("password") ?? "");
  if (!username || !password) return back("thieu");

  const admin = await getSetting("admin");
  if (!admin) return back("chua-dat-mat-khau");

  const now = Date.now();
  let fails = await getSetting("loginFails");
  if (fails && now - fails.since > WINDOW_MS) fails = null;
  if (fails && fails.count >= MAX_FAILS) return back("tam-khoa");

  const ok = username.toLowerCase() === admin.username.toLowerCase() && (await checkPassword(password, admin.hash));
  if (!ok) {
    await setSetting("loginFails", { count: (fails?.count ?? 0) + 1, since: fails?.since ?? now });
    await new Promise((r) => setTimeout(r, 700));
    return back("sai-mat-khau");
  }
  if (fails) await deleteSetting("loginFails");
  // Phiên Admin dùng chung danh tính với chủ studio (email đầu tiên được phép).
  await startSession(allowedEmails()[0] ?? "admin");
  return NextResponse.redirect(`${appUrl()}/`, 303);
}
