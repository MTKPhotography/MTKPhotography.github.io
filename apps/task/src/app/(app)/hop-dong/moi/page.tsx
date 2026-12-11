import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { ContractForm } from "@/components/contract-form";
import { emptyShoot, type ContractDraft } from "@/lib/contract-draft";
import { listPackages } from "@/lib/contracts";
import { getLookups, getTask } from "@/lib/data";
import { matchByName } from "@/lib/text";

export const metadata: Metadata = { title: "Tạo hợp đồng" };

/** Đọc lại thông tin khách đã gửi qua form website (nằm trong ghi chú của việc "Tư vấn khách"). */
function fromBookingNotes(description: string | null) {
  const text = description ?? "";
  const line = (label: string) => text.match(new RegExp(`^${label}:\\s*(.+)$`, "m"))?.[1]?.trim() ?? "";
  const dm = line("Ngày").match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  const date = dm ? `${dm[3]}-${dm[2].padStart(2, "0")}-${dm[1].padStart(2, "0")}` : "";
  const message = text.split(/\nLời nhắn:\n/)[1]?.trim() ?? "";
  const extra = [line("Email") && `Email: ${line("Email")}`, line("Ngân sách dự kiến") && `Ngân sách khách dự kiến: ${line("Ngân sách dự kiến")}`, message]
    .filter(Boolean)
    .join("\n");
  return { plan: line("Kế hoạch"), date, notes: extra };
}

export default async function NewContractPage({ searchParams }: { searchParams: Promise<{ "tu-viec"?: string }> }) {
  const { "tu-viec": taskId } = await searchParams;
  const [packages, { people }, task] = await Promise.all([listPackages(), getLookups(), taskId ? getTask(taskId) : null]);

  const initial: ContractDraft = { clientName: "", phone: "", packageId: "", totalAmount: 0, notes: "", shoots: [emptyShoot()] };
  if (task) {
    const b = fromBookingNotes(task.description);
    const pkg = matchByName(b.plan, packages.filter((p) => p.active));
    const shoot = emptyShoot(pkg?.locationMode ?? "single", "");
    shoot.date = b.date || task.dueDate || "";
    if (task.address && task.address !== "Chưa chốt") shoot.location = task.address;
    initial.clientName = task.customerName ?? "";
    initial.phone = task.phone ?? "";
    initial.packageId = pkg ? String(pkg.id) : "";
    initial.totalAmount = pkg?.defaultPrice ?? 0;
    initial.notes = [b.plan && !pkg ? `Khách quan tâm: ${b.plan}` : "", b.notes].filter(Boolean).join("\n");
    initial.sourceTaskId = task.id;
    initial.shoots = [shoot];
  }

  return (
    <div className="max-w-4xl">
      <PageHeader eyebrow={task ? `Từ việc: ${task.title}` : "Hợp đồng khách lẻ"} title="Tạo hợp đồng" />
      <ContractForm initial={initial} packages={packages} people={people} />
    </div>
  );
}
