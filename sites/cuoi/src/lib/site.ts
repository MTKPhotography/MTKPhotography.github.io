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
  privacyUrl: "/chinh-sach-bao-mat/",
};

export const nav: NavItem[] = [
  { label: "Home", href: "/" },
  { label: "Portfolio", href: "/album/" },
  { label: "Blog", href: "/bai-viet/" },
  { label: "Album", href: "/chon-anh/" }, // khách nhập mã để xem và chọn ảnh
  // Lối vào app quản lý khách hàng (MTK Manager) cho studio
  ...(site.taskUrl ? [{ label: "Manager", href: "/crm/" }] : []),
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

/** Tên album gõ IN HOA hết thì hiện dạng "Minh Anh & Nguyễn Hương" ở trang chi tiết (dữ liệu gốc giữ nguyên). */
export const prettyName = (t: string) =>
  t === t.toUpperCase() ? t.toLowerCase().replace(/(^|[\s&(–-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()) : t;
