import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { syncIfStale } from "@/lib/sync";
import { withTimeout } from "@/lib/timeout";

export const maxDuration = 30;

/** Gọi khi mở app: đồng bộ nếu lần trước đã lâu hơn 3 phút. */
export async function POST() {
  if (!(await getUser())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const result = await withTimeout(syncIfStale(3), 25_000, "api/sync");
    const changed = result ? result.created + result.updated + result.cancelled > 0 : false;
    return NextResponse.json({ ok: true, ran: Boolean(result), changed });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message });
  }
}
