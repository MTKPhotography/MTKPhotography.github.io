/**
 * Mã tóm tắt danh sách album của lần build này (không chứa mã album nào).
 * Việc tự động mỗi 15 phút trên GitHub so mã này với MTK Manager: khác nhau (có album mới, đổi tên, đổi ảnh bìa...)
 * thì build lại website để album mới có trang riêng.
 */
import type { APIRoute } from "astro";
import { albumPreviews } from "../../lib/album-previews";

export const GET: APIRoute = async () => {
  const { hash } = await albumPreviews();
  return new Response(hash + "\n", { headers: { "Content-Type": "text/plain; charset=utf-8" } });
};
