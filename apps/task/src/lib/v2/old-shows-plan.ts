/** Nhập lịch cũ: dạng file, cách dò trùng và cách tính tiền cần thêm. Không đụng cơ sở dữ liệu, dùng cả ở trình duyệt. */
import { z } from "zod";
import { normalize } from "../text";

/** 2026-02-30 → 2026-03-02: khác chuỗi ban đầu nghĩa là ngày không có thật. */
const toUtcYmd = (s: string) => new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10))).toISOString().slice(0, 10);
const ymd = z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/).refine((s) => toUtcYmd(s) === s);
const money = z.number().int().min(0).max(2_000_000_000);

export const OldFileSchema = z.object({
  kind: z.literal("mtk-lich-cu"),
  id: z.string().regex(/^[a-z0-9-]{3,40}$/),
  title: z.string().trim().min(1).max(100),
  shows: z
    .array(
      z.object({
        n: z.number().int().positive(),
        date: ymd,
        title: z.string().trim().min(1).max(200),
        in: money,
        out: z.array(z.object({ category: z.string().trim().min(1).max(60), amount: money.min(1) })).max(10),
        raw: z.string().max(500).default(""),
      }),
    )
    .min(1)
    .max(1000)
    .refine((l) => new Set(l.map((x) => x.n)).size === l.length),
});
export type OldFile = z.infer<typeof OldFileSchema>;
export type OldShow = OldFile["shows"][number];

/** Một lịch chụp đang có trong MTK Manager. */
export type CrmShow = {
  id: string;
  title: string;
  client: string | null;
  dates: string[];
  /** Giá + dịch vụ thêm */
  total: number;
  paid: number;
  spent: number;
  /** Lương chưa trả ở Bảng lương, để nhắc kẻo ghi chi hai lần */
  unpaidWage: number;
};

export type Choice = "new" | "skip" | (string & {});
export type Choices = Record<number, Choice>;
export type LineState = "done" | "locked" | "open";
export type PreviewLine = { n: number; state: LineState; candidates: string[]; suggest: Choice | null };
export type Preview = { file: OldFile; crm: CrmShow[]; lines: PreviewLine[]; lockedThrough: string | null; months: { ym: string; shoots: number; in: number; out: number }[] };

export const keyPrefix = (fileId: string) => `lich-cu:${fileId}:`;

/** Từ chung chung, trùng nhau cũng không nói lên là cùng một show. */
const COMMON = new Set(
  (
    "chup cho cuoi le nha tho voi ben may quay show tiec thoi noi dam hoi psc tt ps truyen thong sang chieu trua toi bao hy ruoc dau anh chi co khach lam film phim " +
    "trong ngay studio tan hon album wedding pre prewedding su kien event beauty beuty concept makeup bridal lich ngo ngay thang luong job zalo"
  ).split(" "),
);

function words(s: string) {
  const w = normalize(s)
    .replace(/phong su( cuoi)?|gia (dinh|tien)|tai gia/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((x) => x && !/^\d/.test(x));
  const out = new Set(w.filter((x) => x.length >= 3 && !COMMON.has(x)));
  // Ghép hai từ liền nhau: "lan huong" khớp "lanhuong", và nhận ra tên hai chữ ngắn
  for (let i = 1; i < w.length; i++) if (!COMMON.has(w[i - 1]) && (w[i - 1].length > 1 || !COMMON.has(w[i]))) out.add(w[i - 1] + w[i]);
  return out;
}

export function sameName(a: string, b: string) {
  const x = words(a);
  return [...words(b)].some((w) => x.has(w));
}

/**
 * Đề xuất cho từng dòng: chỉ tự gắn vào show có sẵn khi cùng ngày, trùng tên, và khớp đúng một cặp.
 * Cùng ngày nhưng khác tên (hoặc khớp nhiều nơi) thì để trống cho chủ tiệm chọn.
 */
export function suggest(shows: OldShow[], crm: CrmShow[], state: (s: OldShow) => LineState): PreviewLine[] {
  const open = shows.filter((s) => state(s) === "open");
  const cand = new Map(open.map((s) => [s.n, crm.filter((c) => c.dates.includes(s.date))]));
  const named = new Map(open.map((s) => [s.n, cand.get(s.n)!.filter((c) => sameName(s.title, `${c.title} ${c.client ?? ""}`)).map((c) => c.id)]));
  const picked = new Map<number, string>();
  for (const [n, ids] of named) {
    if (ids.length === 1 && ![...named].some(([m, other]) => m !== n && other.includes(ids[0]))) picked.set(n, ids[0]);
  }
  const taken = new Set(picked.values());
  return shows.map((s) => {
    const list = cand.get(s.n) ?? [];
    const free = list.filter((c) => !taken.has(c.id));
    return {
      n: s.n,
      state: state(s),
      candidates: list.map((c) => c.id),
      suggest: state(s) !== "open" ? "skip" : (picked.get(s.n) ?? (free.length ? null : "new")),
    };
  });
}

export type Additions = { in: number; out: { category: string; amount: number }[]; price: number | null };

/** Tiền cần thêm cho một dòng. `crm` = show có sẵn được chọn, null = tạo show mới. Không bao giờ ghi lại phần đã có. */
export function additions(s: OldShow, crm: CrmShow | null): Additions {
  if (!crm) return { in: s.in, out: s.out, price: s.in };
  const want = s.out.reduce((a, o) => a + o.amount, 0);
  const left = want - crm.spent;
  return {
    in: Math.max(0, s.in - crm.paid),
    out: crm.spent <= 0 ? s.out : left > 0 ? [{ category: s.out.length === 1 ? s.out[0].category : "Chi phí khác", amount: left }] : [],
    price: crm.total === 0 && s.in > 0 ? s.in : null,
  };
}

export type Totals = { create: number; update: number; in: number; out: number };

/** Cộng những gì sẽ được ghi theo lựa chọn; `each` để cộng thêm theo tháng. */
export function planTotals(p: Pick<Preview, "file" | "crm" | "lines">, choices: Choices, each?: (s: OldShow, isNew: boolean, a: Additions) => void): Totals {
  const crm = new Map(p.crm.map((c) => [c.id, c]));
  const open = new Set(p.lines.filter((l) => l.state === "open").map((l) => l.n));
  const t: Totals = { create: 0, update: 0, in: 0, out: 0 };
  for (const s of p.file.shows) {
    const c = choices[s.n];
    if (!open.has(s.n) || !c || c === "skip") continue;
    const isNew = c === "new";
    if (!isNew && !crm.has(c)) continue;
    const a = additions(s, isNew ? null : crm.get(c)!);
    const out = a.out.reduce((x, o) => x + o.amount, 0);
    if (isNew) t.create++;
    else if (a.in || out || a.price !== null) t.update++;
    t.in += a.in;
    t.out += out;
    each?.(s, isNew, a);
  }
  return t;
}
