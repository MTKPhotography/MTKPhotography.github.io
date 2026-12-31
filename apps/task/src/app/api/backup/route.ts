import { getTableName } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import { getUser } from "@/lib/auth";
import { getAccess } from "@/lib/v2/access";
import { todayYmd } from "@/lib/dates";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Các khoá cài đặt chứa bí mật (token Google, mật khẩu đã mã hoá): không đưa vào file sao lưu. */
const SECRET_SETTINGS = new Set(["google", "admin", "loginFails"]);

const TABLES = [
  schema.taskGroups,
  schema.people,
  schema.tasks,
  schema.intakeLogs,
  schema.settings,
  schema.albums,
  schema.albumSelections,
  schema.servicePackages,
  schema.contracts,
  schema.shoots,
  schema.payrolls,
  schema.paymentLogs,
  schema.partnerContracts,
  schema.partnerLineItems,
  schema.expenses,
  schema.priceLists,
  // Bản MTK Manager mới
  schema.clients,
  schema.clientContacts,
  schema.milestones,
  schema.teams,
  schema.teamMembers,
  schema.bookings,
  schema.addOns,
  schema.bookingAddOns,
  schema.transactions,
  schema.invoices,
  schema.salaryRules,
  schema.availability,
  schema.timeOff,
  schema.bookingRequests,
  schema.todos,
  schema.items,
  schema.itemPhotos,
  schema.rentals,
  schema.rentalItems,
  schema.notifications,
  schema.activityLog,
  schema.careLogs,
];

/** Tải toàn bộ dữ liệu MTK Manager thành một file JSON (để giữ trên máy trước khi cập nhật lớn). */
export async function GET() {
  const user = await getUser();
  const access = user ? await getAccess() : null;
  if (!user || !access?.staff) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  const db = await getDb();
  const data: Record<string, unknown[]> = {};
  for (const t of TABLES) {
    const rows = (await db.select().from(t)) as Record<string, unknown>[];
    const name = getTableName(t);
    data[name] = name === "settings" ? rows.filter((r) => !SECRET_SETTINGS.has(String(r.key))) : rows;
  }
  const counts = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v.length]));
  const body = JSON.stringify({ app: "MTK Manager", exportedAt: new Date().toISOString(), counts, data }, null, 2);
  return new NextResponse(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="mtk-manager-sao-luu-${todayYmd()}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
