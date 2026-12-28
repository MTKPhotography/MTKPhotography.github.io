import Link from "next/link";
import { and, asc, desc, eq, gte, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { activityLog, albums, bookings, clients, todos, transactions } from "@/db/schema";
import { addTodoAction, deleteTodoAction, toggleTodoAction } from "@/app/v2-actions";
import { IconCheck, IconTrash } from "@/components/icons";
import { Empty, Stat } from "@/components/ui/kit";
import { listCareDue } from "@/lib/v2/care";
import { monthEnd } from "@/lib/dashboard";
import { addDays, friendlyDate, MONTH_NAMES, todayYmd } from "@/lib/dates";
import { formatVnd } from "@/lib/money";
import { YearHome } from "@/components/v2/year-chart";
import { yearData } from "@/lib/v2/finance";
import { requireAccess } from "@/lib/v2/access";
import { listBookingCards, listMilestones, listSessions } from "@/lib/v2/bookings";

const STAGE_LABEL: Record<string, string> = { selecting: "Chờ khách chọn ảnh", editing: "Studio đang sửa ảnh", reviewing: "Chờ khách duyệt" };

function greeting() {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date()));
  return h < 11 ? "Chào buổi sáng" : h < 14 ? "Chào buổi trưa" : h < 18 ? "Chào buổi chiều" : "Chào buổi tối";
}

