import { redirect } from "next/navigation";
import { requireAccess } from "@/lib/v2/access";
import { legacyTarget } from "@/lib/v2/legacy-redirect";

/** Trang cũ đã gộp vào bản mới: chuyển sang trang tương ứng. */
export default async function LegacyRedirect({ params }: { params: Promise<{ slug?: string[] }> }) {
  await requireAccess();
  redirect(await legacyTarget("contract", (await params).slug));
}
