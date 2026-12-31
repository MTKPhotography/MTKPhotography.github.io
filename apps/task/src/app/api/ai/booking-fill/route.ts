import { NextResponse, type NextRequest } from "next/server";
import { AiNotConfiguredError, AiRefusedError, extractBooking, type IntakeImage } from "@/lib/ai";
import { isValidHm, isValidYmd } from "@/lib/dates";
import { extractPhone, matchByName, phoneDigits } from "@/lib/text";
import { requireAccess } from "@/lib/v2/access";
import { bookingFormData } from "@/lib/v2/form-data";

export const maxDuration = 120;

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const MAX_IMAGES = 8;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Kết quả đã khớp với dữ liệu MTK Manager, để form Tạo lịch chụp điền thẳng vào. */
export type BookingFill = {
  summary: string;
  title: string;
  clientId: string | null;
  newClient: { name: string; phone: string; email: string } | null;
  packageId: number | null;
  price: number | null;
  sessions: { date: string; time: string; endTime: string; address: string; brideAddress: string; groomAddress: string }[];
  extras: { addOnId: number | null; name: string; qty: number; price: number; cost: number }[];
  notes: string;
  uncertain: string | null;
};

export async function POST(req: NextRequest) {
  await requireAccess({ staff: true });

  const form = await req.formData();
  const text = String(form.get("text") ?? "").slice(0, 60_000);
  const files = form.getAll("images").filter((f): f is File => f instanceof File && f.size > 0);
  if (!text.trim() && files.length === 0) return NextResponse.json({ error: "Dán đoạn chat hoặc chọn ảnh trước nhé" }, { status: 400 });
  if (files.length > MAX_IMAGES) return NextResponse.json({ error: `Tối đa ${MAX_IMAGES} ảnh mỗi lần` }, { status: 400 });

  const images: IntakeImage[] = [];
  for (const f of files) {
    if (!IMAGE_TYPES.has(f.type)) return NextResponse.json({ error: `Không đọc được tệp ${f.name}: chỉ nhận ảnh JPG, PNG, WEBP` }, { status: 400 });
    if (f.size > MAX_IMAGE_BYTES) return NextResponse.json({ error: `Ảnh ${f.name} lớn quá (tối đa 5MB)` }, { status: 400 });
    images.push({ mediaType: f.type as IntakeImage["mediaType"], data: Buffer.from(await f.arrayBuffer()).toString("base64") });
  }

  const data = await bookingFormData();
  try {
    const r = await extractBooking({ text, images, packages: data.packages.map((p) => p.name), addOns: data.addOns.map((a) => a.name) });

    const pkg = matchByName(r.package, data.packages);
    const phone = extractPhone(r.phone) ?? r.phone?.trim() ?? "";
    // Khách có sẵn: trùng số điện thoại trước, rồi trùng tên.
    const digits = phone ? phoneDigits(phone) : "";
    const byPhone = digits ? data.clients.find((c) => c.phone && phoneDigits(c.phone) === digits) : undefined;
    const indexed = data.clients.map((c, i) => ({ id: i, name: c.name }));
    const byName = !digits && r.client_name ? matchByName(r.client_name, indexed) : null;
    const existing = byPhone ?? (byName ? data.clients[byName.id] : undefined);

    const labels = r.sessions.map((s, i) => (s.label ? `Buổi ${i + 1}: ${s.label}` : null)).filter(Boolean);
    const notes = [labels.length ? labels.join("\n") : null, r.deposit ? `Cọc: ${new Intl.NumberFormat("vi-VN").format(r.deposit)} ₫` : null, r.notes]
      .filter(Boolean)
      .join("\n");

    const fill: BookingFill = {
      summary: r.summary,
      title: r.title,
      clientId: existing?.id ?? null,
      newClient: !existing && r.client_name ? { name: r.client_name, phone, email: r.email ?? "" } : null,
      packageId: pkg?.id ?? null,
      price: r.price ?? pkg?.price ?? null,
      sessions: r.sessions.map((s) => ({
        date: isValidYmd(s.date) ? s.date : "",
        time: isValidHm(s.time) ? s.time : "",
        endTime: isValidHm(s.end_time) ? s.end_time : "",
        address: s.address ?? "",
        brideAddress: s.bride_address ?? "",
        groomAddress: s.groom_address ?? "",
      })),
      extras: r.extras.map((e) => {
        const a = matchByName(e.name, data.addOns);
        return { addOnId: a?.id ?? null, name: a?.name ?? e.name, qty: Math.max(1, e.qty || 1), price: e.price ?? a?.price ?? 0, cost: a?.cost ?? 0 };
      }),
      notes,
      uncertain: r.uncertain,
    };
    return NextResponse.json(fill);
  } catch (err) {
    if (err instanceof AiNotConfiguredError) {
      return NextResponse.json({ error: "Chưa cài API key AI (ANTHROPIC_API_KEY). Thêm key trên Vercel rồi thử lại." }, { status: 400 });
    }
    if (err instanceof AiRefusedError) return NextResponse.json({ error: err.message }, { status: 400 });
    console.error("[booking-fill]", err);
    return NextResponse.json({ error: "AI đang bận hoặc gặp lỗi, bạn thử lại sau ít phút nhé." }, { status: 502 });
  }
}
