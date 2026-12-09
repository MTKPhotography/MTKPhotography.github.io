/** Hiện ngay khi bấm chuyển trang, trong lúc máy chủ lấy dữ liệu (thay vì màn hình đứng im). */
export default function Loading() {
  return (
    <div className="animate-pulse" aria-busy="true" aria-label="Đang tải">
      <div className="mb-8 h-8 w-48 rounded bg-line/60" />
      <div className="flex flex-col gap-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="card flex items-center gap-3 p-4">
            <div className="h-4 w-4 rounded-full bg-line/70" />
            <div className="h-4 flex-1 rounded bg-line/60" style={{ maxWidth: `${70 - i * 6}%` }} />
          </div>
        ))}
      </div>
    </div>
  );
}
