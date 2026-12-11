import Link from "next/link";
import type { Metadata } from "next";
import type { Task } from "@/db/schema";
import { IconChevron, IconPlus } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { EmptyState, TaskCard } from "@/components/task-bits";
import { getLookups, listTasks } from "@/lib/data";
import { crewForTasks } from "@/lib/contracts";
import {
  addDays,
  isValidYmd,
  MONTH_NAMES,
  shortDate,
  startOfWeek,
  todayYmd,
  weekdayLong,
} from "@/lib/dates";

export const metadata: Metadata = { title: "Lịch" };

const HEAD = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

type SP = { thang?: string; ngay?: string; xem?: string; tuan?: string };

export default async function CalendarPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const today = todayYmd();
  const view = sp.xem === "tuan" ? "tuan" : "thang";
  const { groups, people } = await getLookups();

  if (view === "tuan") {
    const weekStart = startOfWeek(isValidYmd(sp.tuan) ? sp.tuan : today);
    const weekEnd = addDays(weekStart, 6);
    const list = await listTasks({ from: weekStart, to: weekEnd, statuses: ["todo", "doing", "done"] });
    const crew = await crewForTasks(list.map((t) => t.id));
    const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
    return (
      <>
        <Header view="tuan" />
        <Nav
          label={`${shortDate(weekStart)} – ${shortDate(weekEnd)}`}
          prev={`/lich?xem=tuan&tuan=${addDays(weekStart, -7)}`}
          next={`/lich?xem=tuan&tuan=${addDays(weekStart, 7)}`}
          todayHref="/lich?xem=tuan"
        />
        <div className="flex flex-col gap-5">
          {days.map((d) => {
            const items = list.filter((t) => t.dueDate === d);
            return (
              <section key={d}>
                <h2 className={`mb-2 flex items-center justify-between text-sm font-semibold ${d === today ? "text-accent" : ""}`}>
                  <span>
                    {weekdayLong(d)} <span className="font-normal text-muted">{shortDate(d)}</span>
                    {d === today && <span className="chip ml-2 bg-accent text-white">Hôm nay</span>}
                  </span>
                  <Link href={`/viec/moi?ngay=${d}`} className="text-muted hover:text-ink" aria-label={`Thêm việc ngày ${shortDate(d)}`}>
                    <IconPlus size={18} />
                  </Link>
                </h2>
                {items.length ? (
                  <div className="flex flex-col gap-2">
                    {items.map((t) => (
                      <TaskCard key={t.id} task={t} groups={groups} people={people} showDate={false} crew={crew.get(t.id)} />
                    ))}
                  </div>
                ) : (
                  <p className="border-l-2 border-line pl-3 text-sm text-muted">Trống</p>
                )}
              </section>
            );
          })}
        </div>
      </>
    );
  }

  // ---- Xem theo tháng ----
  const month = sp.thang && /^\d{4}-\d{2}$/.test(sp.thang) ? sp.thang : today.slice(0, 7);
  const first = `${month}-01`;
  const gridStart = startOfWeek(first);
  const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const gridEnd = cells[41];
  const list = await listTasks({ from: gridStart, to: gridEnd, statuses: ["todo", "doing", "done"] });
  const crew = await crewForTasks(list.map((t) => t.id));
  /** ✓ khi cả ê-kíp của buổi chụp đã bấm nhận lịch. */
  const allConfirmed = (t: Task) => {
    const c = crew.get(t.id);
    return !!c?.length && c.every((m) => m.confirmed);
  };
  const byDay = new Map<string, Task[]>();
  for (const t of list) byDay.set(t.dueDate!, [...(byDay.get(t.dueDate!) ?? []), t]);

  const selected = isValidYmd(sp.ngay) ? sp.ngay : month === today.slice(0, 7) ? today : first;
  const selectedTasks = byDay.get(selected) ?? [];
  const [y, m] = month.split("-").map(Number);
  const prevMonth = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
  const nextMonth = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  const groupColor = (t: Task) => groups.find((g) => g.id === t.groupId)?.color ?? "#7d6443";

  return (
    <>
      <Header view="thang" />
      <Nav
        label={`${MONTH_NAMES[m - 1]}, ${y}`}
        prev={`/lich?thang=${prevMonth}`}
        next={`/lich?thang=${nextMonth}`}
        todayHref="/lich"
      />

      <div className="card overflow-hidden">
        <div className="grid grid-cols-7 border-b border-line bg-bg-alt/60 text-center text-[0.72rem] font-semibold text-muted">
          {HEAD.map((h) => (
            <div key={h} className="py-2">{h}</div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((d, i) => {
            const items = byDay.get(d) ?? [];
            const inMonth = d.startsWith(month);
            const isSel = d === selected;
            return (
              <Link
                key={d}
                href={`/lich?thang=${month}&ngay=${d}`}
                scroll={false}
                className={`flex min-h-16 flex-col gap-1 border-line p-1 text-left sm:min-h-24 sm:p-1.5 ${
                  i % 7 !== 6 ? "border-r" : ""
                } ${i < 35 ? "border-b" : ""} ${inMonth ? "" : "bg-bg/60 text-muted/60"} ${isSel ? "bg-surface ring-2 ring-accent ring-inset" : "hover:bg-surface/60"}`}
              >
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full text-[0.78rem] font-semibold ${
                    d === today ? "bg-inv text-on-inv" : ""
                  }`}
                >
                  {Number(d.slice(8))}
                </span>
                {/* Điện thoại: chấm màu. Máy tính: tên việc. */}
                <span className="flex flex-wrap gap-0.5 sm:hidden">
                  {items.slice(0, 4).map((t) => (
                    <span key={t.id} className="h-1.5 w-1.5 rounded-full" style={{ background: groupColor(t) }} />
                  ))}
                </span>
                <span className="hidden flex-col gap-0.5 sm:flex">
                  {items.slice(0, 3).map((t) => (
                    <span
                      key={t.id}
                      className={`truncate rounded px-1 py-px text-[0.7rem] leading-tight ${t.status === "done" ? "line-through opacity-60" : ""}`}
                      style={{ background: `color-mix(in srgb, ${groupColor(t)} 15%, transparent)`, color: groupColor(t) }}
                    >
                      {allConfirmed(t) ? "✓ " : ""}
                      {t.dueTime ? `${t.dueTime} ` : ""}
                      {t.title}
                    </span>
                  ))}
                  {items.length > 3 && <span className="px-1 text-[0.68rem] text-muted">+{items.length - 3} việc</span>}
                </span>
              </Link>
            );
          })}
        </div>
      </div>

      <section className="mt-6">
        <h2 className="mb-3 flex items-center justify-between text-sm font-semibold">
          <span>
            {weekdayLong(selected)}, {shortDate(selected)}
            {selected === today && <span className="chip ml-2 bg-accent text-white">Hôm nay</span>}
          </span>
          <Link href={`/viec/moi?ngay=${selected}`} className="btn btn-ghost btn-sm">
            <IconPlus size={15} /> Thêm việc ngày này
          </Link>
        </h2>
        {selectedTasks.length ? (
          <div className="flex flex-col gap-2.5">
            {selectedTasks.map((t) => (
              <TaskCard key={t.id} task={t} groups={groups} people={people} showDate={false} crew={crew.get(t.id)} />
            ))}
          </div>
        ) : (
          <EmptyState>Ngày này chưa có việc.</EmptyState>
        )}
      </section>
    </>
  );
}

function Header({ view }: { view: "thang" | "tuan" }) {
  return (
    <PageHeader title="Lịch">
      <div className="flex rounded-full border border-line p-0.5 text-sm">
        <Link href="/lich" className={`rounded-full px-3.5 py-1.5 ${view === "thang" ? "bg-inv text-on-inv" : ""}`}>
          Tháng
        </Link>
        <Link href="/lich?xem=tuan" className={`rounded-full px-3.5 py-1.5 ${view === "tuan" ? "bg-inv text-on-inv" : ""}`}>
          Tuần
        </Link>
      </div>
    </PageHeader>
  );
}

function Nav({ label, prev, next, todayHref }: { label: string; prev: string; next: string; todayHref: string }) {
  return (
    <div className="mb-4 flex items-center gap-2">
      <Link href={prev} className="btn btn-ghost btn-sm px-2" aria-label="Trước">
        <IconChevron dir="left" size={18} />
      </Link>
      <Link href={next} className="btn btn-ghost btn-sm px-2" aria-label="Sau">
        <IconChevron size={18} />
      </Link>
      <h2 className="h-display ml-1 flex-1 text-lg">{label}</h2>
      <Link href={todayHref} className="btn btn-ghost btn-sm">Hôm nay</Link>
    </div>
  );
}
