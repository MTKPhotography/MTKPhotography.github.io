import { formatNumber } from "@/lib/money";

/** Số tiền không bị xuống dòng giữa chừng; ký hiệu ₫ nhỏ hơn để vừa ô hẹp trên điện thoại. */
export function MoneyText({ value }: { value: number }) {
  return (
    <span className="whitespace-nowrap">
      {formatNumber(value) || "0"}
      <span className="ml-0.5 text-[0.75em]">₫</span>
    </span>
  );
}
