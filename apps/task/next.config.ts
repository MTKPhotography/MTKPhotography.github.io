import type { NextConfig } from "next";

// Bản chạy thật: ai mở bằng địa chỉ *.vercel.app thì chuyển sang tên miền chính (APP_URL),
// để luôn thấy crm.mtkphotography.io.vn. Không áp dụng cho /api (website và lịch tự động gọi vào)
// và cho bản xem trước (Preview).
const mainUrl = (process.env.APP_URL || "").replace(/\/$/, "");
const redirectVercelApp = process.env.VERCEL_ENV === "production" && /^https:\/\//.test(mainUrl) && !mainUrl.endsWith(".vercel.app");

const nextConfig: NextConfig = {
  async redirects() {
    // Trang cũ đã gộp vào bản mới
    const moved = [
      { source: "/luong", destination: "/tai-chinh?section=bang-luong", permanent: false },
      { source: "/nhan-su/:path*", destination: "/tai-chinh?section=nhan-su", permanent: false },
      { source: "/bao-gia/:path*", destination: "/lich-chup?section=goi-chup", permanent: false },
      { source: "/lich", destination: "/lich-chup", permanent: false },
    ];
    if (!redirectVercelApp) return moved;
    return [
      ...moved,
      {
        source: "/:path((?!api(?:/|$)).*)",
        has: [{ type: "host", value: ".*\\.vercel\\.app" }],
        destination: `${mainUrl}/:path`,
        permanent: false,
      },
    ];
  },
  // Ảnh món đồ (đã nén) gửi kèm form
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  serverExternalPackages: ["@electric-sql/pglite"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
