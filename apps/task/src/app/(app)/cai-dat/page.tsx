import type { Metadata } from "next";
import Link from "next/link";
import { asc, desc, eq } from "drizzle-orm";
import { chooseCalendar, disconnectGoogle, logout } from "@/app/actions";
import { deleteTeamAction, saveContractTemplateAction, saveMemberAction, saveNotifyAction, saveStudioAction, saveTeamAction } from "@/app/settings-actions";
import { AdminLoginForm } from "@/components/admin-login-form";
import { ConfirmButton } from "@/components/confirm-button";
import { IconGoogleCal, IconTrash } from "@/components/icons";
import { SectionTitle } from "@/components/page-header";
import { SyncButton } from "@/components/sync-button";
import { UiSettings } from "@/components/ui-settings";
import { Avatar, Empty, PageTitle, Tabs } from "@/components/ui/kit";
import { LogoField } from "@/components/v2/logo-field";
import { getDb } from "@/db";
import { activityLog, people, teamMembers, teams, type AccessRole } from "@/db/schema";
import { googleConfigured, listCalendars, type GCalCalendar } from "@/lib/google";
import { allowedEmails } from "@/lib/session";
import { contractText } from "@/lib/contract-template";
import { getCalendarSettings, getSetting } from "@/lib/settings";
import { normalizeUi } from "@/lib/ui-prefs";
import { requireAccess, type Access } from "@/lib/v2/access";
import { NOTIFY_TYPES } from "@/lib/v2/notify";

export const metadata: Metadata = { title: "Cài đặt" };

const fmt = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" });

const TABS = [
  { key: "chung", label: "Chung" },
  { key: "hop-dong", label: "Hợp đồng" },
  { key: "thong-bao", label: "Thông báo" },
  { key: "thanh-vien", label: "Thành viên" },
  { key: "team", label: "Team" },
  { key: "nhat-ky", label: "Nhật ký" },
  { key: "tai-khoan", label: "Tài khoản" },
] as const;

const ROLE_LABEL: Record<AccessRole, string> = {
  owner: "Chủ",
  admin: "Quản trị",
  photographer: "Photographer",
};

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const a = await requireAccess();
  const sp = await searchParams;
  const tabs = a.staff ? TABS : TABS.filter((t) => t.key === "tai-khoan");
  const section = tabs.some((t) => t.key === sp.section) ? sp.section! : tabs[0].key;

  return (
    <div className="max-w-4xl">
      <PageTitle title="Cài đặt" desc="Thông tin studio, thông báo, thành viên và tài khoản đăng nhập. Gói chụp, lịch làm việc ở mục Lịch chụp; tài khoản ngân hàng, VAT ở mục Tài chính." />
      {tabs.length > 1 && <Tabs active={section} tabs={tabs.map((t) => ({ key: t.key, label: t.label, href: `/cai-dat?section=${t.key}` }))} />}
      <div className="flex flex-col gap-10">
        {section === "chung" && <GeneralTab owner={a.role === "owner"} />}
        {section === "hop-dong" && <ContractTab />}
        {section === "thong-bao" && <NotifyTab />}
        {section === "thanh-vien" && <MembersTab access={a} />}
        {section === "team" && <TeamsTab edit={sp.sua} />}
        {section === "nhat-ky" && <LogTab />}
        {section === "tai-khoan" && <AccountTab access={a} />}
      </div>
    </div>
  );
}

// ---------------- Hợp đồng ----------------

const CONTRACT_FIELDS = [
  { key: "payment", label: "Điều 2. Thanh toán (phần chữ dưới bảng giá)" },
  { key: "delivery", label: "Điều 3. Giao sản phẩm" },
  { key: "reschedule", label: "Điều 4. Đổi lịch, huỷ hợp đồng" },
  { key: "imageRights", label: "Điều 5. Quyền sử dụng hình ảnh" },
] as const;

async function ContractTab() {
  const t = contractText(await getSetting("contract"));
  return (
    <section>
      <SectionTitle>Mẫu hợp đồng</SectionTitle>
      <p className="-mt-1 mb-3 text-sm text-muted">
        Các điều chung in trong mọi hợp đồng. Mỗi dòng là một khoản. Xoá trắng một ô rồi Lưu để quay về chữ mặc định. Thông tin khách, buổi chụp, giá được điền tự động; điều khoản riêng (Điều 6) sửa trong từng hợp đồng.
      </p>
      <form action={saveContractTemplateAction} className="card flex flex-col gap-4 p-4 sm:p-5">
        {CONTRACT_FIELDS.map((f) => (
          <label key={f.key}>
            <span className="label">{f.label}</span>
            <textarea name={f.key} defaultValue={t[f.key]} className="field min-h-32" />
          </label>
        ))}
        <div>
          <button className="btn btn-primary">Lưu mẫu hợp đồng</button>
        </div>
      </form>
    </section>
  );
}

