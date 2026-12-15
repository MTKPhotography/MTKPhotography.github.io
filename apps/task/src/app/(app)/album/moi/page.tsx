import type { Metadata } from "next";
import { AlbumForm } from "@/components/album-form";
import { PageTitle } from "@/components/ui/kit";
import { requireAccess } from "@/lib/v2/access";
import { albumOptions } from "@/lib/v2/album-options";
import { getBooking } from "@/lib/v2/bookings";

export const metadata: Metadata = { title: "Tạo album" };

export default async function NewAlbumPage({ searchParams }: { searchParams: Promise<{ lich?: string }> }) {
  await requireAccess({ staff: true });
  const { lich } = await searchParams;
  const [options, b] = await Promise.all([albumOptions(), lich && /^[0-9a-f-]{36}$/i.test(lich) ? getBooking(lich) : null]);
  const preset = b
    ? {
        title: b.client?.name ?? b.booking.title,
        customerName: b.client?.name ?? null,
        phone: b.contacts[0]?.phone ?? null,
        shootDate: b.sessions.find((s) => s.dueDate)?.dueDate ?? null,
        clientId: b.booking.clientId,
        bookingId: b.booking.id,
      }
    : undefined;
  return (
    <div className="max-w-3xl">
      <PageTitle title="Tạo album" desc="Album lấy ảnh từ thư mục Google Drive. Gửi link cho khách xem, tải và chọn ảnh." />
      <AlbumForm options={options} preset={preset} />
    </div>
  );
}
