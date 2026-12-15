"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { getSetting, setSetting } from "@/lib/settings";
import { requireAccess } from "@/lib/v2/access";
import { normalizeUi, type UiPrefs } from "@/lib/ui-prefs";

/** Lưu toàn bộ tuỳ chỉnh giao diện & menu (chung cho mọi máy). */
export async function saveUiPrefs(prefs: UiPrefs): Promise<{ ok: true }> {
  await requireAccess({ staff: true });
  await setSetting("ui", normalizeUi(prefs));
  const store = await cookies();
  store.set("mtk_flash", encodeURIComponent("Đã lưu giao diện & menu"), { path: "/", maxAge: 30 });
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Nút mặt trời/mặt trăng trên đầu trang: chỉ đổi chế độ nền, giữ nguyên phần còn lại. */
export async function setThemePref(theme: "dark" | "light" | "system"): Promise<void> {
  await requireUser();
  const cur = normalizeUi(await getSetting("ui"));
  await setSetting("ui", { ...cur, theme: theme === "light" || theme === "system" ? theme : "dark" });
}
