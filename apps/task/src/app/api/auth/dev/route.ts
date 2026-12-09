import { NextResponse, type NextRequest } from "next/server";
import { startSession } from "@/lib/auth";
import { devLoginEnabled } from "@/lib/session";

/** Chỉ dùng khi chạy thử trên máy (DEV_LOGIN=1), luôn tắt ở bản chạy thật. */
export async function POST(req: NextRequest) {
  if (!devLoginEnabled()) return new NextResponse("Not found", { status: 404 });
  await startSession("dev@localhost");
  return NextResponse.redirect(new URL("/", req.url), 303);
}
