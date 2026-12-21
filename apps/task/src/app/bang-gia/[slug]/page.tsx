import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { crmOrigin, getPriceListBySlug } from "@/lib/price-lists";

/** Trang bảng giá khách xem (không cần đăng nhập): /bang-gia/dinh-hon. Luôn nền tối, không theo chế độ ngày/đêm của CRM. */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const [row, origin] = await Promise.all([getPriceListBySlug(slug), crmOrigin()]);
  const title = row ? `Bảng giá ${row.name} · MTK Fotography` : "Bảng giá · MTK Fotography";
  const description = row?.intro?.slice(0, 160) || "Bảng giá dịch vụ chụp ảnh của MTK Fotography.";
  return {
    title: { absolute: title },
    description,
    robots: { index: false, follow: false },
    openGraph: {
      title,
      description,
      type: "website",
      siteName: "MTK Fotography",
      url: `${origin}/bang-gia/${slug}`,
      // Ảnh xem trước khi gửi link qua Messenger, Zalo: logo MTK trên nền tối
      images: [{ url: `${origin}/og-bang-gia.jpg`, width: 1200, height: 630, alt: title }],
    },
    twitter: { card: "summary_large_image", title, description, images: [`${origin}/og-bang-gia.jpg`] },
  };
}

/** Mục "Cần biết" cuối mọi bảng giá (cố định, không sửa trong CRM). */
const TERMS = [
  { title: "Đặt cọc", text: "Cọc 50% để giữ lịch, 50% còn lại thanh toán sau ngày chụp." },
  { title: "Di chuyển", text: "Ngoài nội thành tính phí theo khoảng cách, cộng chi phí thực tế." },
];

const lines = (s: string) => s.split("\n").map((l) => l.trim()).filter(Boolean);

export default async function PublicPriceListPage({ params }: Props) {
  const { slug } = await params;
  const row = await getPriceListBySlug(slug);
  if (!row) notFound();
  const packages = row.packages;

  return (
    <div className="min-h-dvh bg-[#0e0d0c] text-[#f1ece4]">
      <header className="mx-auto max-w-5xl px-5 pt-10 pb-8 text-center sm:pt-14">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-light.png" alt="MTK Fotography" width={162} height={33} className="mx-auto mb-10 h-8 w-auto opacity-90" />
        <p className="eyebrow mb-2 text-lg text-[#c9a86a]">Bảng giá</p>
        <h1 className="h-display text-[2.2rem] leading-[1.05] text-balance sm:text-[3.2rem]">{row.name}</h1>
        {row.intro && (
          <div className="mx-auto mt-5 max-w-2xl space-y-2 text-[1.02rem] leading-relaxed text-[#cfc6b9]">
            {lines(row.intro).map((l, i) => (
              <p key={i}>{l}</p>
            ))}
          </div>
        )}
        <div className="mx-auto mt-8 h-px w-16 bg-[#c9a86a]/60" />
      </header>

      <main className="mx-auto max-w-5xl px-5 pb-16">
        {packages.length === 0 ? (
          <div className="mx-auto max-w-md rounded-2xl border border-[#2f2b27] bg-[#161412] px-6 py-10 text-center">
            <p className="h-display text-xl">Bảng giá đang được cập nhật</p>
            <p className="mt-2 text-sm text-[#a39a8e]">MTK Fotography sẽ gửi bạn thông tin chi tiết sớm nhất.</p>
          </div>
        ) : (
          <div
            className={`grid gap-4 ${packages.length === 1 ? "mx-auto max-w-md" : packages.length === 2 ? "mx-auto max-w-3xl sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3"}`}
          >
            {packages.map((p, i) => (
              <article
                key={i}
                className={`relative flex flex-col rounded-2xl border p-6 ${p.featured ? "border-[#c9a86a] bg-[#1d1a15]" : "border-[#2f2b27] bg-[#161412]"}`}
              >
                {p.featured && (
                  <span className="absolute -top-3 left-6 rounded-full bg-[#c9a86a] px-3 py-1 text-xs font-bold text-[#141312]">
                    Được chọn nhiều
                  </span>
                )}
                <h2 className="h-display text-xl">{p.name}</h2>
                {p.price && <p className="mt-2 text-2xl font-bold whitespace-nowrap text-[#c9a86a]">{p.price}</p>}
                {p.items.length > 0 && (
                  <ul className="mt-5 space-y-2.5 border-t border-[#2f2b27] pt-5 text-[0.95rem] leading-snug text-[#e4ddd2]">
                    {p.items.map((it, j) => (
                      <li key={j} className="flex gap-2.5">
                        <span className="mt-[0.45em] size-1.5 shrink-0 rounded-full bg-[#c9a86a]" />
                        <span>{it}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {p.note && <p className="mt-auto pt-5 text-sm text-[#a39a8e] italic">{p.note}</p>}
              </article>
            ))}
          </div>
        )}

        {row.notes && (
          <section className="mx-auto mt-12 max-w-2xl rounded-2xl border border-[#2f2b27] px-6 py-5">
            <p className="mb-3 text-[0.78rem] font-bold tracking-[0.14em] text-[#a39a8e] uppercase">Ghi chú</p>
            <ul className="space-y-1.5 text-[0.95rem] leading-relaxed text-[#cfc6b9]">
              {lines(row.notes).map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
          </section>
        )}
      </main>

      {/* Cần biết: cố định cho mọi bảng giá */}
      <section className="bg-[#f3f1ec] text-[#141210]">
        <div className="mx-auto grid max-w-5xl gap-8 px-5 py-12 sm:py-16 md:grid-cols-[1fr_2fr] md:gap-10">
          <p className="text-[0.72rem] font-medium tracking-[0.18em] uppercase">Cần biết</p>
          <div className="grid gap-8 sm:grid-cols-2 sm:gap-6">
            {TERMS.map((t) => (
              <div key={t.title} className="border-t border-[#141210] pt-5">
                <h2 className="font-serif text-[1.7rem] leading-none font-normal not-italic tracking-tight uppercase">{t.title}</h2>
                <p className="mt-3 text-[0.92rem] leading-relaxed text-[#3d3934]">{t.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="py-8 text-center text-sm text-[#7d7468]">© MTK Fotography</footer>
    </div>
  );
}
