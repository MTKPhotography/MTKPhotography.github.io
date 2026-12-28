import type { Metadata } from "next";
import Link from "next/link";
import { IconDownload } from "@/components/icons";
import { PageTitle, Tabs } from "@/components/ui/kit";
import { InvoicesSection, MonthNav, OverviewSection, PaymentSettingsSection, PayrollSection, PeopleSection } from "@/components/v2/finance-sections";
import { PeriodLinks, YearFinance } from "@/components/v2/year-chart";
import { todayYmd } from "@/lib/dates";
import { requireAccess } from "@/lib/v2/access";
import { yearData } from "@/lib/v2/finance";
import type { PeriodMode } from "@/lib/v2/year";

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
  // Tab Tổng quan xem được theo tháng, cả năm (?xem=nam&nam=2026) hoặc 12 tháng gần nhất (?xem=12)
  const mode: PeriodMode = section === "tong-quan" && (sp.xem === "nam" || sp.xem === "12") ? sp.xem : "thang";
  const now = todayYmd().slice(0, 7);
  const year = /^20\d{2}$/.test(sp.nam ?? "") ? Number(sp.nam) : Number(ym.slice(0, 4));
  const monthNav = <MonthNav ym={ym} base="/tai-chinh" sp={sp} />;
  return (
    <div>
      <PageTitle title="Tài chính" desc="Tiền vào, tiền ra, còn phải thu, hoá đơn và lương của studio. Tiền chỉ tính khi đã thu thật hoặc kéo lịch chụp sang Đã giao.">
        {section === "tong-quan" ? (
          <PeriodLinks mode={mode} ym={mode === "nam" && year !== Number(ym.slice(0, 4)) ? `${year}-12` : ym} year={year}>
            {mode === "thang" && monthNav}
          </PeriodLinks>
        ) : (
          monthly && monthNav
        )}
        {mode === "thang" && (
          <Link href={`/api/export/tai-chinh?thang=${ym}`} className="btn btn-ghost" prefetch={false}>
            <IconDownload size={16} /> Xuất Excel
          </Link>
        )}
      </PageTitle>
      <Tabs active={section} tabs={TABS.map((t) => ({ key: t.key, label: t.label, href: `/tai-chinh?section=${t.key}${monthly && t.key !== "thanh-toan" && t.key !== "nhan-su" ? `&thang=${ym}` : ""}` }))} />
      {section === "tong-quan" && (mode === "thang" ? <OverviewSection ym={ym} sp={sp} /> : <YearFinance key={`${mode}-${year}`} data={await yearData()} now={now} mode={mode} year={year} />)}
      {section === "hoa-don" && <InvoicesSection ym={ym} sp={sp} base="/tai-chinh" />}
      {section === "thanh-toan" && <PaymentSettingsSection />}
      {section === "bang-luong" && <PayrollSection ym={ym} staff />}
      {section === "nhan-su" && <PeopleSection />}
    </div>
  );
}
