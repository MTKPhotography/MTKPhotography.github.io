"use client";

import { useActionState, useTransition } from "react";
import { deleteAlbum, saveAlbum } from "@/app/actions";
import { ALBUM_CATEGORIES, type Album } from "@/db/schema";
import { CATEGORY_LABEL } from "@/lib/album";
import { IconTrash } from "./icons";

export type AlbumOptions = { clients: { id: string; name: string }[]; bookings: { id: string; title: string; clientId: string | null }[] };
type Preset = Partial<Pick<Album, "title" | "customerName" | "phone" | "shootDate" | "clientId" | "bookingId">>;

export function AlbumForm({ album, options, preset }: { album?: Album | null; options: AlbumOptions; preset?: Preset }) {
  const [state, action, saving] = useActionState(saveAlbum, undefined);
  const [deleting, startDelete] = useTransition();
  const v = state?.values;
  // Sau khi báo lỗi: hiện lại đúng chữ đã nhập (key đổi để ô nhập nhận giá trị mới).
  const val = (name: string, fallback: string | number | null | undefined) => v?.[name] ?? (fallback == null ? "" : String(fallback));
  const src = album ?? preset ?? {};
  const checked = (name: string, fallback: boolean) => (v ? v[name] === "on" : fallback);
  const driveLink = album ? `https://drive.google.com/drive/folders/${album.driveFolderId}` : "";

  return (
    <form key={v ? JSON.stringify(v) : "init"} action={action} className="flex flex-col gap-5">
      {album && <input type="hidden" name="id" value={album.id} />}

      <div>
        <label className="label" htmlFor="title">Tên album *</label>
        <input id="title" name="title" required defaultValue={val("title", src.title)} placeholder="VD: Thắm & Phước" className="field text-base font-medium" autoFocus={!album} />
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="category">Loại album</label>
          <select id="category" name="category" defaultValue={val("category", album?.category ?? "cuoi")} className="field">
            {ALBUM_CATEGORIES.map((c) => (
              <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>
            ))}
          </select>
          <p className="mt-1.5 text-xs text-muted">Quyết định dòng chữ nghiêng đầu album và lời cảm ơn cuối trang.</p>
        </div>
        <div>
          <label className="label" htmlFor="shootDate">Ngày chụp</label>
          <input id="shootDate" name="shootDate" type="date" defaultValue={val("shootDate", src.shootDate)} className="field" />
          <p className="mt-1.5 text-xs text-muted">Để trống thì lấy theo ngày trong ảnh.</p>
        </div>
      </div>

      <div>
        <label className="label" htmlFor="subtitle">Lời nhắn cho khách (không bắt buộc)</label>
        <input id="subtitle" name="subtitle" defaultValue={val("subtitle", album?.subtitle)} placeholder="VD: Chúc hai bạn trăm năm hạnh phúc!" className="field" />
      </div>

      <div>
        <label className="label" htmlFor="drive">Link thư mục Google Drive *</label>
        <input id="drive" name="drive" required defaultValue={val("drive", driveLink)} placeholder="https://drive.google.com/drive/folders/…" className="field" inputMode="url" />
        <p className="mt-1.5 text-xs text-muted">
          Trên Drive: bấm chuột phải vào thư mục → <b>Chia sẻ</b> → Quyền truy cập chung: <b>Bất kỳ ai có đường liên kết</b> (Người xem) → <b>Sao chép đường liên kết</b>.
        </p>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="clientId">Khách hàng (trong MTK Manager)</label>
          <select id="clientId" name="clientId" defaultValue={val("clientId", src.clientId)} className="field">
            <option value="">Chưa gắn</option>
            {options.clients.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="bookingId">Lịch chụp</label>
          <select id="bookingId" name="bookingId" defaultValue={val("bookingId", src.bookingId)} className="field">
            <option value="">Chưa gắn</option>
            {options.bookings.map((b) => (
              <option key={b.id} value={b.id}>{b.title}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="customerName">Tên khách</label>
          <input id="customerName" name="customerName" defaultValue={val("customerName", src.customerName)} className="field" />
        </div>
        <div>
          <label className="label" htmlFor="phone">Số điện thoại</label>
          <input id="phone" name="phone" defaultValue={val("phone", src.phone)} className="field" inputMode="tel" />
        </div>
        <div>
          <label className="label" htmlFor="keepDays">Lưu trữ (số ngày)</label>
          <input id="keepDays" name="keepDays" type="number" min={1} max={3650} required defaultValue={val("keepDays", album?.keepDays ?? 60)} className="field" />
          <p className="mt-1.5 text-xs text-muted">Tính từ ngày tạo album. Hết hạn thì link tự đóng.</p>
        </div>
        <div>
          <label className="label" htmlFor="pin">Mã PIN (không bắt buộc)</label>
          <input id="pin" name="pin" inputMode="numeric" pattern="\d{4,8}" maxLength={8} defaultValue={val("pin", album?.pin)} className="field" placeholder="4–8 chữ số" />
          <p className="mt-1.5 text-xs text-muted">Có PIN thì khách phải nhập mã mới xem được album.</p>
        </div>
      </div>

      <fieldset className="flex flex-col gap-3">
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" name="allowSelect" defaultChecked={checked("allowSelect", album?.allowSelect ?? true)} className="size-5 accent-[var(--color-dark)]" />
          Cho khách chọn ảnh gửi studio
        </label>
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" name="allowDownload" defaultChecked={checked("allowDownload", album?.allowDownload ?? true)} className="size-5 accent-[var(--color-dark)]" />
          Cho khách tải ảnh về
        </label>
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" name="active" defaultChecked={checked("active", album?.active ?? true)} className="size-5 accent-[var(--color-dark)]" />
          Đang mở (bỏ chọn để khoá link tạm thời)
        </label>
      </fieldset>

      {state?.error && <p className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">{state.error}</p>}

      <div className="flex flex-wrap items-center gap-3">
        <button className="btn btn-primary" disabled={saving}>
          {saving ? "Đang kiểm tra thư mục…" : album ? "Lưu thay đổi" : "Tạo album"}
        </button>
        {album && (
          <button
            type="button"
            className="btn btn-danger ml-auto"
            disabled={deleting}
            onClick={() => {
              if (confirm("Xoá album này? Link gửi khách sẽ không mở được nữa. Ảnh trên Google Drive vẫn giữ nguyên.")) {
                startDelete(() => deleteAlbum(album.id));
              }
            }}
          >
            <IconTrash size={17} /> Xoá album
          </button>
        )}
      </div>
    </form>
  );
}
