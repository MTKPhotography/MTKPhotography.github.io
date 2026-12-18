import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { CopyButton } from "@/components/copy-button";
import { requireAccess } from "@/lib/v2/access";
import { crmOrigin, listPriceLists, priceListPath } from "@/lib/price-lists";
import { createPriceListAction } from "@/app/price-actions";

export const metadata: Metadata = { title: "Báo giá" };

export default async function PriceListsPage() {
  await requireAccess({ staff: true });
  const [rows, origin] = await Promise.all([listPriceLists(), crmOrigin()]);

  return (
    <div className="max-w-4xl">
      <PageHeader eyebrow="Bảng giá gửi khách" title="Báo giá" />

      <div className="grid gap-3 sm:grid-cols-2">
        {rows.map((r) => {
          const link = origin + priceListPath(r.slug);
          const zalo = `MTK Fotography gửi bạn bảng giá ${r.name}: ${link}`;
          const count = r.packages.length;
          return (
            <div key={r.id} className="card flex flex-col gap-3 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link href={`/bao-gia/${r.id}`} className="text-lg font-bold hover:underline">
                    {r.name}
                  </Link>
                  <p className="text-sm text-muted">{count ? `${count} gói` : "Chưa có gói nào"}</p>
                </div>
                <span className={`chip shrink-0 ${r.published ? "bg-ok-bg text-ok" : "bg-warn-bg text-warn"}`}>
                  {r.published ? "Sẵn sàng" : "Đang soạn"}
                </span>
              </div>
              <p className="break-all font-mono text-[0.85rem] text-muted">{link}</p>
              <div className="mt-auto flex flex-wrap gap-2">
                <CopyButton text={link} label="Copy link" className="btn btn-primary btn-sm" />
                <CopyButton text={zalo} label="Copy tin nhắn Zalo" />
                <a href={priceListPath(r.slug)} target="_blank" rel="noopener" className="btn btn-ghost btn-sm">
                  Xem thử
                </a>
                <Link href={`/bao-gia/${r.id}`} className="btn btn-ghost btn-sm">
                  Sửa
                </Link>
              </div>
            </div>
          );
        })}
      </div>

      <form action={createPriceListAction} className="card mt-6 flex flex-wrap items-end gap-3 p-4">
        <label className="min-w-0 flex-1">
          <span className="label">Thêm bảng giá mới</span>
          <input name="name" required className="field" placeholder="VD: Pre-wedding, Kỷ yếu..." />
        </label>
        <button className="btn btn-primary">+ Thêm bảng giá</button>
      </form>
    </div>
  );
}
