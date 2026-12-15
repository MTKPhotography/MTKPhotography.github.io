import type { Metadata } from "next";
import Link from "next/link";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { bookingRequests, people } from "@/db/schema";
import { BookingMenu } from "@/components/v2/booking-menu";
import { BookingSections } from "@/components/v2/booking-sections";
import { Empty, PageTitle, PayChip } from "@/components/ui/kit";
import { addDays, todayYmd } from "@/lib/dates";
import { addMonths, monthEnd } from "@/lib/dashboard";
import { requireAccess } from "@/lib/v2/access";
import { listBookingCards, listMilestones, listSessions } from "@/lib/v2/bookings";

export const metadata: Metadata = { title: "Lịch chụp" };

const WD = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

export default async function BookingsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const a = await requireAccess();
  const sp = await searchParams;
  const section = a.staff ? (sp.section ?? "lich") : "lich";
  const db = await getDb();
  const [{ n: pendingReq }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(bookingRequests)
    .where(eq(bookingRequests.status, "pending"));
  const counts = { "yeu-cau": Number(pendingReq) };

  return (
    <div>
      <PageTitle title="Lịch chụp" desc="Lịch công việc của studio và nơi thiết lập gói chụp, dịch vụ thêm, lịch làm việc cho khách tự đặt lịch trên website.">
        {a.staff && (
          <Link href="/lich-chup/moi" className="btn btn-primary">
            + Tạo lịch chụp
          </Link>
        )}
      </PageTitle>
      <div className="lg:flex lg:gap-8">
        <BookingMenu active={section} counts={counts} staff={a.staff} />
        <div className="min-w-0 flex-1">
          {section === "lich" ? <Calendar sp={sp} assigneeId={a.staff ? (Number(sp.nguoi) || undefined) : (a.personId ?? -1)} staff={a.staff} /> : <BookingSections section={section} sp={sp} />}
        </div>
      </div>
    </div>
  );
}

