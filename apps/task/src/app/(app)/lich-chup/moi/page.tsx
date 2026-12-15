import type { Metadata } from "next";
import { BookingWizard } from "@/components/v2/booking-wizard";
import { PageTitle } from "@/components/ui/kit";
import { isValidYmd } from "@/lib/dates";
import { requireAccess } from "@/lib/v2/access";
import { bookingFormData } from "@/lib/v2/form-data";

export const metadata: Metadata = { title: "Tạo lịch chụp" };

export default async function NewBookingPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAccess({ staff: true });
  const sp = await searchParams;
  const data = await bookingFormData();
  const ms = Number(sp.milestone);
  const milestoneId = data.milestones.some((m) => m.id === ms) ? ms : (data.milestones[1] ?? data.milestones[0])?.id ?? null;
  const clientId = data.clients.some((c) => c.id === sp.khach) ? sp.khach! : null;
  return (
    <div>
      <PageTitle title="Tạo lịch chụp" desc="Điền 4 bước: thời gian, khách hàng, gói chụp và người phụ trách. Cột Tóm tắt cập nhật theo từng bước." />
      <BookingWizard
        data={data}
        initial={{
          id: null,
          title: "",
          clientId,
          milestoneId,
          packageId: null,
          price: 0,
          assigneeId: null,
          teamId: null,
          crewFee: 0,
          notes: "",
          kind: "studio",
          sessions: [{ date: isValidYmd(sp.ngay) ? sp.ngay : "", time: "", endTime: "", address: "", brideAddress: "", groomAddress: "" }],
          extras: [],
        }}
      />
    </div>
  );
}
