import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BookingWizard } from "@/components/v2/booking-wizard";
import { PageTitle } from "@/components/ui/kit";
import { requireAccess } from "@/lib/v2/access";
import { getBooking } from "@/lib/v2/bookings";
import { bookingFormData } from "@/lib/v2/form-data";

export const metadata: Metadata = { title: "Sửa lịch chụp" };

export default async function EditBookingPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAccess({ staff: true });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [d, data] = await Promise.all([getBooking(id), bookingFormData()]);
  if (!d) notFound();
  const b = d.booking;
  // Khách đã lưu trữ vẫn phải chọn được
  if (d.client && !data.clients.some((c) => c.id === d.client!.id)) data.clients.unshift({ id: d.client.id, name: d.client.name, phone: d.contacts[0]?.phone ?? null });
  return (
    <div>
      <PageTitle title="Sửa lịch chụp" desc={`${b.title} · ${b.code}`} />
      <BookingWizard
        data={data}
        initial={{
          id: b.id,
          title: b.title,
          clientId: b.clientId,
          milestoneId: b.milestoneId,
          packageId: b.packageId,
          price: b.price,
          assigneeId: b.assigneeId,
          teamId: b.teamId,
          crewFee: b.crewFee,
          notes: b.notes ?? "",
          kind: b.kind === "partner" ? "partner" : "studio",
          sessions: d.sessions.length
            ? d.sessions
                .filter((s) => s.status !== "cancelled")
                .map((s) => ({ id: s.id, date: s.dueDate ?? "", time: s.dueTime ?? "", endTime: s.endTime ?? "", address: s.address ?? "", brideAddress: s.brideAddress ?? "", groomAddress: s.groomAddress ?? "" }))
            : [{ date: "", time: "", endTime: "", address: "", brideAddress: "", groomAddress: "" }],
          extras: d.extras.map((e) => ({ addOnId: e.addOnId, name: e.name, qty: e.qty, price: e.price, cost: e.cost })),
        }}
      />
    </div>
  );
}
