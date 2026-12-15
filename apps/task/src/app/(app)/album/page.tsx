import type { Metadata } from "next";
import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { ALBUM_STAGES, albums, clients } from "@/db/schema";
import { Empty, PageTitle, Tabs } from "@/components/ui/kit";
import { albumExpiresAt, isAlbumOpen } from "@/lib/album";
import { requireAccess } from "@/lib/v2/access";

export const metadata: Metadata = { title: "Album" };

const fmt = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" });
const STAGE_LABEL: Record<string, string> = { not_started: "Chưa bắt đầu", selecting: "Khách chọn", editing: "Studio sửa", reviewing: "Khách duyệt", done: "Hoàn tất" };

export default async function AlbumsPage({ searchParams }: { searchParams: Promise<{ buoc?: string }> }) {
  await requireAccess({ staff: true });
  const { buoc } = await searchParams;
  const stage = ALBUM_STAGES.find((s) => s === buoc);
  const db = await getDb();
  const rows = await db
    .select({
      album: albums,
      clientName: clients.name,
      picks: sql<number>`(select count(*)::int from album_selections s where s.album_id = "albums"."id")`,
    })
    .from(albums)
    .leftJoin(clients, eq(clients.id, albums.clientId))
    .orderBy(desc(albums.createdAt));
  const shown = stage ? rows.filter((r) => r.album.stage === stage) : rows;

  return (
    <div>
      <PageTitle title="Album" desc="Giao ảnh cho khách qua link (ảnh lấy từ Google Drive). Theo dõi từng album qua 5 bước: chưa bắt đầu, khách chọn, studio sửa, khách duyệt, hoàn tất.">
        <Link href="/album/moi" className="btn btn-primary">
          + Tạo album
        </Link>
      </PageTitle>
      <Tabs
        active={stage ?? "all"}
        tabs={[
          { key: "all", label: "Tất cả", href: "/album", count: rows.length },
          ...ALBUM_STAGES.map((s) => ({ key: s, label: STAGE_LABEL[s], href: `/album?buoc=${s}`, count: rows.filter((r) => r.album.stage === s).length })),
        ]}
      />
      {shown.length === 0 ? (
        <Empty title={rows.length ? "Không có album ở bước này" : "Chưa có album nào"} action={<Link href="/album/moi" className="btn btn-primary">+ Tạo album</Link>}>
          Tải ảnh của khách lên một thư mục Google Drive, chia sẻ “Bất kỳ ai có đường liên kết”, rồi tạo album và dán link thư mục.
        </Empty>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {shown.map(({ album: a, picks, clientName }) => {
            const open = isAlbumOpen(a);
            const idx = ALBUM_STAGES.indexOf(a.stage);
            return (
              <li key={a.id}>
                <Link href={`/album/${a.id}`} className="card block p-4 hover:border-line-hover">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{a.title}</p>
                      <p className="text-xs text-muted">
                        {a.code}
                        {clientName || a.customerName ? ` · ${clientName ?? a.customerName}` : ""} · tạo {fmt.format(a.createdAt)}
                      </p>
                    </div>
                    <span className={`chip shrink-0 ${!a.active || !open ? "bg-danger-bg text-danger" : ""}`}>
                      {!a.active ? "Đã khoá" : open ? `Mở đến ${fmt.format(albumExpiresAt(a))}` : "Hết hạn"}
                    </span>
                  </div>
                  <div className="mt-3 flex gap-1">
                    {[1, 2, 3, 4].map((i) => (
                      <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= idx ? "bg-accent" : "bg-bg-alt"}`} />
                    ))}
                  </div>
                  <p className="mt-1.5 flex justify-between text-xs text-muted">
                    <span>{STAGE_LABEL[a.stage]}</span>
                    {picks > 0 && <span className="text-ok">Khách đã gửi ảnh chọn</span>}
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
