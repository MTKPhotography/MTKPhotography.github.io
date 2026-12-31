import { and, eq, gte, isNull, sql } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { albumSelections, albums, todos } from "@/db/schema";
import { notify } from "@/lib/v2/notify";
import { isAlbumOpen, normalizeCode } from "@/lib/album";
import { cors } from "@/lib/cors";
import { todayYmd } from "@/lib/dates";

/**
 * Khách bấm "Gửi studio" trên trang xem ảnh. Lưu danh sách ảnh đã chọn, tạo (hoặc cập nhật)
 * một việc cần làm trên Tổng quan, chuyển album sang bước Studio sửa và báo chuông trong MTK Manager.
 */

export function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: cors(req, "GET, POST, OPTIONS") });
}

const Body = z.object({
  files: z.array(z.string().trim().min(1).max(200)).min(1, "Bạn chưa chọn ảnh nào").max(10000),
  note: z.string().trim().max(2000).optional().default(""),
  pin: z.string().max(20).optional(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const headers = cors(req, "GET, POST, OPTIONS");
  const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers });
  if (!headers["Access-Control-Allow-Origin"]) return reply({ error: "Nguồn gửi không hợp lệ" }, 403);

  let data: z.infer<typeof Body>;
  try {
    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) return reply({ error: parsed.error.issues[0]?.message ?? "Danh sách chưa hợp lệ" }, 400);
    data = parsed.data;
  } catch {
    return reply({ error: "Danh sách chưa hợp lệ" }, 400);
  }
  const files = [...new Set(data.files)];

  const db = await getDb();
  const code = normalizeCode((await params).code);
  const [album] = await db.select().from(albums).where(eq(albums.code, code)).limit(1);
  if (!album || !isAlbumOpen(album)) return reply({ error: "Album không còn mở. Bạn nhắn studio giúp mình nhé." }, 404);
  if (!album.allowSelect) return reply({ error: "Album này không dùng chức năng chọn ảnh." }, 400);
  if (album.pin && data.pin !== album.pin) return reply({ error: "Mã PIN chưa đúng. Bạn tải lại trang và nhập lại nhé.", needPin: true }, 401);

  const since = new Date(Date.now() - 60 * 60_000);
  const [{ recent }] = await db
    .select({ recent: sql<number>`count(*)::int` })
    .from(albumSelections)
    .where(and(eq(albumSelections.albumId, album.id), gte(albumSelections.createdAt, since)));
  if (recent >= 20) return reply({ error: "Bạn gửi nhiều lần quá, đợi một lát rồi gửi lại giúp mình nhé." }, 429);

  const title = `Khách chọn ảnh: ${album.title} · ${files.length} ảnh`;
  const note = [`Album ${album.code}`, data.note && `Lời nhắn của khách: ${data.note}`].filter(Boolean).join("\n");

  // Việc cần làm trên Tổng quan: lần gửi trước còn chưa xong thì cập nhật luôn, khỏi tạo trùng.
  const [prev] = await db
    .select({ todoId: todos.id })
    .from(todos)
    .where(and(eq(todos.legacyKey, `album-pick:${album.id}`), isNull(todos.doneAt)))
    .limit(1);
  if (prev) await db.update(todos).set({ title, note, dueDate: todayYmd() }).where(eq(todos.id, prev.todoId));
  else {
    // legacy_key là duy nhất: việc cũ đã xong thì bỏ khoá để tạo việc mới
    await db.update(todos).set({ legacyKey: null }).where(eq(todos.legacyKey, `album-pick:${album.id}`));
    await db.insert(todos).values({ title, note, dueDate: todayYmd(), bookingId: album.bookingId, legacyKey: `album-pick:${album.id}` });
  }

  await db.insert(albumSelections).values({ albumId: album.id, files, note: data.note || null });
  // Khách đã chọn xong: chuyển sang bước Studio sửa ảnh
  if (album.stage === "not_started" || album.stage === "selecting") await db.update(albums).set({ stage: "editing", updatedAt: new Date() }).where(eq(albums.id, album.id));
  await notify("album_selected", title, `/album/${album.id}`);
  return reply({ ok: true, count: files.length });
}
