import { and, desc, eq, gte, sql } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { albumSelections, albums, tasks } from "@/db/schema";
import { isAlbumOpen, lightroomList, normalizeCode } from "@/lib/album";
import { cors } from "@/lib/cors";
import { todayYmd } from "@/lib/dates";

/**
 * Khách bấm "Gửi studio" trên trang xem ảnh. Lưu danh sách ảnh đã chọn và tạo
 * (hoặc cập nhật) một việc "Khách chọn ảnh" trong CRM để studio xử lý.
 */

export function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: cors(req, "GET, POST, OPTIONS") });
}

const Body = z.object({
  files: z.array(z.string().trim().min(1).max(200)).min(1, "Bạn chưa chọn ảnh nào").max(3000),
  note: z.string().trim().max(2000).optional().default(""),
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
  if (album.maxSelect && files.length > album.maxSelect) {
    return reply({ error: `Bạn chỉ được chọn tối đa ${album.maxSelect} ảnh (đang chọn ${files.length}).` }, 400);
  }

  const since = new Date(Date.now() - 60 * 60_000);
  const [{ recent }] = await db
    .select({ recent: sql<number>`count(*)::int` })
    .from(albumSelections)
    .where(and(eq(albumSelections.albumId, album.id), gte(albumSelections.createdAt, since)));
  if (recent >= 20) return reply({ error: "Bạn gửi nhiều lần quá, đợi một lát rồi gửi lại giúp mình nhé." }, 429);

  const title = `Khách chọn ảnh: ${album.title} · ${files.length} ảnh`;
  const description = [
    `Album ${album.code}`,
    `Khách đã chọn ${files.length} ảnh${album.maxSelect ? ` (tối đa ${album.maxSelect})` : ""}.`,
    data.note && `\nLời nhắn của khách:\n${data.note}`,
    `\nDanh sách để lọc trong Lightroom (Library Filter → Text → Filename → Contains):\n${lightroomList(files)}`,
  ]
    .filter(Boolean)
    .join("\n");

  // Lần gửi trước còn chưa xử lý thì cập nhật luôn việc đó, khỏi tạo việc trùng.
  const [prev] = await db
    .select({ taskId: albumSelections.taskId, status: tasks.status })
    .from(albumSelections)
    .leftJoin(tasks, eq(tasks.id, albumSelections.taskId))
    .where(eq(albumSelections.albumId, album.id))
    .orderBy(desc(albumSelections.createdAt))
    .limit(1);

  let taskId: string;
  if (prev?.taskId && prev.status === "todo") {
    taskId = prev.taskId;
    await db
      .update(tasks)
      .set({ title, description, dueDate: todayYmd(), updatedAt: new Date() })
      .where(eq(tasks.id, taskId));
  } else {
    const [row] = await db
      .insert(tasks)
      .values({
        title,
        description,
        customerName: album.customerName,
        phone: album.phone,
        dueDate: todayYmd(),
        source: "web",
      })
      .returning({ id: tasks.id });
    taskId = row.id;
  }

  await db.insert(albumSelections).values({ albumId: album.id, files, note: data.note || null, taskId });
  return reply({ ok: true, count: files.length });
}
