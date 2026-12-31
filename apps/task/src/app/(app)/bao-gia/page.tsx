import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { CopyButton } from "@/components/copy-button";
import { requireAccess } from "@/lib/v2/access";
import { siteOrigin } from "@/lib/album";
import { priceLink } from "@/lib/price-link";
import { listPriceLists } from "@/lib/price-lists";

export const metadata: Metadata = { title: "Báo giá" };

export default async function PriceListsPage() {
  await requireAccess({ staff: true });
  const rows = await listPriceLists();
  const slugs = rows.map((r) => r.slug);

  return (
    <div className="max-w-4xl">
      <PageHeader eyebrow="Bảng giá gửi khách" title="Báo giá" />

      {/* Gọn: mỗi dòng là tên bảng giá (bấm để sửa) + nút copy link gửi khách */}
      <div className="card divide-y divide-line overflow-hidden">
        {rows.map((r) => (
          <div key={r.id} className="flex items-center gap-3 px-4 py-3">
            <Link href={`/bao-gia/${r.id}`} className="min-w-0 flex-1 truncate text-base font-semibold hover:underline">
              {r.name}
            </Link>
            <CopyButton text={priceLink(siteOrigin(), r.slug, slugs)} label="Copy link" className="btn btn-primary btn-sm shrink-0" />
          </div>
        ))}
      </div>
      <p className="mt-2 text-sm text-muted">Bấm vào tên để sửa giá các gói.</p>
    </div>
  );
}
