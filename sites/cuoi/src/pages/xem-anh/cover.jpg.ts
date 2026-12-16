/** Ảnh xem trước của trang xem ảnh chung (/xem-anh/?k=...): logo studio trên nền tối, 1200×630. */
import type { APIRoute } from "astro";
import { studioImage } from "../../lib/album-previews";

export const GET: APIRoute = async () =>
  new Response(new Uint8Array(await studioImage()), { headers: { "Content-Type": "image/jpeg" } });
