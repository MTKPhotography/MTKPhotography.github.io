import { NextResponse, type NextRequest } from "next/server";
import { GoogleNotConnectedError } from "@/lib/google";
import { syncCalendar } from "@/lib/sync";

/** Được GitHub Actions gọi mỗi 15 phút (xem .github/workflows/mtk-task-sync.yml). */
export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const result = await syncCalendar();
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof GoogleNotConnectedError) {
      return NextResponse.json({ ok: false, skipped: "google-not-connected" });
    }
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 500 });
  }
}
