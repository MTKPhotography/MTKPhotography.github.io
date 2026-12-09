"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { createFromDraft } from "@/app/actions";
import type { DraftOut } from "@/app/api/intake/route";
import type { Person, TaskGroup } from "@/db/schema";
import { IconImage, IconSparkle, IconX } from "./icons";

type Picked = { id: string; file: Blob; name: string; url: string };
type DraftState = DraftOut & { key: string; savedId?: string; error?: string; warning?: string; skipped?: boolean };

const MAX_SIDE = 1800;

/** Thu nhỏ ảnh trước khi gửi: nhanh hơn, rẻ hơn, AI vẫn đọc rõ chữ. */
async function shrink(file: File): Promise<Blob> {
  if (file.type === "image/gif") return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size < 1_500_000) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((res, rej) =>
      canvas.toBlob((b) => (b ? res(b) : rej(new Error("toBlob"))), "image/jpeg", 0.85),
    );
  } catch {
    return file;
  }
}

export function IntakeClient({ groups, people, aiReady }: { groups: TaskGroup[]; people: Person[]; aiReady: boolean }) {
  const [text, setText] = useState("");
  const [images, setImages] = useState<Picked[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<DraftState[] | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function addFiles(files: File[]) {
    const imgs = files.filter((f) => f.type.startsWith("image/"));
    const picked = await Promise.all(
      imgs.map(async (f) => {
        const blob = await shrink(f);
        return { id: crypto.randomUUID(), file: blob, name: f.name || "anh-dan.png", url: URL.createObjectURL(blob) };
      }),
    );
    setImages((prev) => [...prev, ...picked].slice(0, 8));
  }

  // Dán ảnh trực tiếp (Ctrl/Cmd + V) ở bất kỳ đâu trên trang.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith("image/"));
      if (files.length) {
        e.preventDefault();
        void addFiles(files);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  async function analyze() {
    setLoading(true);
    setError(null);
    setDrafts(null);
    setSummary(null);
    try {
      const fd = new FormData();
      fd.set("text", text);
      for (const img of images) fd.append("images", img.file, img.name.replace(/\.\w+$/, "") + ".jpg");
      const res = await fetch("/api/intake", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({ error: "Máy chủ trả về lỗi" }));
      if (!res.ok) throw new Error(data.error ?? "Có lỗi xảy ra");
      setSummary(data.summary);
      setDrafts((data.drafts as DraftOut[]).map((d) => ({ ...d, key: crypto.randomUUID() })));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Có lỗi xảy ra");
    } finally {
      setLoading(false);
    }
  }

  function reset() {
    images.forEach((i) => URL.revokeObjectURL(i.url));
    setText("");
    setImages([]);
    setDrafts(null);
    setSummary(null);
    setError(null);
  }

  const pending = drafts?.filter((d) => !d.savedId && !d.skipped) ?? [];

  return (
    <div className="flex flex-col gap-6">
      {!aiReady && (
        <p className="rounded-md bg-[#f3e3c4] px-4 py-3 text-sm text-[#6d4a12]">
          Chưa cấu hình Claude API key (ANTHROPIC_API_KEY), nên AI chưa chạy được. Xem hướng dẫn trong README.
        </p>
      )}

      <div
        className="card flex flex-col gap-3 p-4"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void addFiles([...e.dataTransfer.files]);
        }}
      >
        <label htmlFor="chat" className="label">Hội thoại với khách</label>
        <textarea
          id="chat"
          rows={9}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={"VD:\nKhách: Em ơi chị muốn đặt chụp pre-wedding ở Hồ Trị An sáng thứ 7 tuần sau nha\nMình: Dạ chị, gói 6tr, em đón chị lúc 5h30 ở 12 Nguyễn Ái Quốc, Biên Hoà được không ạ?\nKhách: Ok em, sđt chị 0901 234 567"}
          className="field font-[inherit] text-[0.92rem]"
        />

        <div className="flex flex-wrap items-center gap-2">
          {images.map((img) => (
            <div key={img.id} className="relative h-20 w-20 overflow-hidden rounded-md border border-line">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img.url} alt="" className="h-full w-full object-cover" />
              <button
                type="button"
                aria-label="Bỏ ảnh"
                onClick={() => {
                  URL.revokeObjectURL(img.url);
                  setImages((p) => p.filter((x) => x.id !== img.id));
                }}
                className="absolute top-1 right-1 rounded-full bg-dark/80 p-0.5 text-white"
              >
                <IconX size={14} />
              </button>
            </div>
          ))}
          {images.length < 8 && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => fileRef.current?.click()}>
              <IconImage size={16} /> Thêm ảnh chụp màn hình
            </button>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              void addFiles([...(e.target.files ?? [])]);
              e.target.value = "";
            }}
          />
          <span className="text-xs text-muted">Có thể kéo thả hoặc dán ảnh (Ctrl/⌘+V)</span>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            className="btn btn-primary"
            disabled={loading || !aiReady || (!text.trim() && images.length === 0)}
            onClick={analyze}
          >
            <IconSparkle size={18} /> {loading ? "AI đang đọc..." : "Phân tích bằng AI"}
          </button>
          {(text || images.length > 0 || drafts) && (
            <button type="button" className="btn btn-ghost" onClick={reset} disabled={loading}>
              Làm lại
            </button>
          )}
        </div>
        {loading && <p className="text-sm text-muted">Thường mất 10–30 giây, tuỳ độ dài hội thoại và số ảnh.</p>}
        {error && <p className="rounded-md bg-[#ecd9d5] px-3 py-2 text-sm text-danger">{error}</p>}
      </div>

      {drafts && (
        <section className="flex flex-col gap-4">
          {summary && (
            <p className="eyebrow border-l-2 border-accent pl-3 text-base">{summary}</p>
          )}
          {drafts.length === 0 ? (
            <p className="card p-4 text-sm text-muted">AI không tìm thấy công việc nào trong nội dung này.</p>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold tracking-[0.12em] text-muted uppercase">
                  {drafts.length} công việc tìm thấy
                </h2>
                {pending.length > 1 && <SaveAll drafts={pending} onSaved={(k, r) => setDrafts((p) => p!.map((d) => (d.key === k ? { ...d, ...r } : d)))} />}
              </div>
              {drafts.map((d) => (
                <DraftCard
                  key={d.key}
                  draft={d}
                  groups={groups}
                  people={people}
                  onChange={(patch) => setDrafts((p) => p!.map((x) => (x.key === d.key ? { ...x, ...patch } : x)))}
                />
              ))}
            </>
          )}
        </section>
      )}
    </div>
  );
}

