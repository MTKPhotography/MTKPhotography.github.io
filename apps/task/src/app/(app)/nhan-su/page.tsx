import type { Metadata } from "next";
import Link from "next/link";
import { addPerson, deletePerson, updatePerson } from "@/app/actions";
import { ConfirmButton } from "@/components/confirm-button";
import { IconPhone, IconTrash } from "@/components/icons";
import { PageHeader, SectionTitle } from "@/components/page-header";
import { crewSummaries } from "@/lib/crew";
import { monthEnd } from "@/lib/dashboard";
import { todayYmd } from "@/lib/dates";
import { formatVnd } from "@/lib/money";
import { formatPhone, phoneDigits, zaloUrl } from "@/lib/text";

export const metadata: Metadata = { title: "Thợ" };

const ROLES = ["Photo", "Makeup", "Quay phim", "Retouch", "Photo + Quay phim", "Trợ lý"];

export default async function CrewPage() {
  const month = todayYmd().slice(0, 7);
  const crew = await crewSummaries(`${month}-01`, monthEnd(month));
  const active = crew.filter((c) => c.active);
  const totalUnpaid = crew.reduce((s, c) => s + c.unpaid, 0);

  return (
    <div className="max-w-4xl">
      <PageHeader eyebrow="Người đi làm cho MTK" title="Thợ" />

      <div className="mb-8 grid grid-cols-2 gap-3">
        <div className="card p-3 sm:p-4">
          <span className="block text-xl font-bold tabular-nums">{active.length}</span>
          <span className="text-xs text-muted sm:text-sm">Thợ đang làm</span>
        </div>
        <Link href="/luong" className="card p-3 sm:p-4">
          <span className={`block text-xl font-bold tabular-nums ${totalUnpaid ? "text-danger" : "text-ok"}`}>{formatVnd(totalUnpaid)}</span>
          <span className="text-xs text-muted sm:text-sm">Lương chưa trả</span>
        </Link>
      </div>

      <section className="mb-8">
        <SectionTitle count={crew.length}>Danh sách thợ</SectionTitle>
        {crew.length === 0 ? (
          <p className="card p-4 text-sm text-muted">Chưa có thợ. Thêm ở form bên dưới, hoặc gõ tên thợ khi thêm công việc.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {crew.map((c) => (
              <article key={c.id} className={`card relative p-4 ${c.active ? "" : "opacity-60"}`}>
                <Link href={`/nhan-su/${c.id}`} className="block after:absolute after:inset-0">
                  <h3 className="font-semibold">{c.name}</h3>
                </Link>
                <p className="text-sm text-muted">
                  {[c.role, c.active ? null : "Ngưng làm"].filter(Boolean).join(" · ") || "Chưa ghi vai trò"}
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <span className="block font-semibold tabular-nums">{c.monthShows}</span>
                    <span className="text-xs text-muted">Show tháng này</span>
                  </div>
                  <div>
                    <span className={`block font-semibold tabular-nums ${c.unpaid ? "text-danger" : ""}`}>{formatVnd(c.unpaid)}</span>
                    <span className="text-xs text-muted">Lương chưa trả{c.unpaidCount ? ` (${c.unpaidCount} khoản)` : ""}</span>
                  </div>
                </div>
                {c.phone && (
                  <div className="relative z-10 mt-3 flex gap-2">
                    <a href={`tel:${phoneDigits(c.phone)}`} className="btn btn-ghost btn-sm"><IconPhone size={15} /> {formatPhone(c.phone)}</a>
                    <a href={zaloUrl(c.phone)} target="_blank" rel="noopener" className="btn btn-ghost btn-sm text-zalo">Zalo</a>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="mb-8">
        <SectionTitle>Sửa thông tin thợ</SectionTitle>
        <div className="card divide-y divide-line">
          {crew.map((p) => (
            <div key={p.id} className="flex items-start gap-2 p-3">
              <form action={updatePerson} className="grid flex-1 gap-2 sm:grid-cols-[1fr_1fr_1fr_auto_auto] sm:items-center">
                <input type="hidden" name="id" value={p.id} />
                <input name="name" defaultValue={p.name} required className="field" aria-label="Tên" />
                <input name="role" defaultValue={p.role ?? ""} list="role-options" placeholder="Vai trò (Photo, Makeup...)" className="field" aria-label="Vai trò" />
                <input name="phone" defaultValue={p.phone ?? ""} placeholder="Số điện thoại" className="field" aria-label="SĐT" />
                <label className="flex items-center gap-1.5 text-sm">
                  <input type="checkbox" name="active" defaultChecked={p.active} className="h-4 w-4 accent-accent" /> Đang làm
                </label>
                <button className="btn btn-ghost btn-sm">Lưu</button>
              </form>
              <form action={deletePerson}>
                <input type="hidden" name="id" value={p.id} />
                <ConfirmButton message={`Xoá ${p.name} khỏi danh sách thợ? Các việc và khoản lương cũ vẫn giữ, chỉ bỏ tên.`} className="btn btn-sm px-2 text-danger">
                  <IconTrash size={17} />
                </ConfirmButton>
              </form>
            </div>
          ))}
          <form action={addPerson} className="grid gap-2 bg-bg-alt/50 p-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
            <input name="name" required placeholder="Tên thợ" className="field" aria-label="Tên thợ mới" />
            <input name="role" list="role-options" placeholder="Vai trò (Photo, Makeup...)" className="field" aria-label="Vai trò" />
            <input name="phone" placeholder="Số điện thoại" className="field" aria-label="SĐT" />
            <button className="btn btn-primary btn-sm">Thêm thợ</button>
          </form>
        </div>
      </section>

      <datalist id="role-options">
        {ROLES.map((r) => <option key={r} value={r} />)}
      </datalist>
    </div>
  );
}
