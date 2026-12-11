"use client";

import { formatNumber, parseMoney } from "@/lib/money";

/** Ô nhập tiền: tự thêm dấu chấm ngăn cách khi gõ (15.000.000). */
export function MoneyInput({
  value,
  onChange,
  name,
  id,
  placeholder = "0",
  className = "field",
  ariaLabel,
}: {
  value: number;
  onChange?: (n: number) => void;
  name?: string;
  id?: string;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <div className="relative">
      <input
        id={id}
        name={name}
        inputMode="numeric"
        autoComplete="off"
        value={formatNumber(value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        onChange={(e) => onChange?.(parseMoney(e.target.value))}
        className={`${className} pr-8 tabular-nums`}
      />
      <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted">₫</span>
    </div>
  );
}
