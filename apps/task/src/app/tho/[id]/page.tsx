import type { Metadata } from "next";
import { confirmCrewAction } from "@/app/crew-actions";
import { CopyButton } from "@/components/copy-button";
import { IconPhone, IconPin } from "@/components/icons";
import { getCrewShoot, roleFromVai } from "@/lib/contracts";
import { CREW_ROLE_LABEL, shootPlaces, shootWhen } from "@/lib/crew-message";
import { formatDateTime } from "@/lib/money";
import { formatPhone, mapsUrl, phoneDigits, zaloUrl } from "@/lib/text";

/**
 * Trang thợ xem lịch chụp: /tho/{mã buổi}?vai=photo|makeup|quay&t={mã bí mật}. Không cần đăng nhập.
 * Không hiện tiền công, giá trị hợp đồng hay ghi chú hợp đồng.
 */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ vai?: string; t?: string }> };

async function load({ params, searchParams }: Props) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const role = roleFromVai(sp.vai);
  if (!role) return null;
  return getCrewShoot(id, role, sp.t ?? "");
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const v = await load(props);
  const title = v?.date ? `Lịch chụp ${v.date.split("-").reverse().join("/")} · MTK Fotography` : "Lịch chụp · MTK Fotography";
  return {
    title: { absolute: title },
    description: v ? `${CREW_ROLE_LABEL[v.role]} · ${v.clientName}` : undefined,
    robots: { index: false, follow: false },
  };
}

const card = "rounded-2xl border border-[#2f2b27] bg-[#161412] p-5";
const btn = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold";
const btnGhost = `${btn} border border-[#3a352f] text-[#f1ece4] active:bg-[#1d1b18]`;
const label = "mb-2 text-[0.72rem] font-bold tracking-[0.14em] text-[#a39a8e] uppercase";

export default async function CrewShootPage(props: Props) {
  const v = await load(props);
  const { id } = await props.params;
  const sp = await props.searchParams;

  if (!v) {
    return (
      <Shell>
        <div className={`${card} mt-10 text-center`}>
          <p className="h-display text-xl">Link không hợp lệ hoặc đã thay đổi</p>
          <p className="mt-2 text-sm text-[#a39a8e]">Bạn nhắn MTK để nhận link mới nhé.</p>
        </div>
      </Shell>
    );
  }

  const places = shootPlaces(v);
  const cancelled = v.status === "cancelled";
  const others = v.crew.filter((c) => c.role !== v.role);

  return (
    <Shell>
      <p className="eyebrow text-lg text-[#c9a86a]">Lịch chụp · {CREW_ROLE_LABEL[v.role]}</p>
      <h1 className="h-display mt-1 text-[1.9rem] leading-[1.1]">Chào {v.me.name}</h1>

      {cancelled && (
        <div className="mt-5 rounded-2xl border border-[#e5806f] bg-[#3a201b] p-4 font-semibold text-[#e5806f]">
          Buổi chụp này đã huỷ. Bạn không cần đi nữa nhé.
        </div>
      )}

      <section className={`${card} mt-6`}>
        <p className={label}>Thời gian</p>
        <p className="text-xl leading-snug font-bold">{shootWhen(v)}</p>
        <p className="mt-2 text-[#cfc6b9]">
          {v.label ? `${v.label} · ` : ""}
          {v.packageName}
        </p>
        <p className="mt-1 text-sm text-[#7d7468]">Hợp đồng {v.contractCode}</p>
      </section>

      <section className={`${card} mt-3`}>
        <p className={label}>Khách hàng</p>
        <p className="text-lg font-bold">{v.clientName}</p>
        {v.clientPhone ? (
          <>
            <p className="mt-1 text-[#cfc6b9] tabular-nums">{formatPhone(v.clientPhone)}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <a href={`tel:${phoneDigits(v.clientPhone)}`} className={`${btn} bg-[#f1ece4] text-[#141312]`}>
                <IconPhone size={16} /> Gọi khách
              </a>
              <CopyButton text={v.clientPhone} label="Copy SĐT" className={btnGhost} />
              <a href={zaloUrl(v.clientPhone)} target="_blank" rel="noopener" className={btnGhost}>
                Zalo
              </a>
            </div>
          </>
        ) : (
          <p className="mt-1 text-sm text-[#a39a8e]">Chưa có số điện thoại</p>
        )}
      </section>

      {places.length > 0 ? (
        places.map(([name, addr]) => (
          <section key={name} className={`${card} mt-3`}>
            <p className={label}>{name}</p>
            <p className="flex gap-2 leading-snug">
              <IconPin size={18} className="mt-0.5 shrink-0 text-[#c9a86a]" />
              <span>{addr}</span>
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <a href={mapsUrl(addr)} target="_blank" rel="noopener" className={`${btn} bg-[#c9a86a] text-[#141312]`}>
                Mở Google Maps
              </a>
              <CopyButton text={addr} label="Copy địa chỉ" className={btnGhost} />
            </div>
          </section>
        ))
      ) : (
        <section className={`${card} mt-3`}>
          <p className={label}>Địa điểm</p>
          <p className="text-[#a39a8e]">MTK sẽ báo địa điểm sau.</p>
        </section>
      )}

      {others.length > 0 && (
        <section className={`${card} mt-3`}>
          <p className={label}>Ê-kíp cùng buổi</p>
          <ul className="space-y-3">
            {others.map((c) => (
              <li key={c.role} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="rounded-full bg-[#2a2622] px-2.5 py-0.5 text-xs font-semibold">{CREW_ROLE_LABEL[c.role]}</span>
                <span className="font-semibold">{c.name}</span>
                {c.phone && (
                  <a href={`tel:${phoneDigits(c.phone)}`} className="text-sm text-[#cfc6b9] underline underline-offset-4">
                    {formatPhone(c.phone)}
                  </a>
                )}
                <span className={`text-xs ${c.confirmed ? "text-[#8cc4a8]" : "text-[#7d7468]"}`}>
                  {c.confirmed ? "✓ Đã nhận" : "Chưa nhận"}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-6">
        {v.me.confirmed ? (
          <div className="rounded-2xl border border-[#8cc4a8]/50 bg-[#1b2d25] p-4 text-center">
            <p className="font-bold text-[#8cc4a8]">✓ Bạn đã nhận lịch</p>
            {v.me.confirmedAt && <p className="mt-1 text-sm text-[#cfc6b9]">lúc {formatDateTime(v.me.confirmedAt)}</p>}
          </div>
        ) : (
          !cancelled && (
            <form action={confirmCrewAction}>
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="vai" value={sp.vai ?? ""} />
              <input type="hidden" name="t" value={sp.t ?? ""} />
              <button className={`${btn} min-h-14 w-full bg-[#f1ece4] text-base text-[#141312]`}>Xác nhận đã nhận lịch</button>
            </form>
          )
        )}
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-[#0e0d0c] text-[#f1ece4]">
      <main className="mx-auto max-w-md px-4 pt-8 pb-14">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-light.png" alt="MTK Fotography" width={147} height={30} className="mb-8 h-7 w-auto opacity-90" />
        {children}
      </main>
    </div>
  );
}
