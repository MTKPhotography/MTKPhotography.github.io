import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { TaskForm } from "@/components/task-form";
import { getLookups } from "@/lib/data";
import { isValidYmd } from "@/lib/dates";

export const metadata: Metadata = { title: "Thêm công việc" };

export default async function NewTaskPage({ searchParams }: { searchParams: Promise<{ ngay?: string }> }) {
  const { ngay } = await searchParams;
  const { groups, people } = await getLookups();
  return (
    <div className="max-w-3xl">
      <PageHeader eyebrow="Việc mới" title="Thêm công việc" />
      <TaskForm groups={groups} people={people} defaultDate={isValidYmd(ngay) ? ngay : undefined} />
    </div>
  );
}
