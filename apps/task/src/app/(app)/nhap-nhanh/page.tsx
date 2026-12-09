import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { IntakeClient } from "@/components/intake-client";
import { getLookups } from "@/lib/data";

export const metadata: Metadata = { title: "Nhập nhanh" };

export default async function IntakePage() {
  const { groups, people } = await getLookups();
  return (
    <div className="max-w-3xl">
      <PageHeader eyebrow="Từ hội thoại thành công việc" title="Nhập nhanh" />
      <p className="mb-5 text-muted">
        Dán đoạn chat với khách (Zalo, Messenger...) hoặc thêm ảnh chụp màn hình. AI sẽ đọc và điền sẵn công việc:
        ngày giờ, địa chỉ, số điện thoại, nhóm việc. Bạn kiểm tra lại rồi bấm lưu.
      </p>
      <IntakeClient groups={groups} people={people.filter((p) => p.active)} aiReady={Boolean(process.env.ANTHROPIC_API_KEY)} />
    </div>
  );
}