// ---------------- Chung ----------------

async function GeneralTab({ owner }: { owner: boolean }) {
  const [studio, ui] = await Promise.all([getSetting("studio"), getSetting("ui")]);
  return (
    <>
      <section>
        <SectionTitle>Thông tin studio</SectionTitle>
        <p className="-mt-1 mb-3 text-sm text-muted">Hiện trên hoá đơn in cho khách.</p>
        <form action={saveStudioAction} className="card grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
          <label className="sm:col-span-2">
            <span className="label">Tên studio</span>
            <input name="name" required defaultValue={studio?.name ?? "MTK Fotography"} className="field" />
          </label>
          <label>
            <span className="label">Số điện thoại</span>
            <input name="phone" defaultValue={studio?.phone ?? ""} inputMode="tel" className="field" />
          </label>
          <label>
            <span className="label">Địa chỉ</span>
            <input name="address" defaultValue={studio?.address ?? ""} className="field" />
          </label>
          <div className="sm:col-span-2">
            <span className="label">Logo</span>
            <LogoField current={studio?.logo} />
          </div>
          <div className="sm:col-span-2">
            <button className="btn btn-primary">Lưu thông tin</button>
          </div>
        </form>
      </section>

      <section id="giao-dien">
        <SectionTitle>Giao diện &amp; menu</SectionTitle>
        <UiSettings initial={normalizeUi(ui)} ai={Boolean(process.env.ANTHROPIC_API_KEY)} />
      </section>

      <section id="sao-luu">
        <SectionTitle>Sao lưu dữ liệu</SectionTitle>
        <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="max-w-md text-sm text-muted">
            Tải toàn bộ khách hàng, lịch chụp, giao dịch, hoá đơn, lương, kho đồ, album về máy thành một file. Nên tải trước mỗi lần cập nhật lớn và cất kỹ (file có thông tin khách).
          </p>
          <a href="/api/backup" download className="btn btn-primary">Tải toàn bộ dữ liệu</a>
        </div>
        {owner && (
          <div className="card mt-3 flex flex-wrap items-center justify-between gap-3 p-4">
            <p className="max-w-md text-sm text-muted">
              Thêm lịch chụp và thu chi của những tháng trước từ một file danh sách. Trang tự dò show đã có để không ghi trùng, và cho xem trước khi thêm.
            </p>
            <Link href="/tai-chinh/nhap-lich-cu" className="btn btn-ghost">Nhập lịch cũ</Link>
          </div>
        )}
      </section>
    </>
  );
}

// ---------------- Thông báo ----------------

async function NotifyTab() {
  const prefs = (await getSetting("notify")) ?? {};
  return (
    <section>
      <SectionTitle>Thông báo trong MTK Manager</SectionTitle>
      <p className="-mt-1 mb-3 text-sm text-muted">Thông báo hiện ở biểu tượng chuông trên thanh trên cùng. Không gửi email hay Zalo nên không tốn phí. Tắt loại nào thì loại đó không tạo thông báo mới.</p>
      <form action={saveNotifyAction} className="card divide-y divide-line">
        {Object.entries(NOTIFY_TYPES).map(([k, label]) => (
          <label key={k} className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3.5">
            <span className="text-sm">{label}</span>
            <input type="checkbox" name={k} defaultChecked={prefs[k] !== false} className="h-5 w-5 accent-accent" />
          </label>
        ))}
        <div className="p-4">
          <button className="btn btn-primary">Lưu</button>
        </div>
      </form>
    </section>
  );
}

// ---------------- Thành viên ----------------

