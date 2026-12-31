import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { PriceListForm } from "@/components/price-list-form";
import { PriceSheetEditor } from "@/components/price-sheet-editor";
import { requireAccess } from "@/lib/v2/access";
import { siteOrigin } from "@/lib/album";
import { getPriceList, listPriceLists } from "@/lib/price-lists";

export const metadata: Metadata = { title: "Sửa bảng giá" };

export default async function EditPriceListPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAccess({ staff: true });
  const { id } = await params;
  const row = await getPriceList(Number(id));
  if (!row) notFound();
  if (row.sheet) {
    const others = (await listPriceLists()).filter((r) => r.id !== row.id).map((r) => r.slug);
    return (
      <div>
        <PageHeader eyebrow="Báo giá" title={row.name} />
        <PriceSheetEditor id={row.id} site={siteOrigin()} otherSlugs={others} initial={{ name: row.name, slug: row.slug, intro: row.intro, sheet: row.sheet }} />
      </div>
    );
  }
  return (
    <div className="max-w-3xl">
      <PageHeader eyebrow="Báo giá" title={row.name} />
      <PriceListForm
        site={siteOrigin()}
        initial={{
          id: row.id,
          name: row.name,
          slug: row.slug,
          intro: row.intro,
          notes: row.notes,
          published: row.published,
          packages: row.packages.map((p) => ({ ...p, items: p.items ?? [] })),
        }}
      />
    </div>
  );
}
