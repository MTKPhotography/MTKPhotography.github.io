import type { NextRequest } from "next/server";

/** Các website được phép gọi API công khai (form đặt lịch, trang xem ảnh). */
export function allowedOrigins() {
  return (process.env.SITE_ORIGINS ?? "https://mtkphotography.io.vn")
    .split(",")
    .map((s) => s.trim().replace(/\/$/, ""))
    .filter(Boolean);
}

export function cors(req: NextRequest, methods = "POST, OPTIONS") {
  const origin = req.headers.get("origin") ?? "";
  const headers: Record<string, string> = { Vary: "Origin" };
  if (allowedOrigins().includes(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = methods;
    headers["Access-Control-Allow-Headers"] = "Content-Type";
    headers["Access-Control-Max-Age"] = "86400";
  }
  return headers;
}
