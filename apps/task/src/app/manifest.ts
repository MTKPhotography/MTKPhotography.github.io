import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MTK Manager",
    short_name: "MTK Manager",
    description: "Quản lý công việc studio MTK Fotography",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#09090b",
    theme_color: "#09090b",
    lang: "vi",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Thêm công việc", url: "/viec/moi" },
      ...(process.env.ANTHROPIC_API_KEY ? [{ name: "Nhập nhanh", url: "/nhap-nhanh" }] : []),
      { name: "Lịch", url: "/lich" },
    ],
  };
}