export default async function Overview({ searchParams }: { searchParams: Promise<{ pv?: string }> }) {
  const a = await requireAccess();
  const sp = await searchParams;
  const mineOnly = !a.staff || sp.pv === "toi";
  const assigneeId = mineOnly ? (a.personId ?? -1) : undefined;
  const today = todayYmd();
  const month = today.slice(0, 7);
  const db = await getDb();

  const [sessions, cards, ms, albumRows, todoRows, monthTx, newClients, activity] = await Promise.all([
    listSessions(today, addDays(today, 13), assigneeId),
    listBookingCards({ month, assigneeId }),
    listMilestones(),
    db
      .select({ id: albums.id, title: albums.title, stage: albums.stage, bookingId: albums.bookingId })
      .from(albums)
      .where(and(eq(albums.active, true), inArray(albums.stage, ["selecting", "editing", "reviewing"])))
      .orderBy(desc(albums.createdAt))
      .limit(30),
    db
      .select()
      .from(todos)
      .where(and(or(isNull(todos.doneAt), gte(todos.doneAt, sql`now() - interval '1 day'`)), mineOnly ? eq(todos.personId, a.personId ?? -1) : undefined))
      .orderBy(sql`${todos.doneAt} is not null`, asc(todos.dueDate), asc(todos.id))
      .limit(50),
    a.staff
      ? db
          .select({ direction: transactions.direction, total: sql<number>`coalesce(sum(${transactions.amount}),0)::bigint` })
          .from(transactions)
          .where(and(gte(transactions.occurredOn, `${month}-01`), lte(transactions.occurredOn, monthEnd(month))))
          .groupBy(transactions.direction)
      : Promise.resolve([]),
    db.select({ n: sql<number>`count(*)::int` }).from(clients).where(gte(clients.createdAt, new Date(`${month}-01T00:00:00+07:00`))),
    a.staff ? db.select().from(activityLog).orderBy(desc(activityLog.createdAt)).limit(8) : Promise.resolve([]),
  ]);
  // Tiền và biểu đồ cả năm: chỉ quản lý, ở chế độ xem cả studio
  const [careDue, year] = a.staff && !mineOnly ? await Promise.all([listCareDue(), yearData()]) : [[], null];

  // Photographer: chỉ album của lịch chụp mình phụ trách
  let myAlbums = albumRows;
  if (mineOnly) {
    const ids = albumRows.map((x) => x.bookingId).filter((x): x is string => Boolean(x));
    const mine = ids.length ? await db.select({ id: bookings.id }).from(bookings).where(and(inArray(bookings.id, ids), eq(bookings.assigneeId, a.personId ?? -1))) : [];
    const set = new Set(mine.map((m) => m.id));
    myAlbums = albumRows.filter((x) => x.bookingId && set.has(x.bookingId));
  }

  const cashIn = Number(monthTx.find((t) => t.direction === "in")?.total ?? 0);
  const cashOut = Number(monthTx.find((t) => t.direction === "out")?.total ?? 0);
  const live = cards.filter((c) => c.milestoneId !== null);
  const perMs = ms.map((m) => ({ ...m, n: live.filter((c) => c.milestoneId === m.id).length }));
  const totalMs = perMs.reduce((s, m) => s + m.n, 0);
  const openTodos = todoRows.filter((t) => !t.doneAt).length;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[1.6rem] font-bold tracking-tight sm:text-[2rem]">
            {greeting()}, {a.name.split(/\s+/).at(-1)}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {friendlyDate(today)} · {MONTH_NAMES[Number(month.slice(5)) - 1]}/{month.slice(0, 4)}
          </p>
        </div>
        {a.staff && a.personId && (
          <div className="flex rounded-xl border border-line p-0.5 text-sm">
            <Link href="/" className={`rounded-lg px-3 py-1.5 ${!mineOnly ? "bg-bg-alt font-semibold" : "text-muted"}`}>
              Cả studio
            </Link>
            <Link href="/?pv=toi" className={`rounded-lg px-3 py-1.5 ${mineOnly ? "bg-bg-alt font-semibold" : "text-muted"}`}>
              Của tôi
            </Link>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {a.staff ? (
          <Stat label="Thu nhập ròng tháng này" value={formatVnd(cashIn - cashOut)} hint={`Thu ${formatVnd(cashIn)} · Chi ${formatVnd(cashOut)}`} tone={cashIn - cashOut >= 0 ? "ok" : "danger"} />
        ) : (
          <Stat label="Buổi chụp 14 ngày tới" value={sessions.length} />
        )}
        <Stat label="Lịch chụp trong tháng" value={live.length} />
        <Stat label="Album đang chọn / sửa" value={`${myAlbums.filter((x) => x.stage === "selecting").length} / ${myAlbums.filter((x) => x.stage === "editing").length}`} />
        <Stat label="Khách mới tháng này" value={Number(newClients[0]?.n ?? 0)} />
      </div>

      {year && <YearHome data={year} now={month} />}

      {careDue.length > 0 && (
        <Link href="/khach-hang?muc=cham-soc" className="card flex flex-wrap items-center justify-between gap-2 p-4 text-sm hover:border-line-hover">
          <span>
            <span className="font-semibold">Chăm sóc lại: {careDue.length} khách cưới cũ</span>
            <span className="block text-xs text-muted">
              {careDue.some((d) => d.kind === "tet") ? "Mời chụp ảnh gia đình dịp Tết, " : ""}gợi ý chụp bầu, chụp bé, chụp gia đình
            </span>
          </span>
          <span className="text-muted">Xem danh sách →</span>
        </Link>
      )}

      {totalMs > 0 && (
        <Link href="/kanban" className="card block p-4 hover:border-line-hover">
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="font-semibold">Tiến độ lịch chụp tháng này</span>
            <span className="text-muted">Mở Kanban →</span>
          </div>
          <div className="flex h-2.5 overflow-hidden rounded-full bg-bg-alt">
            {perMs.map((m) => (m.n ? <div key={m.id} style={{ width: `${(m.n / totalMs) * 100}%`, background: m.color }} title={`${m.name}: ${m.n}`} /> : null))}
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
            {perMs.map((m) => (
              <span key={m.id} className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ background: m.color }} />
                {m.name} {m.n}
              </span>
            ))}
          </div>
        </Link>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="min-w-0">
          <h2 className="mb-3 flex items-center gap-2 font-semibold">
            Việc cần làm {openTodos + myAlbums.length > 0 && <span className="rounded-full bg-accent px-1.5 text-xs text-on-inv">{openTodos + myAlbums.length}</span>}
          </h2>
          <div className="card divide-y divide-line">
            {myAlbums.map((al) => (
              <Link key={al.id} href={`/album/${al.id}`} className="flex items-center justify-between gap-2 px-4 py-3 text-sm hover:bg-bg-alt">
                <span className="min-w-0 truncate font-medium">{al.title}</span>
                <span className={`chip shrink-0 ${al.stage === "editing" ? "bg-warn-bg text-warn" : ""}`}>{STAGE_LABEL[al.stage]}</span>
              </Link>
            ))}
            {todoRows.map((t) => (
              <div key={t.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <form action={toggleTodoAction.bind(null, t.id, !t.doneAt)}>
                  <button
                    aria-label={t.doneAt ? "Bỏ đánh dấu xong" : "Đánh dấu xong"}
                    className={`flex h-5 w-5 items-center justify-center rounded-md border ${t.doneAt ? "border-ok bg-ok text-on-inv" : "border-line hover:border-accent"}`}
                  >
                    {t.doneAt && <IconCheck size={13} />}
                  </button>
                </form>
                <span className={`min-w-0 flex-1 break-words ${t.doneAt ? "text-muted line-through" : ""}`}>
                  {t.title}
                  {t.dueDate && <span className={`ml-2 text-xs ${!t.doneAt && t.dueDate < today ? "text-danger" : "text-muted"}`}>{friendlyDate(t.dueDate)}</span>}
                </span>
                <form action={deleteTodoAction.bind(null, t.id)}>
                  <button aria-label="Xoá" className="p-1 text-muted hover:text-danger">
                    <IconTrash size={15} />
                  </button>
                </form>
              </div>
            ))}
            <form action={addTodoAction} className="flex flex-wrap gap-2 p-3">
              <input name="title" required maxLength={200} placeholder="Thêm việc cần làm…" className="field min-w-0 basis-full sm:flex-1 sm:basis-auto" />
              <input name="due" type="date" className="field min-w-0 flex-1 sm:w-auto sm:flex-none" aria-label="Hạn" />
              <button className="btn btn-ghost">Thêm</button>
            </form>
          </div>
        </section>

        <section className="min-w-0">
          <h2 className="mb-3 flex items-center justify-between font-semibold">
            Lịch chụp 14 ngày tới
            <Link href="/lich-chup" className="text-sm font-normal text-muted hover:text-ink">
              Xem lịch →
            </Link>
          </h2>
          {sessions.length === 0 ? (
            <Empty title="Chưa có buổi chụp nào" action={a.staff ? <Link href="/lich-chup/moi" className="btn btn-primary">+ Tạo lịch chụp</Link> : undefined}>
              Các buổi chụp trong 2 tuần tới sẽ hiện ở đây.
            </Empty>
          ) : (
            <ul className="card divide-y divide-line">
              {sessions.map((s) => {
                const m = ms.find((x) => x.id === s.milestoneId);
                return (
                  <li key={s.id}>
                    <Link href={`/lich-chup/${s.bookingId}`} className="flex gap-3 px-4 py-3 text-sm hover:bg-bg-alt">
                      <span className="w-1 shrink-0 rounded-full" style={{ background: m?.color ?? "var(--color-line)" }} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{s.title}</span>
                        <span className="block truncate text-xs text-muted">
                          {friendlyDate(s.date!)}
                          {s.time && ` · ${s.time}${s.endTime ? `–${s.endTime}` : ""}`}
                          {s.clientName && ` · ${s.clientName}`}
                        </span>
                        {s.address && <span className="block truncate text-xs text-muted">{s.address}</span>}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {activity.length > 0 && (
        <section className="min-w-0">
          <h2 className="mb-3 font-semibold">Hoạt động gần đây</h2>
          <ul className="card divide-y divide-line text-sm">
            {activity.map((x) => (
              <li key={x.id} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-2.5">
                <span className="min-w-0">
                  <span className="font-medium">{x.actor}</span> <span className="text-muted">{x.action.toLowerCase()}</span>{" "}
                  {x.href ? (
                    <Link href={x.href} className="hover:underline">
                      {x.detail}
                    </Link>
                  ) : (
                    x.detail
                  )}
                </span>
                <span className="text-xs text-muted">{x.createdAt.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" })}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
