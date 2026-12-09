import type { Metadata } from "next";
import Link from "next/link";
import { desc, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { albums } from "@/db/schema";
import { PageHeader } from "@/components/page-header";
import { IconPlus } from "@/components/icons";
import { albumExpiresAt, isAlbumOpen } from "@/lib/album";

export const metadata: Metadata = { title: "Album" };

const fmt = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" });

export default async function AlbumsPage() {
  const db = await getDb();
  const rows = await db
    .select({
      album: albums,
      picks: sql<number>`(select count(*)::int from album_selections s where s.album_id = "albums"."id")`,
    })
    .from(albums)
    .orderBy(desc(albums.createdAt));

  return (
    <div className="max-w-4xl">
      <PageHeader eyebrow="Giao ảnh cho khách" title="Album">
        <Link href="/album/moi" className="btn btn-primary">
          <IconPlus size={18} /> Tạo album
        </Link>
      </PageHeader>

      {rows.length === 0 ? (
        <div className="card p-6 text-sm leading-relaxed text-muted">
          <p className="mb-2 font-semibold text-ink">Chưa có album nào.</p>
          <ol className="list-decimal space-y-1 pl-5">
            <li>Tải ảnh của khách lên một thư mục Google Drive.</li>
            <li>Chia sẻ thư mục ở chế độ “Bất kỳ ai có đường liên kết”.</li>
            <li>Bấm <b>Tạo album</b>, dán link thư mục, rồi copy link gửi khách qua Zalo.</li>
          </ol>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map(({ album: a, picks }) => {
            const open = isAlbumOpen(a);
            return (
              <li key={a.id}>
                <Link href={`/album/${a.id}`} className="card flex flex-wrap items-center gap-x-4 gap-y-1 p-4 hover:border-ink/40">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{a.title}</p>
                    <p className="text-sm text-muted">
                      {a.code}
                      {a.customerName ? ` · ${a.customerName}` : ""} · tạo {fmt.format(a.createdAt)}
                    </p>
                  </div>
                  {picks > 0 && <span className="chip bg-ok/15 text-ok">Khách đã chọn ảnh</span>}
                  <span className={`chip ${open ? "bg-bg-alt text-ink" : "bg-danger/10 text-danger"}`}>
                    {!a.active ? "Đã khoá" : open ? `Mở đến ${fmt.format(albumExpiresAt(a))}` : "Hết hạn"}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
