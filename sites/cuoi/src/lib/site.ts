import site from "../data/site.json";
import { img } from "./images";
import type { Brand, NavItem } from "@photo/theme/components/BaseLayout.astro";

export const brand: Brand = {
  name: site.brandName,
  logo: img(site.logo),
  logoLight: img(site.logoLight),
  logoStack: img(site.logoStack),
  phone: site.phone,
  zalo: site.zalo,
  area: site.area,
  footerQuote: site.footerQuote,
};

export const nav: NavItem[] = [
  { label: "Album", href: "/album/" },
  { label: "Bảng giá", href: "/bang-gia/" },
  { label: "Bài viết", href: "/bai-viet/" },
  { label: "Chọn ảnh", href: "/chon-anh/" },
  // Lối vào app quản lý khách hàng (MTK CRM) cho studio
  ...(site.taskUrl ? [{ label: "CRM", href: site.taskUrl }] : []),
];

/** Nút nổi bật trên menu */
export const cta: NavItem = { label: "Đặt lịch", href: "/dat-lich/" };

export { site };

export const formatDate = (d: Date) =>
  d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" }).replace(/\//g, ".");

// Thông tin doanh nghiệp địa phương cho Google (cập nhật khi có tên chính thức)
export const localBusiness = {
  "@context": "https://schema.org",
  "@type": "ProfessionalService",
  name: site.brandName,
  description: site.seoDescription,
  telephone: site.phone,
  areaServed: ["Đồng Nai", "Bình Phước"],
  address: { "@type": "PostalAddress", addressLocality: "Phường Bình Phước", addressRegion: "Đồng Nai", addressCountry: "VN" },
};
