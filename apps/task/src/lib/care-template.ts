/** Mẫu tin nhắn / email chăm sóc lại khách cũ. Sửa được ở Khách hàng › Chăm sóc lại. */
export type CareWaveKind = "m6" | "m12" | "tet";
export type CareTemplate = Record<CareWaveKind, string> & Record<`${CareWaveKind}Subject`, string>;

export const CARE_DEFAULTS: CareTemplate = {
  m6: `Chào {ten}! {studio} đây ạ 💛
Mới đó mà đã nửa năm từ buổi chụp của hai bạn rồi. Cảm ơn hai bạn đã tin tưởng {studio} trong ngày quan trọng ấy.
Nếu nhà mình sắp đón tin vui, studio có gói chụp bầu và chụp gia đình nhẹ nhàng, ấm áp, khách cũ của studio luôn có ưu đãi riêng.
Hai bạn cần tư vấn cứ nhắn mình bất cứ lúc nào nhé!`,
  m12: `Chào {ten}! {studio} đây ạ 💛
Chúc mừng kỷ niệm một năm của hai bạn! Thời gian trôi nhanh quá phải không ạ.
Để lưu lại những khoảnh khắc mới của gia đình nhỏ, studio có gói chụp bé, chụp gia đình và chụp kỷ niệm ngày cưới, khách cũ của studio luôn có ưu đãi riêng.
Hai bạn cần tư vấn cứ nhắn mình nhé!`,
  tet: `Chào {ten}! {studio} đây ạ 🌸
Tết {nam} sắp về rồi, studio chúc gia đình mình một năm mới thật nhiều niềm vui.
Dịp này studio mở lịch chụp ảnh gia đình đón Tết (áo dài, gia đình nhỏ, cùng ông bà), khách cũ của studio được ưu tiên giữ lịch đẹp và có ưu đãi riêng.
Hai bạn muốn xem lịch trống cứ nhắn mình nhé!`,
  m6Subject: "{studio} gửi lời hỏi thăm sau nửa năm",
  m12Subject: "Chúc mừng kỷ niệm một năm của hai bạn 💛",
  tetSubject: "Chụp ảnh gia đình đón Tết {nam} cùng {studio}",
};

export function careTemplate(s: Partial<CareTemplate> | null | undefined): CareTemplate {
  const out = { ...CARE_DEFAULTS };
  for (const k of Object.keys(CARE_DEFAULTS) as (keyof CareTemplate)[]) {
    const v = s?.[k]?.trim();
    if (v) out[k] = v;
  }
  return out;
}

export function fillCare(text: string, v: { ten: string; studio: string; nam: string }) {
  return text.replaceAll("{ten}", v.ten).replaceAll("{studio}", v.studio).replaceAll("{nam}", v.nam);
}
