import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageTitle } from "@/components/ui/kit";
import { OldShowsImport, PastImports } from "@/components/v2/old-shows-import";
import { formatDateTime } from "@/lib/money";
import { requireAccess } from "@/lib/v2/access";
import { importLog } from "@/lib/v2/old-shows";

export const metadata: Metadata = { title: "Nhập lịch cũ" };
export const maxDuration = 60;

export default async function OldShowsPage() {
  const a = await requireAccess();
  if (a.role !== "owner") redirect("/");
  const log = await importLog();
  const past = Object.entries(log).map(([id, v]) => ({ id, title: v.title, when: formatDateTime(v.at), by: v.by }));
  return (
    <div className="flex flex-col gap-5">
      <PageTitle title="Nhập lịch cũ" desc="Thêm lịch chụp và thu chi của những tháng trước từ file danh sách. Chưa có gì được lưu cho tới khi bạn bấm Thêm vào MTK Manager." />
      <PastImports list={past} />
      <OldShowsImport />
    </div>
  );
}