async function MembersTab({ access }: { access: Access }) {
  const db = await getDb();
  const list = await db.select().from(people).where(eq(people.active, true)).orderBy(asc(people.name));
  const owners = allowedEmails();
  return (
    <section>
      <SectionTitle count={list.length}>Thành viên</SectionTitle>
      <div className="-mt-1 mb-4 flex flex-col gap-1 text-sm text-muted">
        <p>Nhập email Google của người đó: họ bấm “Đăng nhập bằng Google” trên trang đăng nhập MTK Manager là vào được. Để trống email = không đăng nhập.</p>
        <p>
          <strong className="text-fg">Chủ / Quản trị</strong> xem và sửa mọi thứ. <strong className="text-fg">Photographer</strong> chỉ thấy lịch chụp được giao và lương của mình.
        </p>
        <p>
          Thêm người, mức lương: ở <Link href="/tai-chinh?section=nhan-su" className="text-accent underline">Tài chính › Nhân sự</Link>.
          {owners.length > 0 && ` Email Chủ studio cài trên máy chủ (${owners.length}) luôn đăng nhập được.`}
        </p>
      </div>
      {list.length === 0 ? (
        <Empty title="Chưa có ai" action={<Link href="/tai-chinh?section=nhan-su" className="btn btn-primary">Thêm nhân sự</Link>}>
          Thêm thợ chụp, thợ make-up, trợ lý ở mục Nhân sự trước, rồi quay lại đây để cho họ đăng nhập.
        </Empty>
      ) : (
        <div className="card divide-y divide-line">
          {list.map((p) => {
            const locked = p.accessRole !== "photographer" && access.role !== "owner";
            return (
              <form key={p.id} action={saveMemberAction} className="grid gap-2 p-3 sm:grid-cols-[minmax(0,12rem)_1fr_10.5rem_auto] sm:items-center">
                <input type="hidden" name="id" value={p.id} />
                <div className="flex min-w-0 items-center gap-2">
                  <Avatar name={p.name} color={p.color} />
                  <div className="min-w-0">
                    <p className="truncate font-medium">{p.name}</p>
                    <p className="truncate text-xs text-muted">{[p.role, p.internal ? "Nội bộ" : "Cộng tác"].filter(Boolean).join(" · ")}</p>
                  </div>
                </div>
                <input name="email" type="email" defaultValue={p.email ?? ""} placeholder="email@gmail.com" disabled={locked} className="field" aria-label={`Email của ${p.name}`} />
                <select name="accessRole" defaultValue={p.accessRole} disabled={locked} className="field" aria-label={`Vai trò của ${p.name}`}>
                  {(Object.keys(ROLE_LABEL) as AccessRole[]).map((r) => (
                    <option key={r} value={r} disabled={r !== "photographer" && access.role !== "owner"}>
                      {ROLE_LABEL[r]}
                    </option>
                  ))}
                </select>
                <button className="btn btn-ghost btn-sm" disabled={locked}>Lưu</button>
              </form>
            );
          })}
        </div>
      )}
    </section>
  );
}

// ---------------- Team ----------------

