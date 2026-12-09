import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db";
import { intakeLogs } from "@/db/schema";
import { AiNotConfiguredError, AiRefusedError, extractTasks, type IntakeImage } from "@/lib/ai";
import { getUser } from "@/lib/auth";
import { getLookups } from "@/lib/data";
import { isValidHm, isValidYmd } from "@/lib/dates";
import { extractPhone, matchByName } from "@/lib/text";

export const maxDuration = 120;

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const MAX_IMAGES = 8;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export type DraftOut = {
  title: string;
  customerName: string;
  phone: string;
  address: string;
  dueDate: string;
  dueTime: string;
  durationMinutes: string;
  groupId: string;
  assigneeId: string;
  description: string;
  uncertain: string | null;
};

export async function POST(req: NextRequest) {
  if (!(await getUser())) return NextResponse.json({ error: "Bạn cần đăng nhập lại" }, { status: 401 });

  const form = await req.formData();
  const text = String(form.get("text") ?? "").slice(0, 60_000);
  const files = form.getAll("images").filter((f): f is File => f instanceof File && f.size > 0);

  if (!text.trim() && files.length === 0) {
    return NextResponse.json({ error: "Dán hội thoại hoặc chọn ảnh trước nhé" }, { status: 400 });
  }
  if (files.length > MAX_IMAGES) {
    return NextResponse.json({ error: `Tối đa ${MAX_IMAGES} ảnh mỗi lần` }, { status: 400 });
  }

  const images: IntakeImage[] = [];
  for (const f of files) {
    if (!IMAGE_TYPES.has(f.type)) {
      return NextResponse.json({ error: `Không đọc được tệp ${f.name}: chỉ nhận ảnh JPG, PNG, WEBP` }, { status: 400 });
    }
    if (f.size > MAX_IMAGE_BYTES) {
      return NextResponse.json({ error: `Ảnh ${f.name} lớn quá (tối đa 5MB)` }, { status: 400 });
    }
    images.push({
      mediaType: f.type as IntakeImage["mediaType"],
      data: Buffer.from(await f.arrayBuffer()).toString("base64"),
    });
  }

  const { groups, people } = await getLookups();
  const activePeople = people.filter((p) => p.active);

  try {
    const result = await extractTasks({
      text,
      images,
      groups: groups.map((g) => g.name),
      people: activePeople.map((p) => p.name),
    });

    const db = await getDb();
    await db.insert(intakeLogs).values({ inputText: text || null, imageCount: images.length, result });

    const drafts: DraftOut[] = result.tasks.map((t) => {
      const notes = [t.notes].filter(Boolean).join("\n");
      return {
        title: t.title,
        customerName: t.customer_name ?? "",
        phone: extractPhone(t.phone) ?? t.phone ?? "",
        address: t.address ?? "",
        dueDate: isValidYmd(t.due_date) ? t.due_date : "",
        dueTime: isValidHm(t.due_time) ? t.due_time : "",
        durationMinutes: t.duration_minutes ? String(t.duration_minutes) : "",
        groupId: String(matchByName(t.group, groups)?.id ?? ""),
        assigneeId: String(matchByName(t.assignee, activePeople)?.id ?? ""),
        description: notes,
        uncertain: t.uncertain,
      };
    });

    return NextResponse.json({ summary: result.summary, drafts });
  } catch (err) {
    if (err instanceof AiNotConfiguredError || err instanceof AiRefusedError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("[intake]", err);
    return NextResponse.json(
      { error: "AI đang bận hoặc gặp lỗi, bạn thử lại sau ít phút nhé." },
      { status: 502 },
    );
  }
}
