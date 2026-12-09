import Link from "next/link";

export default function NotFound() {
  return (
    <div className="py-20 text-center">
      <h1 className="h-display text-2xl">Không tìm thấy</h1>
      <p className="mt-2 text-muted">Công việc này không còn hoặc đường dẫn không đúng.</p>
      <Link href="/viec" className="btn btn-ghost mt-6">Về danh sách công việc</Link>
    </div>
  );
}
