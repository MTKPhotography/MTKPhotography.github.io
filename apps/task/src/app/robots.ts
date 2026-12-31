import type { MetadataRoute } from "next";

/** Cho Messenger, Zalo, Facebook đọc link báo giá. Trang nào không muốn lên Google đã có thẻ noindex riêng. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/" } };
}
