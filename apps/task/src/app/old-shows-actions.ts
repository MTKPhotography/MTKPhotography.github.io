"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { formatVnd } from "@/lib/money";
import { getAccess } from "@/lib/v2/access";
import { logActivity } from "@/lib/v2/notify";
import { importOldShows, previewOldShows, StaleError, undoOldShows } from "@/lib/v2/old-shows";
import { OldFileSchema, type Choices, type Preview, type Totals } from "@/lib/v2/old-shows-plan";

const DENY = "Chỉ Chủ sở hữu mới nhập được lịch cũ.";
const BAD = "File này không đúng dạng danh sách lịch cũ. Hãy chọn đúng file .json được gửi cho bạn.";
/** Lỗi của câu lệnh SQL kèm cả tên khách và số tiền, nên chỉ ghi nguyên nhân gốc vào nhật ký máy chủ. */
const logError = (e: unknown) => {
  const c = e instanceof Error && e.cause instanceof Error ? e.cause : e;
  console.error("[lich-cu]", c instanceof Error && !c.message.startsWith("Failed query") ? c.message : "lỗi cơ sở dữ liệu");
};
const owner = async () => {
  const a = await getAccess();
  return a?.role === "owner" ? a : null;
};
const count = z.number().int().min(0);
const Import = z.object({
  file: OldFileSchema,
  choices: z.record(z.string(), z.union([z.enum(["new", "skip"]), z.uuid()])),
  expect: z.object({ create: count, update: count, in: count, out: count }),
});

export async function previewOldShowsAction(file: unknown): Promise<{ preview?: Preview; error?: string }> {
  if (!(await owner())) return { error: DENY };
  const parsed = OldFileSchema.safeParse(file);
  if (!parsed.success) {
    const rows = [...new Set(parsed.error.issues.filter((i) => i.path[0] === "shows" && typeof i.path[1] === "number").map((i) => (i.path[1] as number) + 1))];
    return { error: rows.length ? `Danh sách có dòng chưa đúng (dòng số ${rows.slice(0, 10).join(", ")}${rows.length > 10 ? "…" : ""}). Kiểm tra lại ngày và số tiền ở dòng đó.` : BAD };
  }
  try {
    return { preview: await previewOldShows(parsed.data) };
  } catch (e) {
    logError(e);
    return { error: "Chưa đọc được dữ liệu MTK Manager. Bạn thử lại sau ít phút." };
  }
}

export async function importOldShowsAction(payload: { file: unknown; choices: Choices; expect: Totals }): Promise<{ totals?: Totals; error?: string }> {
  const a = await owner();
  if (!a) return { error: DENY };
  const parsed = Import.safeParse(payload);
  if (!parsed.success) return { error: BAD };
  const { file, choices, expect } = parsed.data;
  try {
    const t = await importOldShows(file, choices, expect, a.name);
    await logActivity(a.name, "Nhập lịch cũ", `${file.title}: ${t.create} show mới, thu ${formatVnd(t.in)}, chi ${formatVnd(t.out)}`, "/tai-chinh/nhap-lich-cu");
    revalidatePath("/", "layout");
    return { totals: t };
  } catch (e) {
    if (e instanceof StaleError) return { error: e.message };
    logError(e);
    return { error: "Có lỗi nên chưa thêm khoản nào vào MTK Manager. Bạn chọn lại file rồi thử lại." };
  }
}

export async function undoOldShowsAction(fileId: string): Promise<{ message?: string; error?: string }> {
  const a = await owner();
  if (!a) return { error: DENY };
  if (!/^[a-z0-9-]{3,40}$/.test(fileId)) return { error: BAD };
  try {
    const r = await undoOldShows(fileId);
    await logActivity(a.name, "Hoàn tác nhập lịch cũ", `Xoá ${r.shows} show, ${r.transactions} khoản tiền`, "/tai-chinh/nhap-lich-cu");
    revalidatePath("/", "layout");
    const kept = r.kept.length ? ` Giữ lại ${r.kept.length} show vì đã có thêm tiền, lương, album hoặc tháng đã khoá sổ: ${r.kept.join("; ")}.` : "";
    return { message: `Đã hoàn tác: xoá ${r.shows} show và ${r.transactions} khoản tiền do file thêm vào.${kept}` };
  } catch (e) {
    logError(e);
    return { error: "Chưa hoàn tác được, dữ liệu giữ nguyên. Bạn thử lại nhé." };
  }
}
