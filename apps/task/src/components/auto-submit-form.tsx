"use client";

import Form from "next/form";
import { useRef } from "react";

/** Form lọc dạng GET: tự gửi khi đổi lựa chọn, ô tìm kiếm gửi sau khi ngừng gõ. */
export function AutoSubmitForm({
  children,
  className,
  action,
}: {
  children: React.ReactNode;
  className?: string;
  action: string;
}) {
  const ref = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  return (
    <Form
      ref={ref}
      action={action}
      className={className}
      onChange={(e) => {
        const target = e.target as HTMLElement;
        if (timer.current) clearTimeout(timer.current);
        const delay = target.tagName === "INPUT" ? 450 : 0;
        timer.current = setTimeout(() => ref.current?.requestSubmit(), delay);
      }}
    >
      {children}
    </Form>
  );
}
