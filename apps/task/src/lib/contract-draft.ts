/** Dữ liệu form hợp đồng (dùng chung cho trang server và form trên trình duyệt). */
import type { LocationMode } from "@/db/schema";

export type ShootDraft = {
  id?: string;
  label: string;
  locationMode: LocationMode;
  date: string;
  time: string;
  durationMinutes: string;
  location: string;
  brideLocation: string;
  groomLocation: string;
  photoId: string;
  photoFee: number;
  makeupId: string;
  makeupFee: number;
  videoId: string;
  videoFee: number;
};

export type ContractDraft = {
  id?: string;
  clientName: string;
  phone: string;
  packageId: string;
  totalAmount: number;
  notes: string;
  sourceTaskId?: string | null;
  shoots: ShootDraft[];
};

export function emptyShoot(mode: LocationMode = "single", location = ""): ShootDraft {
  return {
    label: "",
    locationMode: mode,
    date: "",
    time: "",
    durationMinutes: "",
    location,
    brideLocation: "",
    groomLocation: "",
    photoId: "",
    photoFee: 0,
    makeupId: "",
    makeupFee: 0,
    videoId: "",
    videoFee: 0,
  };
}
