import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { partnerContracts, partnerLineItems, paymentLogs, type PartnerContract } from "@/db/schema";
import { paidTotals } from "./contracts";

/**
 * Đối tác = một sổ công nợ chạy dài với một tiệm:
 * mỗi lần đi làm thêm dòng "Công chụp", phát sinh thêm thì dòng "Phụ phí",
 * tiệm trả lúc nào ghi một đợt thu (payment_logs, target_type = partner_contract).
 */
export type PartnerRow = PartnerContract & {
  total: number;
  paid: number;
  lastPaidAt: Date | null;
  lastWorkDate: string | null;
  itemCount: number;
};

export type PartnerInput = {
  shopName: string;
  contactName: string;
  phone: string;
  collabType: string;
  rateTraditional: number;
  rateReportage: number;
  terms: string;
  notes: string;
};

export async function listPartners(): Promise<PartnerRow[]> {
  const db = await getDb();
  const rows = await db.select().from(partnerContracts).orderBy(desc(partnerContracts.createdAt));
  const ids = rows.map((r) => r.id);
  const [totals, sums] = await Promise.all([
    paidTotals("partner_contract", ids),
    ids.length
      ? db
          .select({
            id: partnerLineItems.partnerId,
            total: sql<number>`coalesce(sum(${partnerLineItems.amount}), 0)::bigint`,
            last: sql<string | null>`max(${partnerLineItems.workDate})`,
            count: sql<number>`count(*)::int`,
          })
          .from(partnerLineItems)
          .where(inArray(partnerLineItems.partnerId, ids))
          .groupBy(partnerLineItems.partnerId)
      : Promise.resolve([]),
  ]);
  return rows.map((p) => {
    const s = sums.find((x) => x.id === p.id);
    const t = totals.get(p.id);
    return {
      ...p,
      total: Number(s?.total ?? 0),
      paid: t?.paid ?? 0,
      lastPaidAt: t?.lastPaidAt ?? null,
      lastWorkDate: s?.last ? String(s.last) : null,
      itemCount: Number(s?.count ?? 0),
    };
  });
}

export async function getPartner(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = await getDb();
  const [partner] = await db.select().from(partnerContracts).where(eq(partnerContracts.id, id));
  if (!partner) return null;
  const [items, payments] = await Promise.all([
    db
      .select()
      .from(partnerLineItems)
      .where(eq(partnerLineItems.partnerId, id))
      .orderBy(desc(partnerLineItems.workDate), desc(partnerLineItems.id)),
    db
      .select()
      .from(paymentLogs)
      .where(and(eq(paymentLogs.targetType, "partner_contract"), eq(paymentLogs.targetId, id)))
      .orderBy(desc(paymentLogs.paidAt)),
  ]);
  const total = items.reduce((s, i) => s + i.amount, 0);
  const paid = payments.reduce((s, p) => s + p.amount, 0);
  return { partner, items, payments, total, paid };
}

function partnerValues(v: PartnerInput) {
  return {
    shopName: v.shopName.trim(),
    contactName: v.contactName.trim() || null,
    phone: v.phone.trim() || null,
    collabType: v.collabType.trim() || null,
    rateTraditional: Math.max(0, Math.round(v.rateTraditional)),
    rateReportage: Math.max(0, Math.round(v.rateReportage)),
    defaultShootRate: Math.max(0, Math.round(v.rateTraditional)),
    terms: v.terms.trim() || null,
    notes: v.notes.trim() || null,
  };
}

export async function createPartner(v: PartnerInput): Promise<string> {
  const db = await getDb();
  const [row] = await db.insert(partnerContracts).values(partnerValues(v)).returning({ id: partnerContracts.id });
  return row.id;
}

export async function updatePartner(id: string, v: PartnerInput) {
  const db = await getDb();
  await db.update(partnerContracts).set(partnerValues(v)).where(eq(partnerContracts.id, id));
}

export async function deletePartner(id: string) {
  const db = await getDb();
  await db.transaction(async (tx) => {
    await tx.delete(paymentLogs).where(and(eq(paymentLogs.targetType, "partner_contract"), eq(paymentLogs.targetId, id)));
    await tx.delete(partnerContracts).where(eq(partnerContracts.id, id));
  });
}

export async function addPartnerItem(item: {
  partnerId: string;
  itemType: "shoot" | "extra";
  description: string;
  amount: number;
  workDate: string | null;
}) {
  const db = await getDb();
  await db.insert(partnerLineItems).values(item);
}

export async function deletePartnerItem(id: number) {
  const db = await getDb();
  await db.delete(partnerLineItems).where(eq(partnerLineItems.id, id));
}


/** Danh sách tiệm cho ô chọn ở form công việc (kèm đơn giá theo gói). */
export async function partnerOptions() {
  const db = await getDb();
  return db
    .select({
      id: partnerContracts.id,
      shopName: partnerContracts.shopName,
      rateTraditional: partnerContracts.rateTraditional,
      rateReportage: partnerContracts.rateReportage,
    })
    .from(partnerContracts)
    .orderBy(partnerContracts.shopName);
}
