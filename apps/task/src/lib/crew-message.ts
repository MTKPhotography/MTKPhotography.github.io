/**
 * Nội dung tin nhắn gửi thợ qua Zalo. Dùng được cả ở máy chủ lẫn trình duyệt.
 * Cố ý không có tiền công hay giá trị hợp đồng.
 */
import type { CrewRole, LocationMode } from "@/db/schema";
import { weekdayLong } from "./dates";
import { formatPhone, mapsUrl } from "./text";

export const CREW_ROLE_LABEL: Record<CrewRole, string> = { photo: "Photo", makeup: "Makeup", video: "Quay phim" };

export type ShootBrief = {
  contractCode: string;
  clientName: string;
  clientPhone: string | null;
  packageName: string;
  label: string | null;
  date: string | null;
  time: string | null;
  durationMinutes: number | null;
  locationMode: LocationMode;
  location: string | null;
  brideLocation: string | null;
  groomLocation: string | null;
};

/** "Thứ Bảy, 20/12/2026 · 07:00 (4 tiếng)" */
export function shootWhen(s: Pick<ShootBrief, "date" | "time" | "durationMinutes">): string {
  if (!s.date) return "Chưa chốt ngày";
  const [y, m, d] = s.date.split("-");
  const dur = s.durationMinutes ? ` (${durationText(s.durationMinutes)})` : "";
  return `${weekdayLong(s.date)}, ${d}/${m}/${y}${s.time ? ` · ${s.time}` : ""}${dur}`;
}

export function durationText(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m} phút`;
  return m ? `${h} tiếng ${m} phút` : `${h} tiếng`;
}

/** Các địa điểm của buổi chụp: [nhãn, địa chỉ]. Địa chỉ trống thì bỏ qua. */
export function shootPlaces(s: Pick<ShootBrief, "locationMode" | "location" | "brideLocation" | "groomLocation">): [string, string][] {
  const list: [string, string | null][] =
    s.locationMode === "bride_groom"
      ? [
          ["Nhà Cô dâu", s.brideLocation],
          ["Nhà Chú rể", s.groomLocation],
        ]
      : [["Địa điểm", s.location]];
  return list.filter((p): p is [string, string] => !!p[1]?.trim());
}

function shootName(s: Pick<ShootBrief, "label" | "packageName">) {
  return s.label ? `${s.label} (${s.packageName})` : s.packageName;
}

/** Tin nhắn mời một thợ nhận lịch, kèm link riêng của người đó. */
export function crewInviteMessage(s: ShootBrief, role: CrewRole, personName: string, link: string): string {
  const places = shootPlaces(s);
  return [
    `Chào ${personName}, MTK gửi lịch chụp (${CREW_ROLE_LABEL[role]}):`,
    `• Khách: ${s.clientName} – ${shootName(s)}`,
    `• Thời gian: ${shootWhen(s)}`,
    ...places.map(([label, addr]) => `• ${label}: ${addr}`),
    "",
    `Xem chi tiết, chỉ đường và bấm xác nhận nhận lịch tại: ${link}`,
  ].join("\n");
}

/** Tóm tắt cả buổi chụp để gửi nhóm Zalo ê-kíp (không có link riêng, không có tiền). */
export function crewGroupMessage(s: ShootBrief, crew: { role: CrewRole; name: string; phone: string | null }[]): string {
  const places = shootPlaces(s);
  return [
    `📸 LỊCH CHỤP ${s.contractCode}`,
    `Khách: ${s.clientName}${s.clientPhone ? ` – ${formatPhone(s.clientPhone)}` : ""}`,
    `Gói: ${shootName(s)}`,
    `Thời gian: ${shootWhen(s)}`,
    ...places.flatMap(([label, addr]) => [`${label}: ${addr}`, `↳ Chỉ đường: ${mapsUrl(addr)}`]),
    crew.length ? "Ê-kíp:" : "",
    ...crew.map((c) => `• ${CREW_ROLE_LABEL[c.role]}: ${c.name}${c.phone ? ` – ${formatPhone(c.phone)}` : ""}`),
  ]
    .filter((l) => l !== "")
    .join("\n");
}
