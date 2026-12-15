import type { Metadata } from "next";
import Link from "next/link";
import { MilestoneEditor } from "@/components/v2/milestone-editor";
import { PageTitle } from "@/components/ui/kit";
import { requireAccess } from "@/lib/v2/access";
import { listMilestones } from "@/lib/v2/bookings";

export const metadata: Metadata = { title: "Tuỳ chỉnh milestone" };

export default async function MilestonePage() {
  await requireAccess({ staff: true });
  const ms = await listMilestones();
  return (
    <div className="max-w-2xl">
      <Link href="/kanban" className="text-sm text-muted hover:text-ink">‹ Kanban</Link>
      <PageTitle title="Tuỳ chỉnh milestone" desc="Mỗi milestone là một cột trên Kanban và một màu trên lịch. Tối đa 10 milestone. Cột được đánh dấu “Đã giao” sẽ tự tính đủ tiền vào Đã thu khi kéo thẻ vào." />
      <MilestoneEditor initial={ms.map((m) => ({ id: m.id, name: m.name, color: m.color, isDelivered: m.isDelivered }))} />
    </div>
  );
}
