import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { TaskForm } from "@/components/task-form";
import { getLookups } from "@/lib/data";
import { isValidYmd } from "@/lib/dates";
import { partnerOptions } from "@/lib/partners";

export const metadata: Metadata = { title: "Thêm công việc" };

export default async function NewTaskPage({ searchParams }: { searchParams: Promise<{ ngay?: string; "doi-tac"?: string }> }) {
  const sp = await searchParams;
  const ngay = sp.ngay;
  const { groups, people } = await getLookups();
  const partners = await partnerOptions();
  const defaultPartnerId = partners.some((p) => p.id === sp["doi-tac"]) ? sp["doi-tac"] : undefined;
  return (
    <div className="max-w-3xl">
      <PageHeader eyebrow="Việc mới" title="Thêm công việc" />
      <TaskForm groups={groups} people={people} partners={partners} defaultPartnerId={defaultPartnerId} defaultDate={isValidYmd(ngay) ? ngay : undefined} />
    </div>
  );
}
