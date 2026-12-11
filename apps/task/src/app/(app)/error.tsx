"use client";

import Link from "next/link";

/** Hiện khi máy chủ lỗi hoặc không đọc được dữ liệu, thay vì khung xám quay mãi. */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="card mx-auto mt-10 max-w-lg p-6 text-center">
      <p className="mb-2 text-lg font-bold text-danger">Không tải được dữ liệu</p>
      <p className="mb-5 text-sm text-muted">
        Máy chủ dữ liệu đang chậm hoặc tạm thời không kết nối được. Bạn bấm “Thử lại” sau vài giây. Nếu vẫn lỗi, chụp màn hình này gửi cho người hỗ trợ.
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" className="btn btn-primary" onClick={() => reset()}>
          Thử lại
        </button>
        <Link href="/" className="btn btn-ghost">
          Về Tổng quan
        </Link>
      </div>
      {error.digest && <p className="mt-5 text-xs text-muted">Mã lỗi: {error.digest}</p>}
    </div>
  );
}
