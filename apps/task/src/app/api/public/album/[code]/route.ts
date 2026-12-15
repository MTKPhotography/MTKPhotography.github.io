import { desc, eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db";
import { albumSelections, albums } from "@/db/schema";
import { albumExpiresAt, isAlbumOpen, normalizeCode } from "@/lib/album";
import { cors } from "@/lib/cors";

/**
 * Trang xem ảnh trên website (/xem-anh/?k=MTK-XXXXXX) gọi vào đây để biết album
 * nằm ở thư mục Drive nào. Danh sách ảnh do trình duyệt của khách tự đọc từ Drive.
 */

export function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: cors(req, "GET, POST, OPTIONS") });
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const headers = { ...cors(req, "GET, POST, OPTIONS"), "Cache-Control": "no-store" };
  const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers });

  const code = normalizeCode((await params).code);
  if (!code) return reply({ error: "Bạn nhập mã album giúp mình nhé" }, 400);

  const db = await getDb();
  const [album] = await db.select().from(albums).where(eq(albums.code, code)).limit(1);
  if (!album) return reply({ error: "Không tìm thấy album. Bạn kiểm tra lại mã studio đã gửi nhé." }, 404);
  if (!isAlbumOpen(album)) {
    return reply({ error: "Album đã hết hạn lưu trữ. Bạn nhắn studio nếu cần xem lại nhé.", expired: true }, 410);
  }

  if (album.pin && req.nextUrl.searchParams.get("pin") !== album.pin) {
    return reply({ error: "Album này cần mã PIN", needPin: true }, 401);
  }

  const apiKey = process.env.GOOGLE_API_KEY;
  if (!apiKey) return reply({ error: "Studio chưa cài đặt xong phần xem ảnh. Bạn thử lại sau nhé." }, 503);

  const [last] = await db
    .select({ files: albumSelections.files, createdAt: albumSelections.createdAt })
    .from(albumSelections)
    .where(eq(albumSelections.albumId, album.id))
    .orderBy(desc(albumSelections.createdAt))
    .limit(1);

  return reply({
    code: album.code,
    title: album.title,
    note: album.subtitle,
    category: album.category,
    shootDate: album.shootDate,
    folderId: album.driveFolderId,
    apiKey,
    keepDays: album.keepDays,
    expiresAt: albumExpiresAt(album).toISOString(),
    allowSelect: album.allowSelect,
    allowDownload: album.allowDownload,
    lastSelection: last ? { files: last.files, at: last.createdAt.toISOString() } : null,
  });
}
