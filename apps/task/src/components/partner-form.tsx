"use client";

import { useActionState, useState } from "react";
import { savePartnerAction } from "@/app/partner-actions";
import { MoneyInput } from "./money-input";

export type PartnerFormValues = {
  id?: string;
  shopName: string;
  contactName: string;
  phone: string;
  collabType: string;
  rateTraditional: number;
  rateReportage: number;
  terms: string;
  notes: string;
};

const EMPTY: PartnerFormValues = { shopName: "", contactName: "", phone: "", collabType: "", rateTraditional: 0, rateReportage: 0, terms: "", notes: "" };

/** Form thêm / sửa đối tác (tiệm gửi việc cho MTK). */
export function PartnerForm({ initial = EMPTY, submitLabel = "Lưu" }: { initial?: PartnerFormValues; submitLabel?: string }) {
  const [state, action, pending] = useActionState(savePartnerAction, null);
  const [rateT, setRateT] = useState(initial.rateTraditional);
  const [rateR, setRateR] = useState(initial.rateReportage);
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <label className="block sm:col-span-2">
        <span className="label">Tên tiệm / đối tác *</span>
        <input name="shopName" required defaultValue={initial.shopName} className="field" placeholder="VD: Áo cưới Hoa Mai" />
      </label>
      <label className="block">
        <span className="label">Người liên hệ</span>
        <input name="contactName" defaultValue={initial.contactName} className="field" placeholder="VD: Chị Mai" />
      </label>
      <label className="block">
        <span className="label">Số điện thoại / Zalo</span>
        <input name="phone" defaultValue={initial.phone} inputMode="tel" className="field" placeholder="0901 234 567" />
      </label>
      <label className="block">
        <span className="label">Hình thức hợp tác</span>
        <input name="collabType" defaultValue={initial.collabType} className="field" placeholder="VD: Chụp cho khách của tiệm" />
      </label>
      <div className="hidden sm:block" />
      <label className="block">
        <span className="label">Đơn giá gói Truyền thống</span>
        <MoneyInput name="rateTraditional" value={rateT} onChange={setRateT} placeholder="VD: 1.500.000" />
      </label>
      <label className="block">
        <span className="label">Đơn giá gói Phóng sự</span>
        <MoneyInput name="rateReportage" value={rateR} onChange={setRateR} placeholder="VD: 3.000.000" />
      </label>
      <label className="block sm:col-span-2">
        <span className="label">Điều khoản công nợ</span>
        <input name="terms" defaultValue={initial.terms} className="field" placeholder="VD: Tiệm thanh toán cuối mỗi tháng" />
      </label>
      <label className="block sm:col-span-2">
        <span className="label">Ghi chú</span>
        <textarea name="notes" defaultValue={initial.notes} className="field min-h-20" />
      </label>
      {state?.error && <p className="rounded-xl bg-danger-bg px-3 py-2 text-sm text-danger sm:col-span-2">{state.error}</p>}
      <div className="sm:col-span-2">
        <button className="btn btn-primary" disabled={pending}>
          {pending ? "Đang lưu…" : submitLabel}
        </button>
      </div>
    </form>
  );
}
