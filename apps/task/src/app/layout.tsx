import type { Metadata, Viewport } from "next";
import { Flash, RegisterSW } from "@/components/client-helpers";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "MTK CRM", template: "%s · MTK CRM" },
  description: "Quản lý công việc studio MTK Fotography",
  applicationName: "MTK CRM",
  appleWebApp: { capable: true, title: "MTK CRM", statusBarStyle: "black-translucent" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#141312",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="vi">
      <body className="min-h-dvh">
        {children}
        <Flash />
        <RegisterSW />
      </body>
    </html>
  );
}
