import Link from "next/link";
import type { Metadata } from "next";
import type { Task, TaskStatus } from "@/db/schema";
import { AutoSubmitForm } from "@/components/auto-submit-form";
import { PageHeader } from "@/components/page-header";
import { EmptyState, STATUS_LABEL, TaskCard, type TaskCrew } from "@/components/task-bits";
import { getLookups, listTasks, type TaskFilter } from "@/lib/data";
import { crewForTasks } from "@/lib/contracts";
import { addDays, friendlyDate, todayYmd } from "@/lib/dates";
import { IconPlus } from "@/components/icons";

export const metadata: Metadata = { title: "Công việc" };

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

const STATUS_FILTERS: { v: string; l: string }[] = [
  { v: "", l: "Đang mở" },
  { v: "todo", l: "Chờ làm" },
  { v: "doing", l: "Đang làm" },
  { v: "done", l: "Xong" },
  { v: "cancelled", l: "Đã huỷ" },
  { v: "tat-ca", l: "Tất cả" },
];
const DUE_FILTERS: { v: string; l: string }[] = [
  { v: "", l: "Mọi thời gian" },
  { v: "qua-han", l: "Quá hạn" },
  { v: "hom-nay", l: "Hôm nay" },
  { v: "7-ngay", l: "7 ngày tới" },
  { v: "sap-toi", l: "Từ hôm nay trở đi" },
  { v: "chua-co", l: "Chưa có hạn" },
];

export default async function TasksPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const q = one(sp.q).trim();
  const nhom = one(sp.nhom);
  const nguoi = one(sp.nguoi);
  const trangthai = one(sp.trangthai);
  const han = one(sp.han);
  const xem = one(sp.xem) === "bang" ? "bang" : "ds";
  const today = todayYmd();

  const filter: TaskFilter = {
    q: q || undefined,
    groupId: Number(nhom) || undefined,
    assigneeId: Number(nguoi) || undefined,
  };
  if (xem === "ds") {
    if (trangthai === "tat-ca") filter.statuses = undefined;
    else if (trangthai) filter.statuses = [trangthai as TaskStatus];
    else filter.statuses = ["todo", "doing"];
  }
  if (han === "qua-han") {
    filter.to = addDays(today, -1);
    filter.statuses = ["todo", "doing"];
  } else if (han === "hom-nay") {
    filter.from = today;
    filter.to = today;
  } else if (han === "7-ngay") {
    filter.from = today;
    filter.to = addDays(today, 7);
  } else if (han === "sap-toi") {
    filter.from = today;
  } else if (han === "chua-co") {
    filter.noDate = true;
  }

  const [{ groups, people }, list] = await Promise.all([getLookups(), listTasks(filter)]);
  const crew = await crewForTasks(list.map((t) => t.id));
  const hrefWith = (patch: Record<string, string>) => {
    const p = new URLSearchParams();
    const merged = { q, nhom, nguoi, trangthai, han, xem, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v && !(k === "xem" && v === "ds")) p.set(k, v);
    const s = p.toString();
    return s ? `/viec?${s}` : "/viec";
  };

  return (
    <>
      <PageHeader title="Công việc">
        <div className="flex rounded-full border border-line p-0.5 text-sm">
          <Link href={hrefWith({ xem: "ds" })} className={`rounded-full px-3.5 py-1.5 ${xem === "ds" ? "bg-inv text-on-inv" : ""}`}>
            Danh sách
          </Link>
          <Link href={hrefWith({ xem: "bang" })} className={`rounded-full px-3.5 py-1.5 ${xem === "bang" ? "bg-inv text-on-inv" : ""}`}>
            Bảng
          </Link>
        </div>
        <Link href="/viec/moi" className="btn btn-primary hidden sm:inline-flex">
          <IconPlus size={18} /> Thêm
        </Link>
      </PageHeader>

      <AutoSubmitForm action="/viec" className="mb-6 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        {xem === "bang" && <input type="hidden" name="xem" value="bang" />}
        <input
          name="q"
          defaultValue={q}
          placeholder="Tìm tên, khách, SĐT, địa chỉ..."
          className="field col-span-2 sm:col-span-3 lg:col-span-1"
          type="search"
        />
        <select name="nhom" defaultValue={nhom} className="field" aria-label="Nhóm việc">
          <option value="">Mọi nhóm việc</option>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>{g.name}</option>
          ))}
        </select>
        <select name="nguoi" defaultValue={nguoi} className="field" aria-label="Người phụ trách">
          <option value="">Mọi người</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        {xem === "ds" && (
          <select name="trangthai" defaultValue={trangthai} className="field" aria-label="Trạng thái">
            {STATUS_FILTERS.map((s) => (
              <option key={s.v} value={s.v}>{s.l}</option>
            ))}
          </select>
        )}
        <select name="han" defaultValue={han} className="field" aria-label="Hạn">
          {DUE_FILTERS.map((s) => (
            <option key={s.v} value={s.v}>{s.l}</option>
          ))}
        </select>
      </AutoSubmitForm>

      {xem === "bang" ? (
        <Board tasks={list} groups={groups} people={people} crew={crew} />
      ) : list.length === 0 ? (
        <EmptyState>Không có công việc nào khớp bộ lọc.</EmptyState>
      ) : (
        <GroupedList tasks={list} groups={groups} people={people} crew={crew} today={today} />
      )}
    </>
  );
}

