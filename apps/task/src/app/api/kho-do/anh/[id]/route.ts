import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { itemPhotos } from "@/db/schema";
import { getAccess } from "@/lib/v2/access";

/** Ảnh món đồ trong kho (chỉ người trong studio xem). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getAccess())) return new NextResponse(null, { status: 401 });
  const id = Number((await params).id);
  if (!id) return new NextResponse(null, { status: 404 });
  const db = await getDb();
  const [p] = await db.select().from(itemPhotos).where(eq(itemPhotos.id, id));
  if (!p) return new NextResponse(null, { status: 404 });
  return new NextResponse(new Uint8Array(Buffer.from(p.data, "base64")), {
    headers: { "Content-Type": p.mime, "Cache-Control": "private, max-age=86400, immutable" },
  });
}
