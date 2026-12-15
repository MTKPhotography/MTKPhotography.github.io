import { NextResponse, type NextRequest } from "next/server";
import { cors } from "@/lib/cors";
import { freeSlots, publicBookingOptions } from "@/lib/v2/public-booking";

/**
 * Form đặt lịch trên website đọc ở đây:
 * - không tham số: danh sách gói chụp (bật "Hiện trên trang đặt lịch") và dịch vụ thêm của từng gói;
 * - ?goi=<id>&ngay=YYYY-MM-DD: các giờ còn trống của gói đó trong ngày đó.
 */
export function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: cors(req, "GET, OPTIONS") });
}

export async function GET(req: NextRequest) {
  const headers = { ...cors(req, "GET, OPTIONS"), "Cache-Control": "no-store" };
  const sp = req.nextUrl.searchParams;
  const goi = Number(sp.get("goi"));
  const ngay = sp.get("ngay") ?? "";
  if (goi && ngay) {
    const slots = await freeSlots(goi, ngay);
    if (!slots) return NextResponse.json({ error: "Gói hoặc ngày không hợp lệ" }, { status: 400, headers });
    return NextResponse.json({ slots }, { headers });
  }
  return NextResponse.json(await publicBookingOptions(), { headers });
}
