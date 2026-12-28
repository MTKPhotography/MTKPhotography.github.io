/** Phép tính cho biểu đồ cả năm. Không đụng cơ sở dữ liệu nên dùng được cả ở máy chủ và trình duyệt. */

export type MonthPoint = { ym: string; shoots: number; in: number; out: number };
export type YearData = { months: MonthPoint[]; undated: number };
export type PeriodMode = "thang" | "nam" | "12";

export function shiftMonth(ym: string, n: number) {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}

export const yearMonths = (year: number) => Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`);
export const last12 = (now: string) => Array.from({ length: 12 }, (_, i) => shiftMonth(now, i - 11));

/** Lấy số của từng tháng trong danh sách, tháng không có thì là 0. */
export function pickMonths(data: YearData, list: string[]): MonthPoint[] {
  const map = new Map(data.months.map((m) => [m.ym, m]));
  return list.map((ym) => map.get(ym) ?? { ym, shoots: 0, in: 0, out: 0 });
}

export const sumMonths = (list: MonthPoint[]) =>
  list.reduce((a, x) => ({ shoots: a.shoots + x.shoots, in: a.in + x.in, out: a.out + x.out }), { shoots: 0, in: 0, out: 0 });

/** Năm đầu và năm cuối bấm tới được: các năm có số liệu, luôn gồm năm nay. */
export function yearRange(data: YearData, now: string) {
  const years = [Number(now.slice(0, 4)), ...data.months.map((m) => Number(m.ym.slice(0, 4)))];
  return { min: Math.min(...years), max: Math.max(...years) };
}

/**
 * So với năm trước. Năm nay chưa hết thì chỉ so các tháng đã qua (tính cả tháng này) với cùng kỳ,
 * để giữa năm không bị báo giảm oan. Năm trước không có số liệu thì không so.
 */
export function compareYear(data: YearData, year: number, now: string) {
  const cur = Number(now.slice(0, 4));
  if (year > cur) return null;
  const months = yearMonths(year).filter((ym) => ym <= now);
  const prev = sumMonths(pickMonths(data, months.map((ym) => shiftMonth(ym, -12))));
  if (!prev.shoots && !prev.in && !prev.out) return null;
  return { prev, now: sumMonths(pickMonths(data, months)), label: months.length < 12 ? `cùng kỳ ${year - 1}` : `năm ${year - 1}` };
}

/** Mốc trên cùng của trục: số tròn nhỏ nhất không thấp hơn giá trị lớn nhất. */
export function niceTop(max: number) {
  const p = 10 ** Math.floor(Math.log10(Math.max(max, 1)));
  return ([1, 2, 4, 5, 10].find((f) => max <= f * p) ?? 10) * p;
}
