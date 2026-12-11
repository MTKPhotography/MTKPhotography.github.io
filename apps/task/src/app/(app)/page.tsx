import Link from "next/link";
import { EmptyState, TaskCard } from "@/components/task-bits";
import { crewForTasks } from "@/lib/contracts";
import { PageHeader, SectionTitle } from "@/components/page-header";
import { IconChat, IconChevron } from "@/components/icons";
import { getLookups, listTasks } from "@/lib/data";
import { addDays, friendlyDate, shortDate, todayYmd, weekdayLong } from "@/lib/dates";
import { ConfirmButton } from "@/components/confirm-button";
import { markOverdueDone } from "@/app/actions";

export default async function Dashboard() {
  const today = todayYmd();
  const weekEnd = addDays(today, 7);
  const [{ groups, people }, open, noDate] = await Promise.all([
    getLookups(),
    listTasks({ statuses: ["todo", "doing"], to: weekEnd }),
    listTasks({ statuses: ["todo", "doing"], noDate: true }),
  ]);

  const crew = await crewForTasks([...open, ...noDate].map((t) => t.id));
  const overdue = open.filter((t) => t.dueDate && t.dueDate < today);
  const todays = open.filter((t) => t.dueDate === today);
  const upcoming = open.filter((t) => t.dueDate && t.dueDate > today);
  const doing = [...open, ...noDate].filter((t) => t.status === "doing").length;

  const byDay = new Map<string, typeof upcoming>();
  for (const t of upcoming) {
    const list = byDay.get(t.dueDate!) ?? [];
    list.push(t);
    byDay.set(t.dueDate!, list);
  }

  const stats = [
    { label: "Quá hạn", value: overdue.length, href: "/viec?han=qua-han", danger: overdue.length > 0 },
    { label: "Hôm nay", value: todays.length, href: "/viec?han=hom-nay" },
    { label: "7 ngày tới", value: upcoming.length, href: "/viec?han=7-ngay" },
    { label: "Đang làm", value: doing, href: "/viec?trangthai=doing" },
  ];

  return (
    <>
      <PageHeader eyebrow={`${weekdayLong(today)}, ${shortDate(today)}`} title="Tổng quan" />

      <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className="card p-4 transition-colors hover:bg-bg-alt">
            <span className={`h-display block text-3xl ${s.danger ? "text-danger" : ""}`}>{s.value}</span>
            <span className="text-sm text-muted">{s.label}</span>
          </Link>
        ))}
      </div>

      {process.env.ANTHROPIC_API_KEY && (
      <Link
        href="/nhap-nhanh"
        className="mb-8 flex items-center gap-4 rounded-lg bg-dark p-4 text-on-dark transition-opacity hover:opacity-95 sm:p-5"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10">
          <IconChat size={22} />
        </span>
        <span className="flex-1">
          <span className="block font-semibold">Nhập nhanh từ hội thoại</span>
          <span className="text-sm text-on-dark/70">Dán tin nhắn Zalo hoặc ảnh chụp màn hình, AI tự điền công việc</span>
        </span>
        <IconChevron size={20} />
      </Link>
      )}

      <div className="flex flex-col gap-8">
        {overdue.length > 0 && (
          <section>
            <div className="flex flex-wrap items-start justify-between gap-x-4">
              <SectionTitle count={overdue.length} tone="danger">Quá hạn</SectionTitle>
              <form action={markOverdueDone}>
                <ConfirmButton
                  message={`Đánh dấu "Xong" cả ${overdue.length} việc quá hạn?`}
                  className="text-sm font-semibold text-muted underline underline-offset-4 hover:text-ink"
                >
                  Đánh dấu tất cả là đã xong
                </ConfirmButton>
              </form>
            </div>
            <div className="flex flex-col gap-2.5">
              {overdue.map((t) => (
                <TaskCard key={t.id} task={t} groups={groups} people={people} crew={crew.get(t.id)} />
              ))}
            </div>
          </section>
        )}

        <section>
          <SectionTitle count={todays.length}>Hôm nay</SectionTitle>
          {todays.length ? (
            <div className="flex flex-col gap-2.5">
              {todays.map((t) => (
                <TaskCard key={t.id} task={t} groups={groups} people={people} showDate={false} crew={crew.get(t.id)} />
              ))}
            </div>
          ) : (
            <EmptyState>Hôm nay chưa có việc nào. <Link href={`/viec/moi?ngay=${today}`} className="underline">Thêm việc</Link></EmptyState>
          )}
        </section>

        <section>
          <SectionTitle count={upcoming.length}>7 ngày tới</SectionTitle>
          {upcoming.length ? (
            <div className="flex flex-col gap-5">
              {[...byDay.entries()].map(([day, list]) => (
                <div key={day}>
                  <p className="mb-2 text-sm font-semibold">{friendlyDate(day, today)}</p>
                  <div className="flex flex-col gap-2.5">
                    {list.map((t) => (
                      <TaskCard key={t.id} task={t} groups={groups} people={people} showDate={false} crew={crew.get(t.id)} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState>Tuần tới chưa có lịch.</EmptyState>
          )}
        </section>

        {noDate.length > 0 && (
          <section>
            <SectionTitle count={noDate.length}>Chưa có hạn</SectionTitle>
            <div className="flex flex-col gap-2.5">
              {noDate.slice(0, 5).map((t) => (
                <TaskCard key={t.id} task={t} groups={groups} people={people} crew={crew.get(t.id)} />
              ))}
            </div>
            {noDate.length > 5 && (
              <Link href="/viec?han=chua-co" className="mt-3 inline-block text-sm underline">
                Xem tất cả {noDate.length} việc
              </Link>
            )}
          </section>
        )}
      </div>
    </>
  );
}
