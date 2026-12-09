import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { SOURCE_LABEL } from "@/components/task-bits";
import { TaskForm } from "@/components/task-form";
import { getLookups, getTask } from "@/lib/data";

export const metadata: Metadata = { title: "Sửa công việc" };

const fmt = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
  dateStyle: "short",
  timeStyle: "short",
});

export default async function EditTaskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [task, { groups, people }] = await Promise.all([getTask(id), getLookups()]);
  if (!task) notFound();
  return (
    <div className="max-w-3xl">
      <PageHeader eyebrow="Chi tiết công việc" title="Sửa công việc" />
      <TaskForm task={task} groups={groups} people={people} />
      <p className="mt-8 border-t border-line pt-4 text-xs text-muted">
        Nguồn: {SOURCE_LABEL[task.source]} · Tạo lúc {fmt.format(task.createdAt)} · Sửa lần cuối {fmt.format(task.updatedAt)}
        {task.gcalEventId ? " · Đã có trên Google Calendar" : ""}
      </p>
    </div>
  );
}
