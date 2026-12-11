import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { ContractForm } from "@/components/contract-form";
import type { ContractDraft } from "@/lib/contract-draft";
import { getContract, listPackages } from "@/lib/contracts";
import { getLookups } from "@/lib/data";

export const metadata: Metadata = { title: "Sửa hợp đồng" };

export default async function EditContractPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [detail, packages, { people }] = await Promise.all([getContract(id), listPackages(), getLookups()]);
  if (!detail) notFound();
  const { contract: c, shoots } = detail;
  const initial: ContractDraft = {
    id: c.id,
    clientName: c.clientName,
    phone: c.phone ?? "",
    packageId: c.packageId ? String(c.packageId) : "",
    totalAmount: c.totalAmount,
    notes: c.notes ?? "",
    shoots: shoots.map((s) => ({
      id: s.id,
      label: s.label ?? "",
      locationMode: s.locationMode,
      date: s.date ?? "",
      time: s.time ?? "",
      durationMinutes: s.durationMinutes ? String(s.durationMinutes) : "",
      location: s.location ?? "",
      brideLocation: s.brideLocation ?? "",
      groomLocation: s.groomLocation ?? "",
      photoId: s.photoId ? String(s.photoId) : "",
      photoFee: s.photoFee,
      makeupId: s.makeupId ? String(s.makeupId) : "",
      makeupFee: s.makeupFee,
      videoId: s.videoId ? String(s.videoId) : "",
      videoFee: s.videoFee,
    })),
  };
  return (
    <div className="max-w-4xl">
      <PageHeader eyebrow={c.code} title="Sửa hợp đồng" />
      <ContractForm initial={initial} packages={packages} people={people} />
    </div>
  );
}
