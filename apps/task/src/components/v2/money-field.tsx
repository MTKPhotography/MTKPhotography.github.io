"use client";

import { useState } from "react";
import { MoneyInput } from "@/components/money-input";

/** Ô tiền dùng trong form gửi bằng server action (giữ giá trị trong state). */
export function MoneyField({ name, defaultValue = 0 }: { name: string; defaultValue?: number }) {
  const [v, setV] = useState(defaultValue);
  return <MoneyInput name={name} value={v} onChange={setV} />;
}
