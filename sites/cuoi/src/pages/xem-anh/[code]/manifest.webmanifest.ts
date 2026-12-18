/**
 * Manifest riêng từng album: khách bấm "Thêm vào màn hình chính" thì có biểu tượng MTK,
 * mở lên là thẳng album, toàn màn hình như một app (không còn thanh trình duyệt).
 */
import type { APIRoute } from "astro";
import { albumPreviews, type AlbumPreview } from "../../../lib/album-previews";

export async function getStaticPaths() {
  const { albums } = await albumPreviews();
  return albums.map((a) => ({ params: { code: a.code }, props: { album: a } }));
}

export const GET: APIRoute = ({ props }) => {
  const a = (props as { album: AlbumPreview }).album;
  const start = `/xem-anh/${a.code}/`;
  const body = {
    id: start,
    name: `${a.title} · MTK Fotography`,
    short_name: a.title.length > 14 ? "MTK Album" : a.title,
    start_url: start,
    scope: start,
    display: "standalone",
    background_color: "#100f0e",
    theme_color: "#100f0e",
    lang: "vi",
    icons: [
      { src: "/icons/album-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/album-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  };
  return new Response(JSON.stringify(body), { headers: { "Content-Type": "application/manifest+json" } });
};
