import "server-only";

/**
 * Kiểm tra thư mục Google Drive của album đã chia sẻ công khai chưa,
 * bằng chính khoá API mà trang xem ảnh dùng (GOOGLE_API_KEY).
 */
export async function checkDriveFolder(folderId: string): Promise<{ ok: true; name: string } | { ok: false; error: string } | null> {
  const key = process.env.GOOGLE_API_KEY;
  if (!key) return null; // chưa có khoá thì bỏ qua bước kiểm tra
  const site = (process.env.SITE_ORIGINS ?? "https://mtkphotography.io.vn").split(",")[0].trim().replace(/\/$/, "");
  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(folderId)}?fields=id,name,mimeType&supportsAllDrives=true&key=${encodeURIComponent(key)}`;
  try {
    // Khoá thường bị giới hạn theo website, nên gửi kèm địa chỉ website.
    const res = await fetch(url, { headers: { Referer: `${site}/` }, cache: "no-store" });
    if (res.status === 404) {
      return { ok: false, error: "Google Drive không mở được thư mục này. Bạn chia sẻ thư mục ở chế độ “Bất kỳ ai có đường liên kết” rồi lưu lại nhé." };
    }
    if (!res.ok) {
      const j = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
      return { ok: false, error: `Google Drive báo lỗi: ${(j?.error?.message ?? String(res.status)).replace(/\.+$/, "")}. Kiểm tra lại khoá GOOGLE_API_KEY trên Vercel.` };
    }
    const f = (await res.json()) as { name: string; mimeType: string };
    if (f.mimeType !== "application/vnd.google-apps.folder") return { ok: false, error: "Link này là một file, không phải thư mục Drive." };
    return { ok: true, name: f.name };
  } catch {
    return null; // lỗi mạng: không chặn việc lưu
  }
}
