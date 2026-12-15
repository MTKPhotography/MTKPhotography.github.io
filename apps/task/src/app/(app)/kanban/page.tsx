import type { Metadata } from "next";
import Link from "next/link";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { people } from "@/db/schema";
import { KanbanBoard } from "@/components/v2/kanban-board";
import { PageTitle } from "@/components/ui/kit";
import { todayYmd } from "@/lib/dates";
import { addMonths } from "@/lib/dashboard";
import { requireAccess } from "@/lib/v2/access";
import { listBookingCards, listMilestones } from "@/lib/v2/bookings";

export const metadata: Metadata = { title: "Kanban" };

const monthLabel = (ym: string) => `Tháng ${Number(ym.slice(5))}/${ym.slice(0, 4)}`;

export default async function KanbanPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const a = await requireAccess();
  const sp = await searchParams;
  const thisMonth = todayYmd().slice(0, 7);
  const all = sp.thang === "tat-ca";
  const month = !all && /^\d{4}-\d{2}$/.test(sp.thang ?? "") ? sp.thang! : thisMonth;
  const assigneeId = a.staff ? (sp.nguoi ? Number(sp.nguoi) || undefined : undefined) : (a.personId ?? -1);
  const db = await getDb();
  const [ms, cards, staff] = await Promise.all([
    listMilestones(),
    listBookingCards({ month: all ? undefined : month, assigneeId, q: sp.q }),
    db.select({ id: people.id, name: people.name }).from(people).where(eq(people.active, true)),
  ]);
  const qs = (p: Record<string, string | undefined>) => {
    const u = new URLSearchParams();
    const merged = { thang: sp.thang, nguoi: sp.nguoi, q: sp.q, ...p };
    for (const [k, v] of Object.entries(merged)) if (v) u.set(k, v);
    const s = u.toString();
    return s ? `/kanban?${s}` : "/kanban";
  };
  return (
    <div>
      <PageTitle title="Kanban" desc="Theo dõi từng lịch chụp qua các bước. Kéo thẻ sang cột khác để chuyển bước; thả vào cột Đã giao thì phần tiền còn lại được tính vào Đã thu.">
        {a.staff && (
          <Link href="/lich-chup/moi" className="btn btn-primary">
            + Tạo lịch chụp
          </Link>
        )}
      </PageTitle>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex items-center rounded-xl border border-line bg-surface">
          <Link href={qs({ thang: addMonths(month, -1) })} className="px-3 py-2 text-sm hover:bg-bg-alt" aria-label="Tháng trước">‹</Link>
          <Link href={qs({ thang: undefined })} className={`px-3 py-2 text-sm font-medium ${!all && month === thisMonth ? "text-accent" : ""}`}>
            {all ? "Tất cả" : month === thisMonth ? "Tháng này" : monthLabel(month)}
          </Link>
          <Link href={qs({ thang: addMonths(month, 1) })} className="px-3 py-2 text-sm hover:bg-bg-alt" aria-label="Tháng sau">›</Link>
        </div>
        <Link href={qs({ thang: all ? undefined : "tat-ca" })} className={`chip ${all ? "bg-inv text-on-inv" : ""}`}>
          Mọi tháng
        </Link>
        {a.staff && (
          <form action="/kanban" className="flex flex-wrap items-center gap-2">
            {sp.thang && <input type="hidden" name="thang" value={sp.thang} />}
            <select name="nguoi" defaultValue={sp.nguoi ?? ""} className="field min-h-10 w-auto py-1.5 text-sm">
              <option value="">Mọi người</option>
              {staff.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            <input name="q" defaultValue={sp.q ?? ""} placeholder="Tìm tên, mã, khách…" className="field min-h-10 w-52 py-1.5 text-sm" />
            <button className="btn btn-ghost btn-sm">Lọc</button>
          </form>
        )}
        {a.staff && (
          <Link href="/kanban/milestone" className="btn btn-ghost btn-sm ml-auto">
            Tuỳ chỉnh milestone
          </Link>
        )}
      </div>

      <KanbanBoard milestones={ms.map((m) => ({ id: m.id, name: m.name, color: m.color, isDelivered: m.isDelivered }))} cards={cards} canCreate={a.staff} />
    </div>
  );
}
