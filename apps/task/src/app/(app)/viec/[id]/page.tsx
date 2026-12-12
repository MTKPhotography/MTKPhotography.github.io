import type { Metadata } from "next";
import Link from "next/link";
import { IconContract } from "@/components/icons";
import { contractForTask } from "@/lib/contracts";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { SOURCE_LABEL } from "@/components/task-bits";
import { TaskForm } from "@/components/task-form";
import { getLookups, getTask } from "@/lib/data";
import { partnerOptions } from "@/lib/partners";

export const metadata: Metadata = { title: "Sửa công việc" };

const fmt = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
  dateStyle: "short",
  timeStyle: "short",
});

export default async function EditTaskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [task, { groups, people }, contract] = await Promise.all([getTask(id), getLookups(), contractForTask(id)]);
  if (!task) notFound();
  const partners = await partnerOptions();
  return (
    <div className="max-w-3xl">
      <PageHeader eyebrow="Chi tiết công việc" title="Sửa công việc">
        {contract ? (
          <Link href={`/hop-dong/${contract.id}`} className="btn btn-ghost">
            <IconContract size={18} /> Hợp đồng {contract.code}
          </Link>
        ) : (
          task.source === "web" && (
            <Link href={`/hop-dong/moi?tu-viec=${task.id}`} className="btn btn-primary">
              <IconContract size={18} /> Tạo hợp đồng
            </Link>
          )
        )}
      </PageHeader>
      <TaskForm task={task} groups={groups} people={people} partners={partners} linkedToContract={Boolean(contract)} />
      <p className="mt-8 border-t border-line pt-4 text-xs text-muted">
        Nguồn: {SOURCE_LABEL[task.source]} · Tạo lúc {fmt.format(task.createdAt)} · Sửa lần cuối {fmt.format(task.updatedAt)}
        {task.gcalEventId ? " · Đã có trên Google Calendar" : ""}
      </p>
    </div>
  );
}
