import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { todayYmd, weekdayLong } from "./dates";

export const MODEL = "claude-opus-5-5";

const DraftSchema = z.object({
  title: z.string().describe("Tên công việc ngắn gọn, ví dụ: 'Chụp pre-wedding Hồ Trị An - Lan & Minh'"),
  customer_name: z.string().nullable(),
  phone: z.string().nullable().describe("Số điện thoại khách, chỉ chữ số, dạng 0xxxxxxxxx"),
  address: z.string().nullable().describe("Địa điểm chụp / giao ảnh / gặp khách"),
  due_date: z.string().nullable().describe("YYYY-MM-DD, đã quy đổi từ 'thứ 7 tuần sau', '15/1'... dựa trên ngày hôm nay"),
  due_time: z.string().nullable().describe("HH:MM 24 giờ, null nếu không nói giờ"),
  duration_minutes: z.number().int().nullable(),
  group: z.string().nullable().describe("Một trong các nhóm việc được liệt kê, null nếu không rõ"),
  assignee: z.string().nullable().describe("Tên người phụ trách nếu hội thoại có nhắc, phải nằm trong danh sách"),
  notes: z.string().nullable().describe("Chi tiết quan trọng: gói chụp, giá, cọc, yêu cầu riêng, số lượng ảnh..."),
  uncertain: z.string().nullable().describe("Điều chưa chắc chắn cần hỏi lại khách, null nếu không có"),
});

const IntakeSchema = z.object({
  summary: z.string().describe("1-2 câu tóm tắt nội dung hội thoại"),
  tasks: z.array(DraftSchema),
});

export type TaskDraft = z.infer<typeof DraftSchema>;
export type IntakeResult = z.infer<typeof IntakeSchema>;

export type IntakeImage = { mediaType: "image/jpeg" | "image/png" | "image/webp" | "image/gif"; data: string };

export class AiNotConfiguredError extends Error {
  constructor() {
    super("Chưa có ANTHROPIC_API_KEY. Thêm key trong phần biến môi trường rồi khởi động lại app.");
  }
}

export class AiRefusedError extends Error {}

let client: Anthropic | null = null;
function getClient() {
  if (!process.env.ANTHROPIC_API_KEY) throw new AiNotConfiguredError();
  client ??= new Anthropic();
  return client;
}

function systemPrompt(groups: string[], peopleNames: string[]) {
  const today = todayYmd();
  return `Bạn là trợ lý của MTK Photography, một studio chụp ảnh (cưới, pre-wedding, kỷ yếu, sự kiện) ở Việt Nam.
Chủ studio dán vào đây đoạn hội thoại với khách (Zalo, Messenger, tin nhắn...) hoặc ảnh chụp màn hình hội thoại, lịch hẹn, phiếu đặt lịch.
Nhiệm vụ: trích ra các công việc cần làm để đưa vào app quản lý công việc của studio.

Hôm nay là ${weekdayLong(today)}, ${today} (giờ Việt Nam). Quy đổi mọi cách nói ngày tương đối ("mai", "thứ 7 này", "cuối tháng", "15/1") ra YYYY-MM-DD.
Nếu ngày đã qua trong năm nay mà ngữ cảnh là hẹn sắp tới thì hiểu là năm sau.

Nhóm việc có sẵn: ${groups.length ? groups.join(", ") : "(chưa có)"}.
Người phụ trách có sẵn: ${peopleNames.length ? peopleNames.join(", ") : "(chưa có)"}.

Quy tắc:
- Mỗi buổi chụp, buổi gặp, hạn giao ảnh... là một công việc riêng. Một hội thoại có thể có nhiều việc, hoặc không có việc nào.
- Chỉ ghi thông tin có trong hội thoại/ảnh. Không bịa số điện thoại, địa chỉ, giờ. Không chắc thì để null và ghi vào "uncertain".
- "Mình", "em", "anh/chị" phía studio là chủ studio; khách là người còn lại.
- Tiêu đề viết tiếng Việt, ngắn, có loại việc + tên khách.
- notes ghi các chi tiết hữu ích khi đi làm: gói, giá, đã cọc bao nhiêu, trang phục, số người, yêu cầu đặc biệt.`;
}

export async function extractTasks(input: {
  text: string;
  images: IntakeImage[];
  groups: string[];
  people: string[];
}): Promise<IntakeResult> {
  const anthropic = getClient();

  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  for (const img of input.images) {
    content.push({ type: "image", source: { type: "base64", media_type: img.mediaType, data: img.data } });
  }
  content.push({
    type: "text",
    text: input.text.trim()
      ? `Nội dung hội thoại:\n\n${input.text.trim()}`
      : "Hãy đọc (các) ảnh ở trên và trích công việc.",
  });

  const response = await anthropic.beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    // Khi model từ chối vì lý do chính sách, API tự chạy lại trên model dự phòng mặc định.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium", format: betaZodOutputFormat(IntakeSchema) },
    system: systemPrompt(input.groups, input.people),
    messages: [{ role: "user", content }],
  });

  if (response.stop_reason === "refusal") {
    throw new AiRefusedError("AI không xử lý được nội dung này. Bạn thử nhập tay giúp mình nhé.");
  }
  if (!response.parsed_output) {
    throw new Error("AI trả về kết quả không đúng định dạng, bạn thử lại nhé.");
  }
  return response.parsed_output;
}
