import Link from "next/link";
import { PACKAGE_KIND_LABEL, type CrewRole, type Person, type Task, type TaskGroup, type TaskStatus } from "@/db/schema";
import { friendlyDate, todayYmd } from "@/lib/dates";
import { formatVnd } from "@/lib/money";
import { formatPhone, mapsUrl, phoneDigits, zaloUrl } from "@/lib/text";
import { IconClock, IconPhone, IconPin, IconUser } from "./icons";
import { StatusSelect } from "./status-select";

export const STATUS_LABEL: Record<TaskStatus, string> = {
  todo: "Chờ làm",
  doing: "Đang làm",
  done: "Xong",
  cancelled: "Đã huỷ",
};

export const STATUS_STYLE: Record<TaskStatus, string> = {
  todo: "bg-bg-alt text-ink",
  doing: "bg-warn-bg text-warn",
  done: "bg-ok-bg text-ok",
  cancelled: "bg-danger-bg text-danger",
};

export const SOURCE_LABEL = { manual: "Tự nhập", calendar: "Google Calendar", ai: "AI", web: "Form đặt lịch trên website" } as const;

export function GroupChip({ group }: { group?: TaskGroup | null }) {
  if (!group) return null;
  return (
    <span
      className="chip"
      style={{ background: `color-mix(in srgb, ${group.color} 16%, transparent)`, color: group.color }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: group.color }} />
      {group.name}
    </span>
  );
}

/** Ê-kíp của việc thuộc hợp đồng: vai, tên, đã bấm nhận lịch chưa. */
export type TaskCrew = { role: CrewRole; name: string; confirmed: boolean }[];
const CREW_SHORT: Record<CrewRole, string> = { photo: "Photo", makeup: "Makeup", video: "Quay" };

export function TaskCard({
  task,
  groups,
  people,
  showDate = true,
  crew,
}: {
  task: Task;
  groups: TaskGroup[];
  people: Person[];
  showDate?: boolean;
  crew?: TaskCrew;
}) {
  const group = groups.find((g) => g.id === task.groupId);
  const person = people.find((p) => p.id === task.assigneeId);
  const today = todayYmd();
  const overdue = task.dueDate && task.dueDate < today && (task.status === "todo" || task.status === "doing");
  const finished = task.status === "done" || task.status === "cancelled";

  return (
    <article
      className={`card relative flex gap-3 p-3.5 sm:p-4 ${finished ? "opacity-60" : ""}`}
      style={group ? { borderLeft: `4px solid ${group.color}` } : undefined}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          {task.kind === "partner" ? (
            <span className="chip bg-accent/15 text-accent">
              Đối tác{task.packageKind ? ` · ${PACKAGE_KIND_LABEL[task.packageKind]}` : ""}
            </span>
          ) : (
            <GroupChip group={group} />
          )}
          {task.priority === "high" && <span className="chip bg-danger text-white">Gấp</span>}
          {(showDate || task.dueTime) && (task.dueDate || task.dueTime) && (
            <span className={`chip gap-1 px-1 font-medium ${overdue ? "text-danger" : "text-muted"}`}>
              <IconClock size={13} />
              {showDate && task.dueDate ? friendlyDate(task.dueDate, today) : ""}
              {task.dueTime ? `${showDate && task.dueDate ? " · " : ""}${task.dueTime}` : ""}
              {overdue ? " · quá hạn" : ""}
            </span>
          )}
        </div>
        <Link href={`/viec/${task.id}`} className="mt-1 block after:absolute after:inset-0">
          <h3 className={`text-[0.98rem] leading-snug font-semibold ${task.status === "done" ? "line-through" : ""}`}>
            {task.title}
          </h3>
        </Link>
        <div className="mt-1.5 flex flex-col gap-1 text-[0.84rem] text-muted">
          {(task.customerName || person) && (
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {task.customerName && <span>Khách: {task.customerName}</span>}
              {person && !crew?.length && (
                <span className="inline-flex items-center gap-1">
                  <IconUser size={14} /> {person.name}
                </span>
              )}
            </span>
          )}
          {!!crew?.length && (
            <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <IconUser size={14} />
              {crew.map((c) => (
                <span key={c.role} className={c.confirmed ? "text-ok" : undefined}>
                  {CREW_SHORT[c.role]}: {c.name}
                  {c.confirmed ? " ✓ Đã nhận" : ""}
                </span>
              ))}
            </span>
          )}
          {(task.brideName || task.groomName) && (
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {task.brideName && <span>Cô dâu: {task.brideName}{task.bridePhone ? ` · ${task.bridePhone}` : ""}</span>}
              {task.groomName && <span>Chú rể: {task.groomName}{task.groomPhone ? ` · ${task.groomPhone}` : ""}</span>}
            </span>
          )}
          {(task.price > 0 || task.crewFee > 0) && (
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
              {task.price > 0 && <span className="text-ink">Đơn giá {formatVnd(task.price)}</span>}
              {task.price > 0 && task.status !== "cancelled" && (
                <span className={`chip ${task.paidAt ? "bg-ok-bg text-ok" : "bg-warn-bg text-warn"}`}>
                  {task.paidAt ? "Đã thanh toán" : "Chưa thanh toán"}
                </span>
              )}
              {task.crewFee > 0 && <span>Lương thợ {formatVnd(task.crewFee)}</span>}
            </span>
          )}
          {[
            ["Nhà cô dâu", task.brideAddress],
            ["Nhà chú rể", task.groomAddress],
          ].map(([label, addr]) =>
            addr ? (
              <a key={label} href={mapsUrl(addr)} target="_blank" rel="noreferrer" className="relative z-10 inline-flex items-start gap-1 hover:text-ink">
                <IconPin size={14} className="mt-0.5 shrink-0" />
                <span className="line-clamp-2">{label}: {addr}</span>
              </a>
            ) : null,
          )}
          {task.address && (
            <a
              href={mapsUrl(task.address)}
              target="_blank"
              rel="noreferrer"
              className="relative z-10 inline-flex items-start gap-1 hover:text-ink"
            >
              <IconPin size={14} className="mt-0.5 shrink-0" />
              <span className="line-clamp-2">{task.address}</span>
            </a>
          )}
        </div>
        {task.phone && (
          <div className="relative z-10 mt-2.5 flex flex-wrap gap-2">
            <a href={`tel:${phoneDigits(task.phone)}`} className="btn btn-ghost btn-sm">
              <IconPhone size={15} /> {formatPhone(task.phone)}
            </a>
            <a href={zaloUrl(task.phone)} target="_blank" rel="noreferrer" className="btn btn-sm border-zalo/30 text-zalo">
              Zalo
            </a>
          </div>
        )}
      </div>
      <div className="relative z-10 shrink-0">
        <StatusSelect id={task.id} status={task.status} />
      </div>
    </article>
  );
}

export function EmptyState({ children }: { children: React.ReactNode }) {
  return <p className="card border-dashed bg-transparent px-4 py-6 text-center text-sm text-muted">{children}</p>;
}