async function Calendar({ sp, assigneeId, staff }: { sp: Record<string, string | undefined>; assigneeId?: number; staff: boolean }) {
  const today = todayYmd();
  const month = /^\d{4}-\d{2}$/.test(sp.thang ?? "") ? sp.thang! : today.slice(0, 7);
  const view = sp.xem === "danh-sach" ? "list" : "cal";
  const first = `${month}-01`;
  const last = monthEnd(month);
  const firstWd = (new Date(`${first}T00:00:00`).getDay() + 6) % 7;
  const gridStart = addDays(first, -firstWd);
  const lastWd = (new Date(`${last}T00:00:00`).getDay() + 6) % 7;
  const gridEnd = addDays(last, 6 - lastWd);
  const db = await getDb();
  const [ms, sessions, staffList] = await Promise.all([
    listMilestones(),
    listSessions(gridStart, gridEnd, assigneeId),
    db.select({ id: people.id, name: people.name }).from(people).where(and(eq(people.active, true))),
  ]);
  const color = new Map(ms.map((m) => [m.id, m.color]));
  const msFilter = Number(sp.milestone) || null;
  const shown = sessions.filter((s) => !msFilter || s.milestoneId === msFilter);
  const byDay = new Map<string, typeof shown>();
  for (const s of shown) byDay.set(s.date!, [...(byDay.get(s.date!) ?? []), s]);
  const days: string[] = [];
  for (let d = gridStart; d <= gridEnd; d = addDays(d, 1)) days.push(d);
  const inMonth = shown.filter((s) => s.date! >= first && s.date! <= last);

  const qs = (p: Record<string, string | undefined>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ thang: sp.thang, xem: sp.xem, nguoi: sp.nguoi, milestone: sp.milestone, huy: sp.huy, q: sp.q, ...p })) if (v) u.set(k, v);
    return `/lich-chup${u.size ? `?${u}` : ""}`;
  };
  const monthName = `Tháng ${Number(month.slice(5))}, ${month.slice(0, 4)}`;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Link href={qs({ thang: undefined })} className="btn btn-ghost btn-sm">Hôm nay</Link>
        <div className="flex items-center rounded-xl border border-line bg-surface">
          <Link href={qs({ thang: addMonths(month, -1) })} className="px-3 py-2 text-sm hover:bg-bg-alt" aria-label="Tháng trước">‹</Link>
          <span className="px-2 text-sm font-semibold">{monthName}</span>
          <Link href={qs({ thang: addMonths(month, 1) })} className="px-3 py-2 text-sm hover:bg-bg-alt" aria-label="Tháng sau">›</Link>
        </div>
        <div className="flex rounded-xl border border-line bg-surface p-0.5 text-sm">
          <Link href={qs({ xem: undefined })} className={`rounded-lg px-3 py-1.5 ${view === "cal" ? "bg-bg-alt font-semibold" : "text-muted"}`}>Lịch</Link>
          <Link href={qs({ xem: "danh-sach" })} className={`rounded-lg px-3 py-1.5 ${view === "list" ? "bg-bg-alt font-semibold" : "text-muted"}`}>Danh sách</Link>
        </div>
        <form action="/lich-chup" className="flex flex-wrap items-center gap-2">
          {sp.thang && <input type="hidden" name="thang" value={sp.thang} />}
          {sp.xem && <input type="hidden" name="xem" value={sp.xem} />}
          {staff && (
            <select name="nguoi" defaultValue={sp.nguoi ?? ""} className="field min-h-10 w-auto py-1.5 text-sm" aria-label="Người phụ trách">
              <option value="">Mọi người</option>
              {staffList.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          )}
          <select name="milestone" defaultValue={sp.milestone ?? ""} className="field min-h-10 w-auto py-1.5 text-sm" aria-label="Milestone">
            <option value="">Tất cả milestone</option>
            {ms.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>
          {view === "list" && (
            <label className="flex items-center gap-1.5 text-sm text-muted">
              <input type="checkbox" name="huy" value="1" defaultChecked={sp.huy === "1"} /> Hiện lịch đã huỷ
            </label>
          )}
          <input name="q" defaultValue={sp.q ?? ""} placeholder="Tìm tên, mã, khách…" className="field min-h-10 w-44 py-1.5 text-sm" />
          <button className="btn btn-ghost btn-sm">Áp dụng</button>
        </form>
      </div>

      {view === "list" || sp.q ? (
        <BookingList month={month} q={sp.q} assigneeId={assigneeId} includeCancelled={sp.huy === "1"} msFilter={msFilter} color={color} />
      ) : (
        <div className="grid gap-5 xl:grid-cols-[1fr_17rem]">
          <div className="card overflow-hidden">
            <div className="grid grid-cols-7 border-b border-line text-center text-xs font-semibold text-muted">
              {WD.map((d) => (
                <div key={d} className="py-2">{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {days.map((d) => {
                const list = byDay.get(d) ?? [];
                const out = d < first || d > last;
                return (
                  <div key={d} className={`group relative min-h-20 border-r border-b border-line p-1 sm:min-h-28 ${out ? "bg-bg-alt/40 text-muted" : ""}`}>
                    <div className="flex items-center justify-between">
                      <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs ${d === today ? "bg-accent font-bold text-on-inv" : ""}`}>{Number(d.slice(8))}</span>
                      {staff && (
                        <Link href={`/lich-chup/moi?ngay=${d}`} className="hidden rounded px-1 text-muted group-hover:block hover:text-ink" aria-label={`Tạo lịch ngày ${d}`}>+</Link>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-col gap-0.5">
                      {list.slice(0, 3).map((s) => (
                        <Link
                          key={s.id}
                          href={`/lich-chup/${s.bookingId}`}
                          className="truncate rounded-md px-1 py-0.5 text-[0.68rem] leading-tight font-medium sm:text-xs"
                          style={{ background: `${color.get(s.milestoneId ?? 0) ?? "#71717a"}2e`, borderLeft: `3px solid ${color.get(s.milestoneId ?? 0) ?? "#71717a"}` }}
                          title={`${s.time ?? ""} ${s.title}`}
                        >
                          <span className="hidden sm:inline">{s.time ? `${s.time} ` : ""}</span>
                          {s.clientName ?? s.title}
                        </Link>
                      ))}
                      {list.length > 3 && <span className="px-1 text-[0.68rem] text-muted">+{list.length - 3} lịch</span>}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-3 border-t border-line px-3 py-2 text-xs text-muted">
              {ms.map((m) => (
                <span key={m.id} className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: m.color }} /> {m.name}
                </span>
              ))}
            </div>
          </div>
          <aside>
            <h2 className="mb-2 text-sm font-semibold">Trong tháng · {inMonth.length} buổi</h2>
            {inMonth.length === 0 ? (
              <p className="text-sm text-muted">Chưa có lịch chụp trong tháng này.</p>
            ) : (
              <ol className="flex flex-col gap-3">
                {[...new Set(inMonth.map((s) => s.date!))].map((d) => (
                  <li key={d} id={`ngay-${d}`}>
                    <p className="mb-1 text-xs font-semibold text-muted uppercase">
                      {WD[(new Date(`${d}T00:00:00`).getDay() + 6) % 7]} · {Number(d.slice(8))}/{Number(d.slice(5, 7))}
                    </p>
                    {inMonth
                      .filter((s) => s.date === d)
                      .map((s) => (
                        <Link key={s.id} href={`/lich-chup/${s.bookingId}`} className="mb-1 block rounded-xl border border-line bg-surface p-2 text-sm hover:border-line-hover" style={{ borderLeft: `3px solid ${color.get(s.milestoneId ?? 0) ?? "#71717a"}` }}>
                          <p className="font-medium">{s.title}</p>
                          <p className="text-xs text-muted">
                            {s.time ? `${s.time}${s.endTime ? `–${s.endTime}` : ""} · ` : ""}
                            {s.address ?? s.clientName ?? ""}
                          </p>
                        </Link>
                      ))}
                  </li>
                ))}
              </ol>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

async function BookingList({ month, q, assigneeId, includeCancelled, msFilter, color }: { month: string; q?: string; assigneeId?: number; includeCancelled: boolean; msFilter: number | null; color: Map<number, string> }) {
  const cards = (await listBookingCards({ month: q ? undefined : month, q, assigneeId, includeCancelled })).filter((c) => !msFilter || c.milestoneId === msFilter);
  cards.sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999") || (a.time ?? "").localeCompare(b.time ?? ""));
  if (!cards.length) return <Empty title="Không có lịch chụp nào">Thử đổi tháng hoặc bộ lọc.</Empty>;
  return (
    <div className="card divide-y divide-line">
      {cards.map((c) => (
        <Link key={c.id} href={`/lich-chup/${c.id}`} className="flex flex-wrap items-center gap-3 p-3 hover:bg-bg-alt sm:flex-nowrap">
          <span className="h-10 w-1 shrink-0 rounded-full" style={{ background: color.get(c.milestoneId ?? 0) ?? "#71717a" }} />
          <div className="w-24 shrink-0 text-sm">
            <p className="font-semibold">{c.date ? `${Number(c.date.slice(8))}/${Number(c.date.slice(5, 7))}` : "Chưa có ngày"}</p>
            <p className="text-xs text-muted">{c.time ?? ""}</p>
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{c.title}</p>
            <p className="truncate text-xs text-muted">{[c.clientName, c.address, c.code].filter(Boolean).join(" · ")}</p>
          </div>
          <PayChip total={c.total} paid={c.paid} />
        </Link>
      ))}
    </div>
  );
}
