"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { confirmCrew, crewLinkPath, roleFromVai } from "@/lib/contracts";

/** Thợ bấm "Xác nhận đã nhận lịch" trên link gửi thợ (không cần đăng nhập, kiểm tra bằng mã bí mật). */
export async function confirmCrewAction(fd: FormData) {
  const id = String(fd.get("id") ?? "");
  const role = roleFromVai(String(fd.get("vai") ?? ""));
  const token = String(fd.get("t") ?? "");
  if (!role) return;
  const ok = await confirmCrew(id, role, token);
  if (!ok) return;
  revalidatePath("/", "layout");
  redirect(crewLinkPath(id, role, token));
}
