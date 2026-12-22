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
  return `Bạn là trợ lý của MTK Fotography, một studio chụp ảnh (cưới, pre-wedding, kỷ yếu, sự kiện) ở Việt Nam.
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

// ================= Điền lịch chụp từ chat / ảnh =================

const BookingSessionSchema = z.object({
  date: z.string().nullable().describe("YYYY-MM-DD, đã quy đổi từ cách nói tương đối dựa trên ngày hôm nay"),
  time: z.string().nullable().describe("Giờ bắt đầu HH:MM 24 giờ, null nếu không nói"),
  end_time: z.string().nullable().describe("Giờ kết thúc HH:MM 24 giờ, null nếu không nói"),
  address: z.string().nullable().describe("Địa điểm chụp chung (nhà hàng, nhà thờ, studio...)"),
  bride_address: z.string().nullable().describe("Địa chỉ nhà cô dâu nếu có"),
  groom_address: z.string().nullable().describe("Địa chỉ nhà chú rể nếu có"),
  label: z.string().nullable().describe("Tên buổi, ví dụ 'Lễ gia tiên', 'Lễ nhà thờ', 'Tiệc tối'"),
});

const BookingExtractSchema = z.object({
  summary: z.string().describe("1-2 câu tóm tắt nội dung"),
  title: z.string().describe("Tiêu đề ngắn: loại buổi chụp + tên khách, ví dụ 'Chụp ngày cưới - Lan & Minh'"),
  client_name: z.string().nullable().describe("Tên khách (cô dâu & chú rể nếu là cưới)"),
  phone: z.string().nullable().describe("Số điện thoại khách, chỉ chữ số"),
  email: z.string().nullable(),
  package: z.string().nullable().describe("Tên gói chụp, phải là một trong các gói có sẵn nếu khớp, null nếu không rõ"),
  price: z.number().int().nullable().describe("Giá buổi chụp đã chốt (đồng), chưa gồm dịch vụ thêm; null nếu chưa nói giá"),
  sessions: z.array(BookingSessionSchema).describe("Mỗi buổi/lễ ở thời gian hoặc địa điểm khác nhau là một phần tử"),
  extras: z
    .array(z.object({ name: z.string(), qty: z.number().int(), price: z.number().int().nullable() }))
    .describe("Dịch vụ thêm / phụ phí khách đặt (album, thêm giờ, phụ phí đi tỉnh...). Ưu tiên dùng đúng tên dịch vụ có sẵn"),
  deposit: z.number().int().nullable().describe("Số tiền khách đã/ sẽ cọc nếu có nhắc (đồng)"),
  notes: z.string().nullable().describe("Chi tiết hữu ích khi đi chụp: trang phục, số người, yêu cầu riêng, cọc..."),
  uncertain: z.string().nullable().describe("Điều chưa rõ cần hỏi lại khách, null nếu không có"),
});

export type BookingExtract = z.infer<typeof BookingExtractSchema>;

export async function extractBooking(input: {
  text: string;
  images: IntakeImage[];
  packages: string[];
  addOns: string[];
}): Promise<BookingExtract> {
  const anthropic = getClient();
  const today = todayYmd();
  const content: Anthropic.Beta.BetaContentBlockParam[] = input.images.map((img) => ({
    type: "image",
    source: { type: "base64", media_type: img.mediaType, data: img.data },
  }));
  content.push({
    type: "text",
    text: input.text.trim() ? `Nội dung hội thoại / ghi chú:\n\n${input.text.trim()}` : "Hãy đọc (các) ảnh ở trên.",
  });

  const response = await anthropic.beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium", format: betaZodOutputFormat(BookingExtractSchema) },
    system: `Bạn là trợ lý của MTK Fotography, studio chụp ảnh cưới, pre-wedding, sự kiện ở Việt Nam.
Chủ studio đưa vào đoạn chat với khách (Zalo, Messenger...) và/hoặc ảnh chụp màn hình, phiếu đặt lịch, giấy báo hỷ.
Nhiệm vụ: trích thông tin để điền vào form tạo lịch chụp (sau đó dùng để làm hợp đồng).

Hôm nay là ${weekdayLong(today)}, ${today} (giờ Việt Nam). Quy đổi mọi ngày tương đối ra YYYY-MM-DD; ngày đã qua trong năm nay mà là hẹn sắp tới thì hiểu là năm sau.
Gói chụp có sẵn: ${input.packages.length ? input.packages.join(", ") : "(chưa có)"}.
Dịch vụ thêm có sẵn: ${input.addOns.length ? input.addOns.join(", ") : "(chưa có)"}.

Quy tắc:
- Chỉ ghi thông tin có trong nội dung. Không bịa số điện thoại, địa chỉ, giờ, giá. Không chắc thì để null và ghi vào "uncertain".
- "Mình", "em", "anh/chị" phía studio là chủ studio; khách là người còn lại.
- Giá: dùng con số đã chốt cuối cùng; "8tr5" = 8500000, "12 triệu" = 12000000, "500k" = 500000.
- Một ngày cưới có nhiều lễ (gia tiên, nhà thờ, tiệc) ở giờ/địa điểm khác nhau thì tách thành nhiều buổi.`,
    messages: [{ role: "user", content }],
  });

  if (response.stop_reason === "refusal") {
    throw new AiRefusedError("AI không xử lý được nội dung này. Bạn thử nhập tay giúp mình nhé.");
  }
  if (!response.parsed_output) throw new Error("AI trả về kết quả không đúng định dạng, bạn thử lại nhé.");
  return response.parsed_output;
}

// ================= Soạn điều khoản riêng cho hợp đồng =================

export async function draftContractTerms(info: string, current: string): Promise<string> {
  const anthropic = getClient();
  const response = await anthropic.messages.create({
    model: MODEL,
    max_tokens: 4000,
    output_config: { effort: "low" },
    system: `Bạn soạn "Điều 6. Điều khoản riêng" cho hợp đồng dịch vụ chụp ảnh của MTK Fotography (Bên A: studio, Bên B: khách).
Các điều chung đã có sẵn trong hợp đồng: dịch vụ, giá và cọc 50%, giao sản phẩm, đổi/huỷ lịch, quyền sử dụng hình ảnh. Không lặp lại các điều đó.
Chỉ viết các điều khoản riêng cho buổi chụp này dựa trên thông tin được cung cấp: ví dụ nhiều buổi/lễ, lễ nhà thờ, chụp nhiều địa điểm, đi tỉnh, dịch vụ thêm, yêu cầu đặc biệt trong ghi chú.
Viết tiếng Việt, giọng hợp đồng, ngắn gọn, mỗi khoản một dòng bắt đầu bằng "6.1.", "6.2."... Tối đa 6 khoản. Không bịa số tiền hay thời gian không có trong thông tin.
Chỉ trả về nội dung các khoản, không tiêu đề, không markdown, không lời dẫn.`,
    messages: [
      {
        role: "user",
        content: `Thông tin lịch chụp:\n${info}${current.trim() ? `\n\nBản nháp hiện tại (giữ ý, viết lại cho chuẩn):\n${current.trim()}` : ""}`,
      },
    ],
  });
  if (response.stop_reason === "refusal") throw new AiRefusedError("AI không soạn được nội dung này, bạn viết tay giúp mình nhé.");
  const text = response.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();
  if (!text) throw new Error("AI chưa trả về nội dung, bạn thử lại nhé.");
  return text;
}
