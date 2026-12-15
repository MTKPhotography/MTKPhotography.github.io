import type { Metadata } from "next";
import { PageTitle } from "@/components/ui/kit";
import { RentalForm } from "@/components/v2/rental-form";
import { addDays, todayYmd } from "@/lib/dates";
import { requireAccess } from "@/lib/v2/access";
import { rentalFormData } from "@/lib/v2/rental-data";

export const metadata: Metadata = { title: "Tạo đơn thuê" };

export default async function NewRentalPage() {
  await requireAccess({ staff: true });
  const data = await rentalFormData();
  const d = addDays(todayYmd(), 1);
  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle title="Tạo đơn thuê" desc="Bước 1 giữ đồ theo thời gian khách nhận và trả. Bước 2 gắn khách, tiền thuê và tiền cọc." />
      <RentalForm {...data} initial={{ id: null, pickupAt: `${d}T09:00`, returnAt: `${addDays(d, 1)}T18:00`, lines: [], clientId: null, price: 0, deposit: 0, note: "" }} />
    </div>
  );
}
