import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { CMS_STATE_COOKIE, cmsCallbackUrl, cmsClient, cmsResultPage } from "@/lib/cms-auth";

/** Bước 1: trang /admin mở cửa sổ này, chuyển sang GitHub để đăng nhập. */
export async function GET() {
  const client = cmsClient();
  if (!client) return cmsResultPage({ error: "MTK Manager chưa có GITHUB_OAUTH_CLIENT_ID / GITHUB_OAUTH_CLIENT_SECRET." });
  const state = crypto.randomUUID();
  (await cookies()).set(CMS_STATE_COOKIE, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/cms",
    maxAge: 600,
  });
  const url = new URL("https://github.com/login/oauth/authorize");
  url.searchParams.set("client_id", client.id);
  url.searchParams.set("redirect_uri", cmsCallbackUrl());
  url.searchParams.set("scope", "repo,user");
  url.searchParams.set("state", state);
  return NextResponse.redirect(url);
}