function toPayload(d: DraftState): Record<string, string> {
  return {
    title: d.title,
    customerName: d.customerName,
    phone: d.phone,
    address: d.address,
    dueDate: d.dueDate,
    dueTime: d.dueTime,
    durationMinutes: d.durationMinutes,
    groupId: d.groupId,
    assigneeId: d.assigneeId,
    description: d.description,
    status: "todo",
    priority: "normal",
  };
}

function SaveAll({ drafts, onSaved }: { drafts: DraftState[]; onSaved: (key: string, r: Partial<DraftState>) => void }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className="btn btn-primary btn-sm"
      disabled={pending}
      onClick={() =>
        start(async () => {
          for (const d of drafts) {
            const r = await createFromDraft(toPayload(d));
            onSaved(d.key, r.id ? { savedId: r.id, warning: r.warning, error: undefined } : { error: r.error });
          }
        })
      }
    >
      {pending ? "Đang lưu..." : `Lưu tất cả (${drafts.length})`}
    </button>
  );
}

function DraftCard({
  draft: d,
  groups,
  people,
  onChange,
}: {
  draft: DraftState;
  groups: TaskGroup[];
  people: Person[];
  onChange: (patch: Partial<DraftState>) => void;
}) {
  const [saving, start] = useTransition();
  const group = groups.find((g) => String(g.id) === d.groupId);

  if (d.savedId) {
    return (
      <div className="card flex items-center justify-between gap-3 border-ok/40 bg-[#e6efe9] p-4">
        <div>
          <p className="font-semibold">✓ Đã lưu: {d.title}</p>
          {d.warning && <p className="mt-1 text-sm text-[#6d4a12]">{d.warning}</p>}
        </div>
        <Link href={`/viec/${d.savedId}`} className="btn btn-ghost btn-sm">Xem</Link>
      </div>
    );
  }
  if (d.skipped) {
    return (
      <div className="card flex items-center justify-between p-3 text-sm text-muted">
        <span>Đã bỏ qua: {d.title}</span>
        <button type="button" className="underline" onClick={() => onChange({ skipped: false })}>Hoàn tác</button>
      </div>
    );
  }

  const bind = (k: keyof DraftOut) => ({
    value: (d[k] as string) ?? "",
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => onChange({ [k]: e.target.value }),
  });

  return (
    <div className="card flex flex-col gap-3 p-4" style={group ? { borderLeft: `4px solid ${group.color}` } : undefined}>
      <input {...bind("title")} className="field text-base font-semibold" aria-label="Tên công việc" />
      {d.uncertain && (
        <p className="rounded-md bg-[#f3e3c4] px-3 py-2 text-sm text-[#6d4a12]">Cần hỏi lại: {d.uncertain}</p>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <label><span className="label">Ngày</span><input type="date" {...bind("dueDate")} className="field" /></label>
        <label><span className="label">Giờ</span><input type="time" {...bind("dueTime")} className="field" /></label>
        <label>
          <span className="label">Nhóm việc</span>
          <select {...bind("groupId")} className="field">
            <option value="">— Chưa chọn —</option>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </label>
        <label><span className="label">Khách hàng</span><input {...bind("customerName")} className="field" /></label>
        <label><span className="label">Số điện thoại</span><input type="tel" {...bind("phone")} className="field" /></label>
        <label>
          <span className="label">Người phụ trách</span>
          <select {...bind("assigneeId")} className="field">
            <option value="">— Chưa giao —</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
      </div>
      <label><span className="label">Địa chỉ</span><input {...bind("address")} className="field" /></label>
      <label><span className="label">Ghi chú</span><textarea rows={3} {...bind("description")} className="field" /></label>
      {d.error && <p className="text-sm text-danger">{d.error}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={saving}
          onClick={() =>
            start(async () => {
              const r = await createFromDraft(toPayload(d));
              onChange(r.id ? { savedId: r.id, warning: r.warning, error: undefined } : { error: r.error });
            })
          }
        >
          {saving ? "Đang lưu..." : "Lưu công việc"}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange({ skipped: true })}>
          Bỏ qua
        </button>
      </div>
    </div>
  );
}
