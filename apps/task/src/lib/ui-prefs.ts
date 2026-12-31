/** Tuỳ chỉnh giao diện & menu, lưu chung trong MTK Manager (mọi máy giống nhau). Dùng được cả ở trình duyệt. */
export type ThemeMode = "dark" | "light" | "system";
export type FontSize = "sm" | "md" | "lg";
export type RadiusMode = "round" | "square";

export type UiPrefs = {
  theme: ThemeMode;
  fontSize: FontSize;
  radius: RadiusMode;
  /** Thứ tự các mục menu (theo đường dẫn) */
  navOrder: string[];
  /** Mục đang ẩn khỏi menu */
  navHidden: string[];
  /** 4 ô ở thanh dưới trên điện thoại */
  bottom: string[];
  /** Phiên bản menu: 2 = menu của bản cập nhật mới */
  v?: number;
};

/** Mọi mục menu có thể có, theo thứ tự mặc định. */
export const NAV_HREFS = ["/", "/tai-chinh", "/khach-hang", "/lich-chup", "/kho-do", "/kanban", "/album", "/bao-gia", "/nhap-nhanh", "/cai-dat"] as const;
/** Không được ẩn (để luôn quay lại được Tổng quan và Cài đặt). */
export const NAV_LOCKED = ["/", "/cai-dat"];

export const DEFAULT_UI: UiPrefs = {
  theme: "dark",
  fontSize: "md",
  radius: "round",
  navOrder: [...NAV_HREFS],
  navHidden: [],
  bottom: ["/", "/lich-chup", "/kanban", "/khach-hang"],
};

const pick = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  typeof v === "string" && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;

/** Làm sạch dữ liệu đã lưu: bỏ mục lạ, thêm mục mới (nếu sau này MTK Manager có thêm trang) vào cuối. */
export function normalizeUi(raw: unknown): UiPrefs {
  let r = (raw && typeof raw === "object" ? raw : {}) as Partial<UiPrefs>;
  // Menu lưu từ bản cũ (trang đã đổi hết): giữ giao diện, đặt lại menu về mặc định.
  if (r.v !== 2) r = { theme: r.theme, fontSize: r.fontSize, radius: r.radius };
  const known = new Set<string>(NAV_HREFS);
  const order = Array.isArray(r.navOrder) ? r.navOrder.filter((h): h is string => typeof h === "string" && known.has(h)) : [];
  // Mục mới thêm sau này (vd. Báo giá) chèn vào đúng chỗ mặc định, sau mục đứng trước nó.
  const navOrder = [...new Set(order)];
  NAV_HREFS.forEach((h, i) => {
    if (navOrder.includes(h)) return;
    const prev = i > 0 ? navOrder.indexOf(NAV_HREFS[i - 1]) : -1;
    navOrder.splice(prev + 1, 0, h);
  });
  const navHidden = Array.isArray(r.navHidden) ? r.navHidden.filter((h) => known.has(h) && !NAV_LOCKED.includes(h)) : [];
  let bottom = Array.isArray(r.bottom) ? [...new Set(r.bottom.filter((h) => known.has(h) && !navHidden.includes(h)))].slice(0, 4) : [];
  if (bottom.length < 4) {
    for (const h of [...DEFAULT_UI.bottom, ...navOrder]) {
      if (bottom.length >= 4) break;
      if (!bottom.includes(h) && !navHidden.includes(h)) bottom.push(h);
    }
  }
  // Thanh dưới hiện theo thứ tự của menu.
  bottom = navOrder.filter((h) => bottom.includes(h));
  return {
    theme: pick(r.theme, ["dark", "light", "system"] as const, DEFAULT_UI.theme),
    fontSize: pick(r.fontSize, ["sm", "md", "lg"] as const, DEFAULT_UI.fontSize),
    radius: pick(r.radius, ["round", "square"] as const, DEFAULT_UI.radius),
    navOrder,
    navHidden,
    bottom,
    v: 2,
  };
}

/**
 * Đoạn script chạy trước khi trang hiện ra: đặt data-theme / data-font / data-radius trên <html>
 * và nhớ lại trên máy (localStorage) để lần mở sau không bị nháy.
 */
export function uiBootScript(ui?: Pick<UiPrefs, "theme" | "fontSize" | "radius">) {
  const body = `var d=document.documentElement;
function ap(u){var t=u.theme==="system"?(matchMedia("(prefers-color-scheme: light)").matches?"light":"dark"):(u.theme==="light"?"light":"dark");d.dataset.theme=t;d.dataset.font=u.fontSize||"md";d.dataset.radius=u.radius||"round";d.dataset.themeMode=u.theme||"dark";}`;
  if (ui) {
    const json = JSON.stringify({ theme: ui.theme, fontSize: ui.fontSize, radius: ui.radius });
    return `try{${body}var u=${json};ap(u);localStorage.setItem("mtk-ui",JSON.stringify(u));}catch(e){}`;
  }
  return `try{${body}var s=localStorage.getItem("mtk-ui");ap(s?JSON.parse(s):{theme:localStorage.getItem("mtk-theme")==="light"?"light":"dark"});}catch(e){}`;
}
