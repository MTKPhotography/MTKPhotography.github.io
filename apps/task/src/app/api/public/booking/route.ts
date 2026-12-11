import { and, eq, gte, sql } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { taskGroups, tasks } from "@/db/schema";
import { isValidYmd, shortDate, todayYmd } from "@/lib/dates";
import { cors } from "@/lib/cors";
import { pushTask } from "@/lib/sync";
import { extractPhone, guessGroupId } from "@/lib/text";

/**
 * Form "Đặt lịch" trên website gửi vào đây. Mỗi yêu cầu thành một việc
 * "Tư vấn khách" hạn hôm nay, mức Gấp, để bạn liên hệ tư vấn. Khách chốt thì bấm "Tạo hợp đồng" trong việc đó.
 * Ngày khách muốn chụp ghi trong tên việc và ghi chú (chưa đưa lên lịch vì chưa chốt).
 */

export function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: cors(req) });
}

const str = (max: number) => z.string().trim().max(max).optional().default("");

const Booking = z.object({
  name: z.string().trim().min(1, "Bạn cho mình xin tên nhé").max(120),
  partner: str(120),
  email: z.union([z.literal(""), z.string().trim().email("Email chưa đúng").max(200)]).optional().default(""),
  phone: z.string().trim().min(8, "Số điện thoại chưa đúng").max(30),
  contact: str(300),
  plan: str(120),
  date: str(10),
  budget: str(200),
  ready: str(120),
  source: str(120),
  /** Các ô của form cũ, vẫn nhận để trang cũ trong bộ nhớ đệm không bị lỗi. */
  package: str(120),
  location: str(300),
  message: str(3000),
  /** Ô ẩn chống spam: người thật không điền. */
  website: str(200),
});

export async function POST(req: NextRequest) {
  const headers = cors(req);
  const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers });

  if (!headers["Access-Control-Allow-Origin"]) return reply({ error: "Nguồn gửi không hợp lệ" }, 403);

  let data: z.infer<typeof Booking>;
  try {
    const parsed = Booking.safeParse(await req.json());
    if (!parsed.success) return reply({ error: parsed.error.issues[0]?.message ?? "Thông tin chưa hợp lệ" }, 400);
    data = parsed.data;
  } catch {
    return reply({ error: "Thông tin chưa hợp lệ" }, 400);
  }
  // Bot điền ô ẩn: giả vờ thành công, không lưu.
  if (data.website) return reply({ ok: true });

  const phone = extractPhone(data.phone);
  if (!phone) return reply({ error: "Số điện thoại chưa đúng, bạn kiểm tra lại giúp mình nhé" }, 400);

  const db = await getDb();
  const since = new Date(Date.now() - 60 * 60_000);
  const [{ samePhone }] = await db
    .select({ samePhone: sql<number>`count(*)::int` })
    .from(tasks)
    .where(and(eq(tasks.source, "web"), eq(tasks.phone, phone), gte(tasks.createdAt, since)));
  const [{ total }] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(tasks)
    .where(and(eq(tasks.source, "web"), gte(tasks.createdAt, since)));
  if (samePhone >= 3 || total >= 40) {
    return reply({ error: "Bạn đã gửi rồi, studio sẽ liên hệ sớm. Cần gấp thì nhắn Zalo giúp mình nhé." }, 429);
  }

  const wantedDate = isValidYmd(data.date) ? data.date : null;
  const groups = await db.select().from(taskGroups);
  const plan = data.plan || data.package;
  const couple = data.partner ? `${data.name} & ${data.partner}` : data.name;
  const notes = [
    "Yêu cầu đặt lịch từ website.",
    `Khách: ${couple}`,
    data.email && `Email: ${data.email}`,
    data.contact && `Liên hệ khác: ${data.contact}`,
    plan && `Kế hoạch: ${plan}`,
    wantedDate && `Ngày: ${shortDate(wantedDate, "0000")}`,
    data.budget && `Ngân sách dự kiến: ${data.budget}`,
    data.ready && `Sẵn sàng đặt: ${data.ready}`,
    data.source && `Biết studio qua: ${data.source}`,
    data.location && `Địa điểm: ${data.location}`,
    data.message && `\nLời nhắn:\n${data.message}`,
  ]
    .filter(Boolean)
    .join("\n");

  const [row] = await db
    .insert(tasks)
    .values({
      title: `Tư vấn khách: ${couple}${plan ? ` · ${plan}` : ""}${wantedDate ? ` · ${shortDate(wantedDate, "0000")}` : ""}`,
      description: notes,
      customerName: couple,
      phone,
      address: data.location || null,
      dueDate: todayYmd(),
      priority: "high",
      source: "web",
      groupId: guessGroupId(`${plan} ${data.message}`, groups),
    })
    .returning({ id: tasks.id });
  await pushTask(row.id);

  return reply({ ok: true });
}
