import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { PartnerForm } from "@/components/partner-form";
import { getPartner } from "@/lib/partners";

export const metadata: Metadata = { title: "Sửa đối tác" };

export default async function EditPartnerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await getPartner(id);
  if (!d) notFound();
  const p = d.partner;
  return (
    <div className="max-w-3xl">
      <PageHeader eyebrow="Sửa thông tin đối tác" title={p.shopName} />
      <div className="card p-4 sm:p-5">
        <PartnerForm
          submitLabel="Lưu thông tin"
          initial={{
            id: p.id,
            shopName: p.shopName,
            contactName: p.contactName ?? "",
            phone: p.phone ?? "",
            collabType: p.collabType ?? "",
            rateTraditional: p.rateTraditional,
            rateReportage: p.rateReportage,
            terms: p.terms ?? "",
            notes: p.notes ?? "",
          }}
        />
      </div>
    </div>
  );
}
