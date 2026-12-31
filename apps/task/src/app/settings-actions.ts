"use server";

import { and, eq, ne, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { ACCESS_ROLES, people, teamMembers, teams, type AccessRole } from "@/db/schema";
import { CONTRACT_DEFAULTS } from "@/lib/contract-template";
import { getSetting, setSetting } from "@/lib/settings";
import { requireAccess } from "@/lib/v2/access";
import { logActivity, NOTIFY_TYPES } from "@/lib/v2/notify";

async function flash(message: string) {
  const store = await cookies();
  store.set("mtk_flash", encodeURIComponent(message), { path: "/", maxAge: 30 });
}
const done = async (msg: string) => {
  revalidatePath("/", "layout");
  await flash(msg);
};
const str = (fd: FormData, k: string, max = 300) => String(fd.get(k) ?? "").trim().slice(0, max);

// ---------------- Chung ----------------

/** Chữ các điều chung của hợp đồng. Ô để trống = dùng chữ mặc định. */
export async function saveContractTemplateAction(fd: FormData) {
  const a = await requireAccess({ staff: true });
  const keys = Object.keys(CONTRACT_DEFAULTS) as (keyof typeof CONTRACT_DEFAULTS)[];
  const value: Record<string, string> = {};
  for (const k of keys) {
    const t = str(fd, k, 4000);
    if (t && t !== CONTRACT_DEFAULTS[k]) value[k] = t;
  }
  await setSetting("contract", value);
  await logActivity(a.name, "Sửa mẫu hợp đồng", "Hợp đồng", "/cai-dat?section=hop-dong");
  await done("Đã lưu mẫu hợp đồng");
}

export async function saveStudioAction(fd: FormData) {
  const a = await requireAccess({ staff: true });
  const name = str(fd, "name", 80);
  if (!name) return flash("Nhập tên studio");
  const prev = (await getSetting("studio")) ?? { name };
  let logo = prev.logo;
  if (fd.get("removeLogo") === "1") logo = undefined;
  const newLogo = str(fd, "logo", 400_000);
  if (newLogo) {
    if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(newLogo)) return flash("Ảnh logo không hợp lệ");
    logo = newLogo;
  }
  await setSetting("studio", {
    name,
    address: str(fd, "address", 200) || undefined,
    phone: str(fd, "phone", 30) || undefined,
    logo,
  });
  await logActivity(a.name, "Sửa thông tin studio", name, "/cai-dat");
  await done("Đã lưu thông tin studio");
}

// ---------------- Thông báo ----------------

export async function saveNotifyAction(fd: FormData) {
  await requireAccess({ staff: true });
  const prefs: Record<string, boolean> = {};
  for (const k of Object.keys(NOTIFY_TYPES)) prefs[k] = fd.get(k) === "on";
  await setSetting("notify", prefs);
  await done("Đã lưu cài đặt thông báo");
}

// ---------------- Thành viên ----------------

export async function saveMemberAction(fd: FormData) {
  const a = await requireAccess({ staff: true });
  const id = Number(fd.get("id"));
  if (!id) return flash("Chọn người trong danh sách");
  const emailRaw = str(fd, "email", 120).toLowerCase();
  const email = emailRaw || null;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return flash("Email chưa đúng");
  const role = String(fd.get("accessRole")) as AccessRole;
  if (!ACCESS_ROLES.includes(role)) return flash("Vai trò không hợp lệ");
  // Chỉ Chủ được cấp quyền Chủ / Quản trị
  if (role !== "photographer" && a.role !== "owner") return flash("Chỉ Chủ studio được cấp quyền Chủ hoặc Quản trị");
  const db = await getDb();
  const [p] = await db.select().from(people).where(eq(people.id, id)).limit(1);
  if (!p) return flash("Không tìm thấy người này");
  if (p.accessRole !== "photographer" && a.role !== "owner") return flash("Chỉ Chủ studio được sửa tài khoản Chủ / Quản trị");
  if (email) {
    const [dup] = await db
      .select({ id: people.id })
      .from(people)
      .where(and(sql`lower(${people.email}) = ${email}`, ne(people.id, id)))
      .limit(1);
    if (dup) return flash("Email này đã gắn với người khác");
  }
  await db.update(people).set({ email, accessRole: role }).where(eq(people.id, id));
  await logActivity(a.name, "Sửa thành viên", `${p.name} · ${role}`, "/cai-dat?section=thanh-vien");
  await done(email ? `Đã lưu. ${p.name} đăng nhập bằng Google với email này.` : `Đã lưu. ${p.name} không đăng nhập MTK Manager.`);
}

// ---------------- Team ----------------

export async function saveTeamAction(fd: FormData) {
  const a = await requireAccess({ staff: true });
  const id = Number(fd.get("id")) || null;
  const name = str(fd, "name", 60);
  if (!name) return flash("Nhập tên team");
  const members = fd
    .getAll("members")
    .map((x) => Number(x))
    .filter((x) => Number.isInteger(x) && x > 0);
  const db = await getDb();
  await db.transaction(async (tx) => {
    let teamId = id;
    if (teamId) await tx.update(teams).set({ name }).where(eq(teams.id, teamId));
    else [{ id: teamId }] = await tx.insert(teams).values({ name }).returning({ id: teams.id });
    await tx.delete(teamMembers).where(eq(teamMembers.teamId, teamId!));
    if (members.length) await tx.insert(teamMembers).values([...new Set(members)].map((personId) => ({ teamId: teamId!, personId })));
  });
  await logActivity(a.name, id ? "Sửa team" : "Thêm team", name, "/cai-dat?section=team");
  await done(id ? "Đã lưu team" : "Đã thêm team");
}

export async function deleteTeamAction(fd: FormData) {
  const a = await requireAccess({ staff: true });
  const id = Number(fd.get("id"));
  if (!id) return;
  const db = await getDb();
  const [t] = await db.delete(teams).where(eq(teams.id, id)).returning({ name: teams.name });
  if (t) await logActivity(a.name, "Xoá team", t.name, "/cai-dat?section=team");
  await done("Đã xoá team");
}
