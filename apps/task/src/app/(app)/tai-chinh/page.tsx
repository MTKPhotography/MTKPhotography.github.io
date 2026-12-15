import type { Metadata } from "next";
import Link from "next/link";
import { IconDownload } from "@/components/icons";
import { PageTitle, Tabs } from "@/components/ui/kit";
import { InvoicesSection, MonthNav, OverviewSection, PaymentSettingsSection, PayrollSection, PeopleSection } from "@/components/v2/finance-sections";
import { todayYmd } from "@/lib/dates";
import { requireAccess } from "@/lib/v2/access";

export const metadata: Metadata = { title: "Tài chính" };

const TABS = [
  { key: "tong-quan", label: "Tổng quan" },
  { key: "hoa-don", label: "Hoá đơn" },
  { key: "thanh-toan", label: "Thanh toán" },
  { key: "bang-luong", label: "Bảng lương" },
  { key: "nhan-su", label: "Nhân sự" },
] as const;

export default async function FinancePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const a = await requireAccess();
  const sp = await searchParams;
  const ym = /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.thang ?? "") ? sp.thang! : todayYmd().slice(0, 7);

  // Photographer: chỉ xem bảng lương của mình
  if (!a.staff) {
    return (
      <div>
        <PageTitle title="Lương của tôi" desc="Các khoản lương của bạn theo tháng: buổi chụp, lương cứng, hoa hồng, thưởng.">
          <MonthNav ym={ym} base="/tai-chinh" sp={sp} />
        </PageTitle>
        <PayrollSection ym={ym} personId={a.personId ?? -1} staff={false} />
      </div>
    );
  }

  const section = TABS.some((t) => t.key === sp.section) ? sp.section! : "tong-quan";
  const monthly = section === "tong-quan" || section === "hoa-don" || section === "bang-luong";
  return (
    <div>
      <PageTitle title="Tài chính" desc="Tiền vào, tiền ra, còn phải thu, hoá đơn và lương của studio. Tiền chỉ tính khi đã thu thật hoặc kéo lịch chụp sang Đã giao.">
        {monthly && <MonthNav ym={ym} base="/tai-chinh" sp={sp} />}
        <Link href={`/api/export/tai-chinh?thang=${ym}`} className="btn btn-ghost" prefetch={false}>
          <IconDownload size={16} /> Xuất Excel
        </Link>
      </PageTitle>
      <Tabs active={section} tabs={TABS.map((t) => ({ key: t.key, label: t.label, href: `/tai-chinh?section=${t.key}${monthly && t.key !== "thanh-toan" && t.key !== "nhan-su" ? `&thang=${ym}` : ""}` }))} />
      {section === "tong-quan" && <OverviewSection ym={ym} sp={sp} />}
      {section === "hoa-don" && <InvoicesSection ym={ym} sp={sp} base="/tai-chinh" />}
      {section === "thanh-toan" && <PaymentSettingsSection />}
      {section === "bang-luong" && <PayrollSection ym={ym} staff />}
      {section === "nhan-su" && <PeopleSection />}
    </div>
  );
}
