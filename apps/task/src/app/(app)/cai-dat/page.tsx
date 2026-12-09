import type { Metadata } from "next";
import {
  addGroup,
  addPerson,
  chooseCalendar,
  deleteGroup,
  deletePerson,
  disconnectGoogle,
  logout,
  updateGroup,
  updatePerson,
} from "@/app/actions";
import { AdminLoginForm } from "@/components/admin-login-form";
import { IconGoogleCal, IconTrash } from "@/components/icons";
import { PageHeader, SectionTitle } from "@/components/page-header";
import { SyncButton } from "@/components/sync-button";
import { getUser } from "@/lib/auth";
import { getLookups } from "@/lib/data";
import { googleConfigured, listCalendars, type GCalCalendar } from "@/lib/google";
import { getCalendarSettings, getSetting } from "@/lib/settings";

export const metadata: Metadata = { title: "Cài đặt" };

const fmt = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" });

export default async function SettingsPage() {
  const [user, { groups, people }, google, calSettings, sync, admin] = await Promise.all([
    getUser(),
    getLookups(),
    getSetting("google"),
    getCalendarSettings(),
    getSetting("sync"),
    getSetting("admin"),
  ]);
  const configured = googleConfigured();
  const connected = Boolean(google?.refreshToken);
  let calendars: GCalCalendar[] = [];
  let calError: string | null = null;
  if (connected) {
    try {
      calendars = await listCalendars();
    } catch (e) {
      calError = e instanceof Error ? e.message : "Không đọc được danh sách lịch";
    }
  }

  return (
    <div className="flex max-w-3xl flex-col gap-10">
      <PageHeader title="Cài đặt" />

      {/* ---------- Google Calendar ---------- */}
      <section>
        <SectionTitle>Google Calendar</SectionTitle>
        <div className="card flex flex-col gap-4 p-4 sm:p-5">
          {!configured ? (
            <p className="text-sm text-muted">
              Chưa cấu hình Google OAuth (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET). Làm theo hướng dẫn trong README để bật đồng bộ lịch.
            </p>
          ) : !connected ? (
            <div className="flex flex-wrap items-center gap-4">
              <IconGoogleCal size={28} className="text-accent" />
              <p className="flex-1 text-sm">
                Kết nối để lấy lịch hẹn từ Google Calendar thành công việc, và đẩy công việc có hạn lên lịch.
              </p>
              <a href="/api/auth/google?connect=1" className="btn btn-primary">Kết nối Google Calendar</a>
            </div>
          ) : (
            <>
              <p className="flex items-center gap-2 text-sm">
                <span className="h-2 w-2 rounded-full bg-ok" /> Đã kết nối với <strong>{google?.email}</strong>
              </p>
              {calError ? (
                <p className="rounded-md bg-[#ecd9d5] px-3 py-2 text-sm text-danger">
                  {calError}. Thử <a className="underline" href="/api/auth/google?connect=1">kết nối lại</a>.
                </p>
              ) : (
                <form action={chooseCalendar} className="flex flex-col gap-3">
                  <label>
                    <span className="label">Lịch dùng để đồng bộ</span>
                    <select name="calendarId" defaultValue={calSettings.calendarId} className="field">
                      {calendars.map((c) => (
                        <option key={c.id} value={c.primary ? "primary" : c.id}>
                          {c.summary}{c.primary ? " (lịch chính)" : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="enabled" defaultChecked={calSettings.enabled} className="h-4 w-4 accent-[#7d6443]" />
                    Bật đồng bộ 2 chiều
                  </label>
                  <div>
                    <button className="btn btn-ghost btn-sm">Lưu cài đặt lịch</button>
                  </div>
                </form>
              )}
              <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
                <SyncButton />
                <span className="text-xs text-muted">
                  {sync?.lastPullAt ? `Lần cuối: ${fmt.format(new Date(sync.lastPullAt))}` : "Chưa đồng bộ lần nào"}
                  {sync?.lastResult ? ` · ${sync.lastResult}` : ""}
                </span>
              </div>
              {sync?.lastError && <p className="text-xs text-danger">Lỗi gần nhất: {sync.lastError.slice(0, 300)}</p>}
              <form action={disconnectGoogle}>
                <button className="text-sm text-danger underline">Ngắt kết nối Google</button>
              </form>
            </>
          )}
        </div>
      </section>

      {/* ---------- Nhóm việc ---------- */}
      <section>
        <SectionTitle count={groups.length}>Nhóm việc</SectionTitle>
        <div className="card divide-y divide-line">
          {groups.map((g) => (
            <div key={g.id} className="flex items-center gap-2 p-3">
              <form action={updateGroup} className="flex flex-1 items-center gap-2">
                <input type="hidden" name="id" value={g.id} />
                <input type="color" name="color" defaultValue={g.color} className="h-10 w-10 shrink-0 cursor-pointer rounded border border-line bg-transparent p-0.5" aria-label="Màu" />
                <input name="name" defaultValue={g.name} className="field" aria-label="Tên nhóm" />
                <button className="btn btn-ghost btn-sm">Lưu</button>
              </form>
              <form action={deleteGroup}>
                <input type="hidden" name="id" value={g.id} />
                <button className="btn btn-sm px-2 text-danger" aria-label={`Xoá nhóm ${g.name}`}>
                  <IconTrash size={17} />
                </button>
              </form>
            </div>
          ))}
          <form action={addGroup} className="flex items-center gap-2 bg-bg-alt/50 p-3">
            <input type="color" name="color" defaultValue="#7d6443" className="h-10 w-10 shrink-0 cursor-pointer rounded border border-line bg-transparent p-0.5" aria-label="Màu" />
            <input name="name" required placeholder="Thêm nhóm việc mới..." className="field" />
            <button className="btn btn-primary btn-sm">Thêm</button>
          </form>
        </div>
      </section>

      {/* ---------- Người phụ trách ---------- */}
      <section>
        <SectionTitle count={people.length}>Người phụ trách</SectionTitle>
        <div className="card divide-y divide-line">
          {people.map((p) => (
            <div key={p.id} className="flex items-start gap-2 p-3">
              <form action={updatePerson} className="grid flex-1 gap-2 sm:grid-cols-[1fr_1fr_1fr_auto_auto] sm:items-center">
                <input type="hidden" name="id" value={p.id} />
                <input name="name" defaultValue={p.name} required className="field" aria-label="Tên" />
                <input name="role" defaultValue={p.role ?? ""} placeholder="Vai trò (thợ chụp, makeup...)" className="field" aria-label="Vai trò" />
                <input name="phone" defaultValue={p.phone ?? ""} placeholder="Số điện thoại" className="field" aria-label="SĐT" />
                <label className="flex items-center gap-1.5 text-sm">
                  <input type="checkbox" name="active" defaultChecked={p.active} className="h-4 w-4 accent-[#7d6443]" /> Đang làm
                </label>
                <button className="btn btn-ghost btn-sm">Lưu</button>
              </form>
              <form action={deletePerson}>
                <input type="hidden" name="id" value={p.id} />
                <button className="btn btn-sm px-2 text-danger" aria-label={`Xoá ${p.name}`}>
                  <IconTrash size={17} />
                </button>
              </form>
            </div>
          ))}
          <form action={addPerson} className="grid gap-2 bg-bg-alt/50 p-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
            <input name="name" required placeholder="Tên người phụ trách" className="field" />
            <input name="role" placeholder="Vai trò" className="field" />
            <input name="phone" placeholder="Số điện thoại" className="field" />
            <button className="btn btn-primary btn-sm">Thêm</button>
          </form>
        </div>
      </section>

      {/* ---------- Đăng nhập bằng mật khẩu ---------- */}
      <section>
        <SectionTitle>Đăng nhập bằng mật khẩu</SectionTitle>
        <AdminLoginForm username={admin?.username ?? null} updatedAt={admin?.updatedAt ?? null} />
      </section>

      {/* ---------- Tài khoản ---------- */}
      <section>
        <SectionTitle>Tài khoản</SectionTitle>
        <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
          <span className="text-sm">Đang đăng nhập: <strong>{user?.email}</strong></span>
          <form action={logout}>
            <button className="btn btn-ghost btn-sm">Đăng xuất</button>
          </form>
        </div>
        <p className="mt-3 text-xs text-muted">
          Cài app lên máy: mở trang này bằng Chrome/Edge, bấm biểu tượng cài đặt trên thanh địa chỉ (hoặc menu ⋮ → “Cài đặt MTK CRM”).
          Trên iPhone: Safari → Chia sẻ → “Thêm vào MH chính”.
        </p>
      </section>
    </div>
  );
}
