import { and, eq, gte, inArray, sql } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { addOns, bookingRequests, servicePackages } from "@/db/schema";
import { isValidHm, isValidYmd, shortDate } from "@/lib/dates";
import { cors } from "@/lib/cors";
import { extractPhone } from "@/lib/text";
import { notify } from "@/lib/v2/notify";
import { freeSlots } from "@/lib/v2/public-booking";

/**
 * Form "Đặt lịch" trên website gửi vào đây. Mỗi lần gửi thành một Yêu cầu booking (Lịch chụp › Yêu cầu booking)
 * và một thông báo trong MTK Manager. Studio bấm Chấp nhận thì MTK Manager tạo khách hàng + lịch chụp ở milestone đầu tiên.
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
  /** Form mới: gói chụp, giờ, dịch vụ thêm */
  packageId: z.number().int().positive().optional(),
  time: str(5),
  addOns: z.array(z.object({ id: z.number().int().positive(), qty: z.number().int().min(1).max(99) })).max(20).optional().default([]),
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
    .from(bookingRequests)
    .where(and(eq(bookingRequests.phone, phone), gte(bookingRequests.createdAt, since)));
  const [{ total }] = await db.select({ total: sql<number>`count(*)::int` }).from(bookingRequests).where(gte(bookingRequests.createdAt, since));
  if (samePhone >= 3 || total >= 40) {
    return reply({ error: "Bạn đã gửi rồi, studio sẽ liên hệ sớm. Cần gấp thì nhắn Zalo giúp mình nhé." }, 429);
  }

  const wantedDate = isValidYmd(data.date) ? data.date : null;
  // Gói chụp (chỉ nhận gói đang hiện trên trang đặt lịch)
  const [pkg] = data.packageId
    ? await db
        .select()
        .from(servicePackages)
        .where(and(eq(servicePackages.id, data.packageId), eq(servicePackages.active, true), eq(servicePackages.showOnBooking, true)))
    : [];
  let wantedTime: string | null = null;
  if (pkg && wantedDate && data.time) {
    if (!isValidHm(data.time)) return reply({ error: "Giờ chụp chưa đúng" }, 400);
    const slots = await freeSlots(pkg.id, wantedDate);
    if (!slots?.includes(data.time)) return reply({ error: "Giờ này vừa có người đặt. Bạn chọn giờ khác giúp mình nhé." }, 409);
    wantedTime = data.time;
  }
  const allowed = pkg ? new Set(pkg.addOnIds) : new Set<number>();
  const wantedExtras = data.addOns.filter((x) => allowed.has(x.id));
  const extraRows = wantedExtras.length ? await db.select().from(addOns).where(and(inArray(addOns.id, wantedExtras.map((x) => x.id)), eq(addOns.active, true))) : [];
  const extras = wantedExtras.flatMap((x) => {
    const row = extraRows.find((r) => r.id === x.id);
    return row ? [{ id: row.id, name: row.name, qty: Math.min(x.qty, Math.max(1, row.maxQty)) }] : [];
  });

  const plan = pkg?.name || data.plan || data.package;
  const couple = data.partner ? `${data.name} & ${data.partner}` : data.name;
  const message = [
    data.partner && `Khách: ${couple}`,
    data.contact && `Liên hệ khác: ${data.contact}`,
    !pkg && plan && `Dịch vụ quan tâm: ${plan}`,
    data.location && `Địa điểm: ${data.location}`,
    data.budget && `Ngân sách dự kiến: ${data.budget}`,
    data.ready && `Sẵn sàng đặt: ${data.ready}`,
    data.source && `Biết studio qua: ${data.source}`,
    data.message && `\n${data.message}`,
  ]
    .filter(Boolean)
    .join("\n");

  await db.insert(bookingRequests).values({
    packageId: pkg?.id ?? null,
    packageName: plan || null,
    wantedDate,
    wantedTime,
    name: couple,
    phone,
    email: data.email || null,
    message: message || null,
    addOns: extras,
  });
  await notify(
    "booking_request",
    `Yêu cầu đặt lịch mới: ${couple}${plan ? ` · ${plan}` : ""}${wantedDate ? ` · ${shortDate(wantedDate, "0000")}${wantedTime ? ` ${wantedTime}` : ""}` : ""}`,
    "/lich-chup?section=yeu-cau",
  );

  return reply({ ok: true });
}
