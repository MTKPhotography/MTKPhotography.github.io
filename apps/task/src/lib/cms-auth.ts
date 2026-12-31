import "server-only";
import { allowedOrigins } from "@/lib/cors";
import { appUrl } from "@/lib/google";

/**
 * Đăng nhập GitHub cho trang quản trị website (mtkphotography.io.vn/admin, dùng Sveltia CMS).
 * MTK Manager đứng giữa để giữ bí mật của GitHub OAuth App, website tĩnh không giữ được.
 */
export const CMS_STATE_COOKIE = "mtk_cms_state";

export function cmsClient() {
  const id = process.env.GITHUB_OAUTH_CLIENT_ID;
  const secret = process.env.GITHUB_OAUTH_CLIENT_SECRET;
  return id && secret ? { id, secret } : null;
}

export const cmsCallbackUrl = () => `${appUrl()}/api/cms/callback`;

/** Trang nhỏ trong cửa sổ bật lên: trả kết quả cho trang /admin rồi tự đóng. */
export function cmsResultPage(result: { token: string } | { error: string }) {
  const ok = "token" in result;
  const message = `authorization:github:${ok ? "success" : "error"}:${JSON.stringify(
    ok ? { provider: "github", token: result.token } : { provider: "github", error: result.error },
  )}`;
  const origins = allowedOrigins();
  const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Đăng nhập quản trị</title>
<style>body{font:15px system-ui,sans-serif;background:#141312;color:#f1ece4;display:grid;place-items:center;min-height:100vh;margin:0;text-align:center}</style></head>
<body><p>${ok ? "Đăng nhập thành công, đang quay lại trang quản trị…" : "Chưa đăng nhập được: " + escapeHtml(result.error)}</p>
<script>
(function () {
  var allowed = ${JSON.stringify(origins)};
  var msg = ${JSON.stringify(message)};
  window.addEventListener("message", function (e) {
    if (allowed.indexOf(e.origin) === -1) return;
    if (e.data === "authorizing:github") {
      window.opener && window.opener.postMessage(msg, e.origin);
      ${ok ? "setTimeout(function () { window.close(); }, 400);" : ""}
    }
  });
  if (window.opener) window.opener.postMessage("authorizing:github", "*");
})();
</script></body></html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
