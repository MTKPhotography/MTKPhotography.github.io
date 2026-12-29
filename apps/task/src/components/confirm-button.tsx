"use client";

/** Nút gửi form, hỏi xác nhận trước khi gửi. */
export function ConfirmButton({
  children,
  message,
  className,
  label,
}: {
  children: React.ReactNode;
  message: string;
  className?: string;
  /** Tên nút cho trình đọc màn hình, khi chữ trên nút chỉ là biểu tượng */
  label?: string;
}) {
  return (
    <button
      type="submit"
      aria-label={label}
      className={className}
      onClick={(e) => {
        if (!confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
