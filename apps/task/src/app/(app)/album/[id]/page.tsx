import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { albumSelections, albums } from "@/db/schema";
import { AlbumForm } from "@/components/album-form";
import { CopyButton } from "@/components/copy-button";
import { PageHeader, SectionTitle } from "@/components/page-header";
import { albumExpiresAt, albumLink, isAlbumOpen, lightroomList } from "@/lib/album";

export const metadata: Metadata = { title: "Album" };

const fmt = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" });
const day = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" });

export default async function AlbumPage({ params }: { params: Promise<{ id: string }> }) {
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

  const link = albumLink(album.code);
  const expires = day.format(albumExpiresAt(album));
  const zaloMsg = [
    `MTK Fotography gửi ${album.customerName ? `${album.customerName} ` : ""}album "${album.title}" ạ.`,
    `Xem${album.allowDownload ? ", tải" : ""}${album.allowSelect ? " và chọn" : ""} ảnh tại: ${link}`,
    album.allowSelect && album.maxSelect ? `Mình chọn tối đa ${album.maxSelect} ảnh rồi bấm “Gửi studio” nhé.` : album.allowSelect ? "Chọn xong mình bấm “Gửi studio” nhé." : "",
    `Album được lưu đến ngày ${expires}, mình nhớ tải ảnh về máy trước thời gian này nha.`,
  ]
    .filter(Boolean)
    .join("\n");

  return (
    <div className="max-w-3xl">
      <PageHeader eyebrow="Album giao ảnh" title={album.title} />

      <section className="card mb-8 p-4 sm:p-5">
        <p className="label">Link gửi khách {isAlbumOpen(album) ? `· mở đến ${expires}` : "· đang đóng"}</p>
        <p className="mb-3 break-all font-mono text-[0.95rem]">{link}</p>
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
          <p className="text-sm text-muted">Khách chưa gửi danh sách. Khi khách bấm “Gửi studio”, danh sách hiện ở đây và trong Công việc.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {picks.map((p, i) => (
              <li key={p.id} className={`card p-4 ${i > 0 ? "opacity-70" : ""}`}>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <b>{p.files.length} ảnh</b>
                  <span className="text-sm text-muted">· gửi lúc {fmt.format(p.createdAt)}{i === 0 ? " (mới nhất)" : ""}</span>
                  <span className="ml-auto flex gap-2">
                    {p.taskId && <Link href={`/viec/${p.taskId}`} className="btn btn-ghost btn-sm">Xem việc</Link>}
                    <CopyButton text={lightroomList(p.files)} label="Copy cho Lightroom" className="btn btn-primary btn-sm" />
                  </span>
                </div>
                {p.note && <p className="mb-2 whitespace-pre-wrap rounded-md bg-bg-alt px-3 py-2 text-sm">“{p.note}”</p>}
                <p className="max-h-40 overflow-auto break-words font-mono text-xs leading-relaxed text-muted">{p.files.join(", ")}</p>
              </li>
            ))}
          </ul>
        )}
        {picks.length > 0 && (
          <p className="mt-3 text-xs text-muted">
            Trong Lightroom: <b>Library → Filter → Text → Filename → Contains</b>, dán danh sách vừa copy, rồi chọn tất cả và gắn cờ/sao.
          </p>
        )}
      </section>

      <SectionTitle>Sửa thông tin album</SectionTitle>
      <AlbumForm album={album} />
    </div>
  );
}