async function TeamsTab({ edit }: { edit?: string }) {
  const db = await getDb();
  const [teamRows, members, staff] = await Promise.all([
    db.select().from(teams).orderBy(asc(teams.name)),
    db.select().from(teamMembers),
    db.select({ id: people.id, name: people.name, color: people.color }).from(people).where(eq(people.active, true)).orderBy(asc(people.name)),
  ]);
  const byTeam = new Map<number, number[]>();
  for (const m of members) byTeam.set(m.teamId, [...(byTeam.get(m.teamId) ?? []), m.personId]);
  const nameOf = new Map(staff.map((s) => [s.id, s]));
  const editing = edit === "moi" ? null : teamRows.find((t) => String(t.id) === edit);

  const form = (t: { id: number; name: string } | null) => {
    const chosen = new Set(t ? byTeam.get(t.id) ?? [] : []);
    return (
      <form action={saveTeamAction} className="card flex flex-col gap-4 p-4 sm:p-5">
        {t && <input type="hidden" name="id" value={t.id} />}
        <label>
          <span className="label">Tên team</span>
          <input name="name" required defaultValue={t?.name ?? ""} placeholder="Ví dụ: Team cưới A" className="field" />
        </label>
        <fieldset>
          <legend className="label">Thành viên</legend>
          {staff.length === 0 ? (
            <p className="text-sm text-muted">Chưa có nhân sự. Thêm ở Tài chính › Nhân sự.</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {staff.map((s) => (
                <label key={s.id} className="flex cursor-pointer items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm">
                  <input type="checkbox" name="members" value={s.id} defaultChecked={chosen.has(s.id)} className="h-4 w-4 accent-accent" />
                  <Avatar name={s.name} color={s.color} size={22} />
                  <span className="truncate">{s.name}</span>
                </label>
              ))}
            </div>
          )}
        </fieldset>
        <div className="flex gap-2">
          <button className="btn btn-primary">{t ? "Lưu team" : "Thêm team"}</button>
          <Link href="/cai-dat?section=team" className="btn btn-ghost">Huỷ</Link>
        </div>
      </form>
    );
  };

  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-3">
        <SectionTitle count={teamRows.length}>Team</SectionTitle>
        {edit !== "moi" && (
          <Link href="/cai-dat?section=team&sua=moi" className="btn btn-primary btn-sm">+ Thêm team</Link>
        )}
      </div>
      <p className="-mt-1 mb-4 text-sm text-muted">Nhóm người hay đi chụp cùng nhau. Khi tạo lịch chụp, chọn cả team làm người phụ trách cho nhanh.</p>
      {edit === "moi" && <div className="mb-4">{form(null)}</div>}
      {teamRows.length === 0 && edit !== "moi" ? (
        <Empty title="Chưa có team" action={<Link href="/cai-dat?section=team&sua=moi" className="btn btn-primary">Thêm team</Link>}>
          Ví dụ: một thợ chính, một thợ phụ và một make-up thường đi cùng nhau.
        </Empty>
      ) : (
        <div className="flex flex-col gap-3">
          {teamRows.map((t) =>
            editing?.id === t.id ? (
              <div key={t.id}>{form(t)}</div>
            ) : (
              <div key={t.id} className="card flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{t.name}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(byTeam.get(t.id) ?? []).map((pid) => {
                      const s = nameOf.get(pid);
                      return s ? (
                        <span key={pid} className="flex items-center gap-1.5 rounded-full bg-bg-alt py-0.5 pl-0.5 pr-2.5 text-xs">
                          <Avatar name={s.name} color={s.color} size={20} /> {s.name}
                        </span>
                      ) : null;
                    })}
                    {!(byTeam.get(t.id) ?? []).length && <span className="text-xs text-muted">Chưa có thành viên</span>}
                  </div>
                </div>
                <Link href={`/cai-dat?section=team&sua=${t.id}`} className="btn btn-ghost btn-sm">Sửa</Link>
                <form action={deleteTeamAction}>
                  <input type="hidden" name="id" value={t.id} />
                  <ConfirmButton message={`Xoá team "${t.name}"? Lịch chụp cũ vẫn giữ người phụ trách.`} className="btn btn-sm px-2 text-danger">
                    <IconTrash size={17} />
                  </ConfirmButton>
                </form>
              </div>
            ),
          )}
        </div>
      )}
    </section>
  );
}

// ---------------- Nhật ký ----------------

