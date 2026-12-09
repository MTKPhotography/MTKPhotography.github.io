import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { startSession } from "@/lib/auth";
import { appUrl, emailFromIdToken, exchangeCode } from "@/lib/google";
import { allowedEmails } from "@/lib/session";
import { getSetting, setSetting } from "@/lib/settings";

function fail(code: string) {
  return NextResponse.redirect(`${appUrl()}/login?loi=${code}`);
}

export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const store = await cookies();
  const expected = store.get("mtk_oauth_state")?.value;
  store.delete("mtk_oauth_state");

  if (params.get("error")) return fail("huy");
  const code = params.get("code");
  if (!code || !expected || params.get("state") !== expected) return fail("phien");

  let tokens;
  try {
    tokens = await exchangeCode(code);
  } catch {
    return fail("google");
  }
  const who = emailFromIdToken(tokens.id_token);
  if (!who || !who.verified) return fail("google");
  const allowed = allowedEmails();
  if (!allowed.includes(who.email)) return fail("khong-duoc-phep");

  // Lưu quyền truy cập lịch. Google chỉ trả refresh token khi xin quyền lần đầu / xin lại.
  const prev = await getSetting("google");
  const refreshToken = tokens.refresh_token ?? prev?.refreshToken;
  const hasCalendarScope = (tokens.scope ?? "").includes("calendar");
  if (refreshToken && hasCalendarScope) {
    await setSetting("google", {
      refreshToken,
      accessToken: tokens.access_token,
      expiresAt: Date.now() + tokens.expires_in * 1000,
      email: who.email,
    });
  }

  await startSession(who.email);
  return NextResponse.redirect(`${appUrl()}/`);
}
