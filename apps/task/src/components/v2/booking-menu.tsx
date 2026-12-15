import { SideMenu } from "@/components/ui/kit";

export const BOOKING_SECTIONS = [
  { key: "lich", label: "Lịch" },
  { key: "yeu-cau", label: "Yêu cầu booking" },
  { key: "goi-chup", label: "Gói chụp" },
  { key: "dich-vu", label: "Dịch vụ thêm" },
  { key: "lich-lam-viec", label: "Lịch làm việc" },
  { key: "thanh-toan", label: "Thanh toán" },
  { key: "hoa-don", label: "Hoá đơn" },
] as const;

export function BookingMenu({ active, counts = {}, staff }: { active: string; counts?: Record<string, number>; staff: boolean }) {
  const items = BOOKING_SECTIONS.filter((s) => staff || s.key === "lich").map((s) => ({
    key: s.key,
    label: s.label,
    href: s.key === "lich" ? "/lich-chup" : `/lich-chup?section=${s.key}`,
    count: counts[s.key],
  }));
  return <SideMenu items={items} active={active} />;
}