async function LogTab() {
  const db = await getDb();
  const [rows, report] = await Promise.all([
    db.select().from(activityLog).orderBy(desc(activityLog.createdAt)).limit(200),
    getSetting("convertV2Report") as Promise<{ ranAt: string; counts: Record<string, number>; checks: { name: string; before: number; after: number; ok: boolean }[] } | null>,
  ]);
  return (
    <>
      <section>
        <SectionTitle count={rows.length}>Nhật ký hoạt động</SectionTitle>
        <p className="-mt-1 mb-3 text-sm text-muted">Ai đã làm gì trong MTK Manager (200 dòng gần nhất).</p>
        {rows.length === 0 ? (
          <Empty title="Chưa có hoạt động nào">Các thao tác như thêm lịch chụp, thu tiền, khoá sổ sẽ được ghi ở đây.</Empty>
        ) : (
          <div className="card divide-y divide-line">
            {rows.map((r) => (
              <div key={r.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-4 py-2.5 text-sm">
                <span className="w-28 shrink-0 text-xs text-muted tabular-nums">{fmt.format(r.createdAt)}</span>
                <span className="font-medium">{r.actor}</span>
                <span className="min-w-0 flex-1">
                  {r.href ? (
                    <Link href={r.href} className="hover:underline">
                      {r.action}
                      {r.detail ? `: ${r.detail}` : ""}
                    </Link>
                  ) : (
                    <>
                      {r.action}
                      {r.detail ? `: ${r.detail}` : ""}
                    </>
                  )}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {report && (
        <section>
          <SectionTitle>Kết quả chuyển dữ liệu sang bản mới</SectionTitle>
          <div className="card p-4">
            <p className="mb-3 text-sm text-muted">Chạy lúc {fmt.format(new Date(report.ranAt))}. Số liệu trước và sau khi chuyển phải khớp nhau.</p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-muted">
                  <tr>
                    <th className="py-1.5 pr-3 font-medium">Kiểm tra</th>
                    <th className="py-1.5 pr-3 text-right font-medium">Trước</th>
                    <th className="py-1.5 pr-3 text-right font-medium">Sau</th>
                    <th className="py-1.5 font-medium" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {report.checks.map((c) => (
                    <tr key={c.name}>
                      <td className="py-1.5 pr-3">{c.name}</td>
                      <td className="py-1.5 pr-3 text-right tabular-nums">{c.before.toLocaleString("vi-VN")}</td>
                      <td className="py-1.5 pr-3 text-right tabular-nums">{c.after.toLocaleString("vi-VN")}</td>
                      <td className={`py-1.5 ${c.ok ? "text-ok" : "text-danger"}`}>{c.ok ? "Khớp" : "Lệch"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}
    </>
  );
}

// ---------------- Tài khoản ----------------

async function AccountTab({ access }: { access: Access }) {
  return (
    <>
      <section>
        <SectionTitle>Tài khoản</SectionTitle>
        <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
          <span className="text-sm">
            Đang đăng nhập: <strong>{access.name}</strong> · {ROLE_LABEL[access.role]}
            <span className="block text-xs text-muted">{access.email}</span>
          </span>
          <form action={logout}>
            <button className="btn btn-ghost btn-sm">Đăng xuất</button>
          </form>
        </div>
        <p className="mt-3 text-xs text-muted">
          Cài app lên máy: mở trang này bằng Chrome/Edge, bấm biểu tượng cài đặt trên thanh địa chỉ (hoặc menu ⋮ → “Cài đặt MTK Manager”). Trên iPhone: Safari → Chia sẻ → “Thêm vào MH chính”.
        </p>
      </section>
      {access.staff && <GoogleCalendarSection />}
      {access.staff && <AdminLoginSection />}
    </>
  );
}

async function AdminLoginSection() {
  const admin = await getSetting("admin");
  return (
    <section>
      <SectionTitle>Đăng nhập bằng mật khẩu (Admin)</SectionTitle>
      <AdminLoginForm username={admin?.username ?? null} updatedAt={admin?.updatedAt ?? null} />
    </section>
  );
}

async function GoogleCalendarSection() {
  const [google, calSettings, sync] = await Promise.all([getSetting("google"), getCalendarSettings(), getSetting("sync")]);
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
    <section>
      <SectionTitle>Google Calendar</SectionTitle>
      <div className="card flex flex-col gap-4 p-4 sm:p-5">
        {!configured ? (
          <p className="text-sm text-muted">Chưa cấu hình Google OAuth (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET). Làm theo hướng dẫn trong README để bật đồng bộ lịch.</p>
        ) : !connected ? (
          <div className="flex flex-wrap items-center gap-4">
            <IconGoogleCal size={28} className="text-accent" />
            <p className="flex-1 text-sm">Kết nối để đẩy các buổi chụp lên Google Calendar và lấy lịch hẹn từ Google Calendar về MTK Manager.</p>
            <a href="/api/auth/google?connect=1" className="btn btn-primary">Kết nối Google Calendar</a>
          </div>
        ) : (
          <>
            <p className="flex items-center gap-2 text-sm">
              <span className="h-2 w-2 rounded-full bg-ok" /> Đã kết nối với <strong>{google?.email}</strong>
            </p>
            <div id="gmail" className="flex flex-wrap items-center gap-3 rounded-xl bg-bg-alt px-3 py-2.5 text-sm">
              <span className="flex-1">
                Gửi email chăm sóc khách bằng Gmail:{" "}
                {google?.canSendMail ? <strong className="text-ok">đã bật</strong> : <strong>chưa bật</strong>}
                <span className="block text-xs text-muted">Thư gửi từ {google?.email} và nằm trong mục Đã gửi của Gmail. Chủ studio bấm nút để cho phép.</span>
              </span>
              {!google?.canSendMail && (
                <a href="/api/auth/google?connect=1&gmail=1" className="btn btn-primary btn-sm">
                  Cho phép gửi email
                </a>
              )}
            </div>
            {calError ? (
              <p className="rounded-xl bg-danger-bg px-3 py-2 text-sm text-danger">
                {calError}. Thử <a className="underline" href="/api/auth/google?connect=1">kết nối lại</a>.
              </p>
            ) : (
              <form action={chooseCalendar} className="flex flex-col gap-3">
                <label>
                  <span className="label">Lịch dùng để đồng bộ</span>
                  <select name="calendarId" defaultValue={calSettings.calendarId} className="field">
                    {calendars.map((c) => (
                      <option key={c.id} value={c.primary ? "primary" : c.id}>
                        {c.summary}
                        {c.primary ? " (lịch chính)" : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="enabled" defaultChecked={calSettings.enabled} className="h-4 w-4 accent-accent" />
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
  );
}
