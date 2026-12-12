import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { PACKAGE_KIND_LABEL, partnerContracts, partnerLineItems, paymentLogs, payrolls, people, tasks } from "@/db/schema";

/**
 * Tìm thợ theo tên (không phân biệt hoa thường). Chưa có thì thêm mới vào danh sách Thợ.
 * Tên trống → null (chưa giao).
 */
export async function resolvePersonByName(name: string | null | undefined): Promise<number | null> {
  const clean = (name ?? "").trim().replace(/\s+/g, " ");
  if (!clean) return null;
  const db = await getDb();
  const [found] = await db
    .select({ id: people.id, active: people.active })
    .from(people)
    .where(sql`lower(${people.name}) = lower(${clean})`)
    .limit(1);
  if (found) {
    if (!found.active) await db.update(people).set({ active: true }).where(eq(people.id, found.id));
    return found.id;
  }
  const [row] = await db.insert(people).values({ name: clean }).returning({ id: people.id });
  return row.id;
}

/**
 * Show cho đối tác ⇄ một dòng "Công chụp" trong công nợ của tiệm.
 * Có tiệm + đơn giá và chưa huỷ thì tạo/cập nhật dòng; ngược lại thì xoá dòng.
 */
export async function syncPartnerItem(taskId: string) {
  const db = await getDb();
  const [t] = await db.select().from(tasks).where(eq(tasks.id, taskId));
  const [existing] = await db.select({ id: partnerLineItems.id }).from(partnerLineItems).where(eq(partnerLineItems.taskId, taskId));
  const want = t && t.kind === "partner" && t.partnerId && t.price > 0 && t.status !== "cancelled";
  if (!want) {
    if (existing) await db.delete(partnerLineItems).where(eq(partnerLineItems.id, existing.id));
    return;
  }
  const pkg = t.packageKind ? PACKAGE_KIND_LABEL[t.packageKind] : null;
  const description = pkg && !t.title.includes(pkg) ? `Show ${pkg} · ${t.title}` : t.title;
  const values = { partnerId: t.partnerId!, itemType: "shoot" as const, description, amount: t.price, workDate: t.dueDate, taskId };
  if (existing) await db.update(partnerLineItems).set(values).where(eq(partnerLineItems.id, existing.id));
  else await db.insert(partnerLineItems).values(values);
}

/**
 * Lương thợ của một việc: khi việc Xong (có thợ + lương) thì tạo 1 khoản lương chưa trả.
 * Việc chưa xong / đổi thợ / đổi số tiền: khoản chưa trả được xoá hoặc sửa theo.
 * Khoản đã trả thì giữ nguyên.
 */
export async function syncTaskPayroll(taskId: string) {
  const db = await getDb();
  const [t] = await db.select().from(tasks).where(eq(tasks.id, taskId));
  const rows = await db.select().from(payrolls).where(eq(payrolls.taskId, taskId));
  const paid = rows.find((r) => r.status === "paid");
  const unpaid = rows.filter((r) => r.status === "unpaid");
  const want = t && t.status === "done" && t.assigneeId && t.crewFee > 0;

  if (!want || paid) {
    for (const r of unpaid) await db.delete(payrolls).where(eq(payrolls.id, r.id));
  } else {
    let shop: string | null = null;
    if (t.kind === "partner" && t.partnerId) {
      const [p] = await db.select({ name: partnerContracts.shopName }).from(partnerContracts).where(eq(partnerContracts.id, t.partnerId));
      shop = p?.name ?? null;
    }
    const description = [t.title, shop && !t.title.includes(shop) ? shop : null, t.dueDate ? t.dueDate.split("-").reverse().join("/") : null]
      .filter(Boolean)
      .join(" · ");
    const values = { personId: t.assigneeId, role: "photo" as const, description, amount: t.crewFee, taskId };
    if (unpaid[0]) {
      await db.update(payrolls).set(values).where(eq(payrolls.id, unpaid[0].id));
      for (const r of unpaid.slice(1)) await db.delete(payrolls).where(eq(payrolls.id, r.id));
    } else {
      await db.insert(payrolls).values(values);
    }
  }
  if (t) {
    const synced = Boolean(want) || Boolean(paid);
    if (t.payrollSynced !== synced) await db.update(tasks).set({ payrollSynced: synced }).where(eq(tasks.id, taskId));
  }
}

/**
 * Show đối tác đã bấm "Đã thanh toán" ⇄ một đợt thu của tiệm (để công nợ tiệm giảm theo).
 * Bỏ đánh dấu thanh toán / huỷ show thì xoá đợt thu đó.
 */
export async function syncPartnerPayment(taskId: string) {
  const db = await getDb();
  const [t] = await db.select().from(tasks).where(eq(tasks.id, taskId));
  const [existing] = await db.select({ id: paymentLogs.id }).from(paymentLogs).where(eq(paymentLogs.taskId, taskId));
  const want = t && t.kind === "partner" && t.partnerId && t.price > 0 && t.paidAt && t.status !== "cancelled";
  if (!want) {
    if (existing) await db.delete(paymentLogs).where(eq(paymentLogs.id, existing.id));
    return;
  }
  const values = {
    targetType: "partner_contract" as const,
    targetId: t.partnerId!,
    amount: t.price,
    paidAt: t.paidAt!,
    note: `Show: ${t.title}`,
    taskId,
  };
  if (existing) await db.update(paymentLogs).set(values).where(eq(paymentLogs.id, existing.id));
  else await db.insert(paymentLogs).values(values);
}

/** Gọi sau mỗi lần thêm / sửa / đổi trạng thái việc. */
export async function syncTaskMoney(taskId: string) {
  await syncPartnerItem(taskId);
  await syncPartnerPayment(taskId);
  await syncTaskPayroll(taskId);
}

/** Trước khi xoá việc: bỏ dòng công nợ tiệm và khoản lương chưa trả gắn với việc. */
export async function cleanupTaskMoney(taskId: string) {
  const db = await getDb();
  await db.delete(partnerLineItems).where(eq(partnerLineItems.taskId, taskId));
  await db.delete(paymentLogs).where(eq(paymentLogs.taskId, taskId));
  await db.delete(payrolls).where(and(eq(payrolls.taskId, taskId), eq(payrolls.status, "unpaid")));
}
