import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { albumSelections, albums } from "@/db/schema";
import { AlbumForm } from "@/components/album-form";
import { CopyButton } from "@/components/copy-button";
import { AlbumPicks } from "@/components/v2/album-picks";
import { PageHeader, SectionTitle } from "@/components/page-header";
import { albumExpiresAt, albumLink, albumLinkLegacy, albumPageStatus, isAlbumOpen, lightroomList } from "@/lib/album";
import { setAlbumStageAction } from "@/app/v2-actions";
import { ALBUM_STAGES, bookings, clients } from "@/db/schema";
import { pickThumbs } from "@/lib/drive-photos";
import { requireAccess } from "@/lib/v2/access";
import { albumOptions } from "@/lib/v2/album-options";

const STAGE_LABEL: Record<string, string> = { not_started: "Chưa bắt đầu", selecting: "Khách chọn ảnh", editing: "Studio sửa ảnh", reviewing: "Khách duyệt", done: "Hoàn tất" };

export const metadata: Metadata = { title: "Album" };

const fmt = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" });
const day = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" });

export default async function AlbumPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAccess({ staff: true });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = await getDb();
  const [album] = await db.select().from(albums).where(eq(albums.id, id)).limit(1);
  if (!album) notFound();
  const picks = await db
    .select()
    .from(albumSelections)
    .where(eq(albumSelections.albumId, album.id))
    .orderBy(desc(albumSelections.createdAt));

  const open = isAlbumOpen(album);
  const [options, [client], [booking], pageStatus] = await Promise.all([
    albumOptions(),
    album.clientId ? db.select({ id: clients.id, name: clients.name }).from(clients).where(eq(clients.id, album.clientId)) : Promise.resolve([]),
    album.bookingId ? db.select({ id: bookings.id, title: bookings.title }).from(bookings).where(eq(bookings.id, album.bookingId)) : Promise.resolve([]),
    open ? albumPageStatus(album.code) : Promise.resolve("unknown" as const),
  ]);
  const stageIdx = ALBUM_STAGES.indexOf(album.stage);
  // Trang riêng (có ảnh bìa) chưa có trên website thì dùng link cũ, để khung xem trước không hiện "Không tìm thấy trang"
  const link = pageStatus === "ready" ? albumLink(album.code) : albumLinkLegacy(album.code);
  const expires = day.format(albumExpiresAt(album));
  const zaloMsg = [
    `MTK Fotography gửi ${album.customerName ? `${album.customerName} ` : ""}album "${album.title}" ạ.`,
    `Xem${album.allowDownload ? ", tải" : ""}${album.allowSelect ? " và chọn" : ""} ảnh tại: ${link}`,
    album.allowSelect ? "Chọn xong mình bấm “Gửi studio” nhé." : "",
    album.pin ? `Mã PIN để mở album: ${album.pin}` : "",
    `Album được lưu đến ngày ${expires}, mình nhớ tải ảnh về máy trước thời gian này nha.`,
  ]
    .filter(Boolean)
    .join("\n");

  return (
    <div className="max-w-3xl">
      <PageHeader eyebrow="Album giao ảnh" title={album.title} />

      <section className="card mb-6 p-4 sm:p-5">
        <p className="label">Tiến độ</p>
        <ol className="mb-3 grid grid-cols-5 gap-1 text-center text-[0.7rem] sm:text-xs">
          {ALBUM_STAGES.map((st, i) => (
            <li key={st}>
              <form action={setAlbumStageAction.bind(null, album.id, st)}>
                <button className={`w-full rounded-lg px-1 py-2 ${i === stageIdx ? "bg-accent font-semibold text-on-inv" : i < stageIdx ? "bg-accent/15 text-accent" : "bg-bg-alt text-muted hover:text-ink"}`}>
                  {STAGE_LABEL[st]}
                </button>
              </form>
            </li>
          ))}
        </ol>
        <p className="text-sm text-muted">
          {client ? (
            <>
              Khách:{" "}
              <Link href={`/khach-hang?xem=${client.id}`} className="text-ink hover:underline">
                {client.name}
              </Link>
            </>
          ) : (
            "Chưa gắn khách"
          )}
          {" · "}
          {booking ? (
            <>
              Lịch chụp:{" "}
              <Link href={`/lich-chup/${booking.id}`} className="text-ink hover:underline">
                {booking.title}
              </Link>
            </>
          ) : (
            "Chưa gắn lịch chụp"
          )}
          {album.pin && (
            <>
              {" · "}PIN: <b className="font-mono text-ink">{album.pin}</b>
            </>
          )}
        </p>
      </section>

      <section className="card mb-8 p-4 sm:p-5">
        <p className="label">Link gửi khách {open ? `· mở đến ${expires}` : "· đang đóng"}</p>
        <p className="mb-2 break-all font-mono text-[0.95rem]">{link}</p>
        {pageStatus === "ready" && (
          <p className="mb-3 text-sm text-ok">● Sẵn sàng: gửi qua Messenger, Zalo sẽ hiện tên album và ảnh bìa.</p>
        )}
        {pageStatus === "pending" && (
          <p className="mb-3 rounded-xl bg-bg-alt px-3 py-2 text-sm text-muted">
            ◌ Link có ảnh bìa đang được chuẩn bị, khoảng 15–20 phút nữa mở lại trang này sẽ có link mới hiện tên album và ảnh bìa.
            Trong lúc chờ, nút Copy dùng link thường: khách vẫn xem được ảnh, khung xem trước chỉ có logo studio.
          </p>
        )}
        {pageStatus === "unknown" && <div className="mb-3" />}
        <div className="flex flex-wrap gap-2">
          <CopyButton text={link} label="Copy link" className="btn btn-primary btn-sm" />
          <CopyButton text={zaloMsg} label="Copy tin nhắn Zalo" />
          <a href={link} target="_blank" rel="noopener" className="btn btn-ghost btn-sm">Xem thử</a>
          <a href={`https://drive.google.com/drive/folders/${album.driveFolderId}`} target="_blank" rel="noopener" className="btn btn-ghost btn-sm">Mở thư mục Drive</a>
        </div>
        <p className="mt-3 text-sm text-muted">Mã album: <b className="text-ink">{album.code}</b> (khách cũng có thể nhập mã này ở trang Chọn ảnh trên website).</p>
      </section>

      <section className="mb-10">
        <SectionTitle count={picks.length}>Ảnh khách đã chọn</SectionTitle>
        {picks.length === 0 ? (
          <p className="text-sm text-muted">Khách chưa gửi danh sách. Khi khách bấm “Gửi studio”, danh sách hiện ở đây, trong Việc cần làm và trên chuông thông báo.</p>
        ) : (
          <>
            <AlbumPicks key={picks[0].id} album={album.title} files={picks[0].files} note={picks[0].note} sentAt={fmt.format(picks[0].createdAt)} thumbs={pickThumbs(album.driveFolderId, picks[0].files)} />
            {picks.length > 1 && (
              <details className="mt-3">
                <summary className="cursor-pointer py-2 text-sm font-semibold text-muted">Các lần gửi trước ({picks.length - 1})</summary>
                <ul className="mt-2 flex flex-col gap-3">
                  {picks.slice(1).map((p) => (
                    <li key={p.id} className="card p-4">
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <b>{p.files.length} ảnh</b>
                        <span className="text-sm text-muted">gửi lúc {fmt.format(p.createdAt)}</span>
                        <span className="flex flex-wrap gap-2 sm:ml-auto">
                          <CopyButton text={p.files.join(", ")} label="Copy tên file" />
                          <CopyButton text={lightroomList(p.files)} label="Copy cho Lightroom" />
                        </span>
                      </div>
                      {p.note && <p className="mb-2 whitespace-pre-wrap rounded-xl bg-bg-alt px-3 py-2 text-sm">“{p.note}”</p>}
                      <p className="max-h-40 overflow-auto break-words font-mono text-xs leading-relaxed text-muted">{p.files.join(", ")}</p>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </>
        )}
      </section>

      <SectionTitle>Sửa thông tin album</SectionTitle>
      <AlbumForm album={album} options={options} />
    </div>
  );
}
