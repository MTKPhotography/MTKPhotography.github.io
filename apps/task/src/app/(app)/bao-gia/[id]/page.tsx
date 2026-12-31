import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { PriceListForm } from "@/components/price-list-form";
import { PriceSheetEditor } from "@/components/price-sheet-editor";
import { requireAccess } from "@/lib/v2/access";
import { crmOrigin, getPriceList } from "@/lib/price-lists";

export const metadata: Metadata = { title: "Sửa bảng giá" };

export default async function EditPriceListPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAccess({ staff: true });
  const { id } = await params;
  const row = await getPriceList(Number(id));
  if (!row) notFound();
  const origin = await crmOrigin();
  if (row.sheet) {
    return (
      <div>
        <PageHeader eyebrow="Báo giá" title={row.name} />
        <PriceSheetEditor id={row.id} origin={origin} initial={{ name: row.name, slug: row.slug, intro: row.intro, sheet: row.sheet }} />
      </div>
    );
  }
  return (
    <div className="max-w-3xl">
      <PageHeader eyebrow="Báo giá" title={row.name} />
      <PriceListForm
        origin={origin}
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
