import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/ui/kit";
import { RentalForm } from "@/components/v2/rental-form";
import { requireAccess } from "@/lib/v2/access";
import { rentalFormData } from "@/lib/v2/rental-data";
import { getRental, toVnLocal } from "@/lib/v2/stock";

export const metadata: Metadata = { title: "Sửa đơn thuê" };

export default async function EditRentalPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAccess({ staff: true });
  const id = Number((await params).id);
  const [d, data] = await Promise.all([id ? getRental(id) : null, rentalFormData()]);
  if (!d) notFound();
  // Món đã ẩn / không cho thuê nữa nhưng có trong đơn vẫn phải hiện
  for (const l of d.lines) if (!data.items.some((i) => i.id === l.itemId)) data.items.push({ id: l.itemId, name: l.name, code: l.code, quantity: l.qty, rentPrice: l.rentPrice, photoId: null });
  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle title={`Sửa đơn thuê ${d.r.code}`} />
      <RentalForm
        {...data}
        initial={{ id: d.r.id, pickupAt: toVnLocal(d.r.pickupAt), returnAt: toVnLocal(d.r.returnAt), lines: d.lines.map((l) => ({ itemId: l.itemId, qty: l.qty })), clientId: d.r.clientId, price: d.r.price, deposit: d.r.deposit, note: d.r.note ?? "" }}
      />
    </div>
  );
}