function GroupedList({ tasks, today, crew, ...lookups }: { tasks: Task[]; today: string } & Parameters<typeof Board>[0]) {
  const sections = new Map<string, Task[]>();
  for (const t of tasks) {
    const key = t.dueDate ?? "none";
    sections.set(key, [...(sections.get(key) ?? []), t]);
  }
  return (
    <div className="flex flex-col gap-6">
      {[...sections.entries()].map(([day, list]) => (
        <section key={day}>
          <h2 className={`mb-2 text-sm font-semibold ${day !== "none" && day < today ? "text-danger" : ""}`}>
            {day === "none" ? "Chưa có hạn" : friendlyDate(day, today)}
            <span className="ml-2 font-normal text-muted">{list.length}</span>
          </h2>
          <div className="flex flex-col gap-2.5">
            {list.map((t) => (
              <TaskCard key={t.id} task={t} {...lookups} showDate={false} crew={crew.get(t.id)} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function Board({
  tasks,
  groups,
  people,
  crew,
}: {
  tasks: Task[];
  groups: Parameters<typeof TaskCard>[0]["groups"];
  people: Parameters<typeof TaskCard>[0]["people"];
  crew: Map<string, TaskCrew>;
}) {
  const columns: TaskStatus[] = ["todo", "doing", "done", "cancelled"];
  return (
    <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0 lg:grid lg:grid-cols-4 lg:overflow-visible">
      {columns.map((status) => {
        const list = tasks.filter((t) => t.status === status);
        return (
          <section key={status} className="w-[82vw] shrink-0 snap-start rounded-lg bg-bg-alt/70 p-2.5 sm:w-80 lg:w-auto">
            <h2 className="mb-2.5 flex items-center justify-between px-1 text-[0.78rem] font-bold tracking-[0.12em] text-muted uppercase">
              {STATUS_LABEL[status]}
              <span className="rounded-full bg-surface px-2 py-0.5 text-[0.7rem] tracking-normal text-ink">{list.length}</span>
            </h2>
            <div className="flex flex-col gap-2">
              {list.map((t) => (
                <TaskCard key={t.id} task={t} groups={groups} people={people} crew={crew.get(t.id)} />
              ))}
              {list.length === 0 && <p className="px-1 py-4 text-center text-sm text-muted">Trống</p>}
            </div>
          </section>
        );
      })}
    </div>
  );
}
