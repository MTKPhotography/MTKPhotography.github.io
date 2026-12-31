import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { CMS_STATE_COOKIE, cmsCallbackUrl, cmsClient, cmsResultPage } from "@/lib/cms-auth";

/** Bước 2: GitHub trả về đây, đổi mã lấy khoá rồi chuyển cho trang /admin. */
export async function GET(req: NextRequest) {
  const client = cmsClient();
  if (!client) return cmsResultPage({ error: "MTK Manager chưa cấu hình đăng nhập GitHub." });
  const store = await cookies();
  const expected = store.get(CMS_STATE_COOKIE)?.value;
  store.delete(CMS_STATE_COOKIE);
  const p = req.nextUrl.searchParams;
  if (p.get("error")) return cmsResultPage({ error: "Bạn đã huỷ đăng nhập GitHub." });
  const code = p.get("code");
  if (!code || !expected || p.get("state") !== expected) {
    return cmsResultPage({ error: "Phiên đăng nhập hết hạn, đóng cửa sổ này và thử lại." });
  }
  try {
    const res = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ client_id: client.id, client_secret: client.secret, code, redirect_uri: cmsCallbackUrl() }),
    });
    const data = (await res.json()) as { access_token?: string; error_description?: string };
    if (!data.access_token) return cmsResultPage({ error: data.error_description || "GitHub không trả khoá đăng nhập." });
    return cmsResultPage({ token: data.access_token });
  } catch {
    return cmsResultPage({ error: "Không kết nối được GitHub, thử lại sau." });
  }
}
