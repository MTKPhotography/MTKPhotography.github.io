import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "@/db";
import { people, type AccessRole } from "@/db/schema";
import { getUser } from "@/lib/auth";
import { allowedEmails } from "@/lib/session";

export type Access = { email: string; name: string; role: AccessRole; personId: number | null; staff: boolean };

/**
 * Ai đang đăng nhập và được làm gì.
 * - Email trong ALLOWED_EMAILS (và đăng nhập bằng mật khẩu Admin): Chủ sở hữu.
 * - Email của một Thành viên (Cài đặt › Thành viên): theo vai trò của người đó.
 */
export const getAccess = cache(async (): Promise<Access | null> => {
  const user = await getUser();
  if (!user) return null;
  const email = user.email.toLowerCase();
  const db = await getDb();
  const [p] = await db
    .select()
    .from(people)
    .where(and(sql`lower(${people.email}) = ${email}`, eq(people.active, true)))
    .limit(1);
  const isOwner = allowedEmails().includes(email) || email === "dev@localhost" || email === "admin";
  if (isOwner) return { email, name: p?.name ?? "Chủ studio", role: "owner", personId: p?.id ?? null, staff: true };
  if (!p) return null;
  return { email, name: p.name, role: p.accessRole, personId: p.id, staff: p.accessRole !== "photographer" };
});

/** Dùng ở đầu trang / action: chưa đăng nhập → về trang đăng nhập; không đủ quyền → về Tổng quan. */
export async function requireAccess(opts: { staff?: boolean } = {}) {
  const a = await getAccess();
  if (!a) redirect("/login");
  if (opts.staff && !a.staff) redirect("/");
  return a;
}

/** Email này có được đăng nhập không (Chủ hoặc thành viên đang hoạt động có email). */
export async function emailCanLogin(email: string) {
  const e = email.toLowerCase();
  if (allowedEmails().includes(e)) return true;
  const db = await getDb();
  const [p] = await db.select({ id: people.id }).from(people).where(and(sql`lower(${people.email}) = ${e}`, eq(people.active, true))).limit(1);
  return Boolean(p);
}
