import type { NextConfig } from "next";

// Bản chạy thật: ai mở bằng địa chỉ *.vercel.app thì chuyển sang tên miền chính (APP_URL),
// để luôn thấy crm.mtkphotography.io.vn. Không áp dụng cho /api (website và lịch tự động gọi vào)
// và cho bản xem trước (Preview).
const mainUrl = (process.env.APP_URL || "").replace(/\/$/, "");
const redirectVercelApp = process.env.VERCEL_ENV === "production" && /^https:\/\//.test(mainUrl) && !mainUrl.endsWith(".vercel.app");

const nextConfig: NextConfig = {
  async redirects() {
    if (!redirectVercelApp) return [];
    return [
      {
        source: "/:path((?!api(?:/|$)).*)",
        has: [{ type: "host", value: ".*\\.vercel\\.app" }],
        destination: `${mainUrl}/:path`,
        permanent: false,
      },
    ];
  },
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
