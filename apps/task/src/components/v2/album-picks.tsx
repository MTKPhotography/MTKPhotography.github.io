"use client";

import { useEffect, useRef, useState } from "react";
import { CopyButton } from "@/components/copy-button";
import type { PickThumb } from "@/lib/drive-photos";
import { canPickFolder, copyFiles, destName, pickFolder, scanFolder, type ScanResult } from "@/lib/pick-files";

type Thumbs = Record<string, PickThumb> | null;
type Flow =
  | { step: "idle" }
  | { step: "unsupported" }
  | { step: "scan"; seen: number }
  | { step: "ready"; dir: FileSystemDirectoryHandle; scan: ScanResult }
  | { step: "copy"; done: number; total: number }
  | { step: "done"; where: string; name: string; ok: number; total: number; failed: string[] }
  | { step: "error"; text: string };

const FIRST = 60;
const plain = (f: string) => f.replace(/\.[^.]+$/, "");

/** Danh sách ảnh khách gửi (lần mới nhất): xem bằng hình, copy tên, chép ảnh gốc ra thư mục riêng. */
export function AlbumPicks({ album, files, note, sentAt, thumbs: loading }: { album: string; files: string[]; note: string | null; sentAt: string; thumbs: Promise<Thumbs> }) {
  const [thumbs, setThumbs] = useState<Thumbs | "loading">("loading");
  const [local, setLocal] = useState<Record<string, string>>({});
  const [flow, setFlow] = useState<Flow>({ step: "idle" });
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const urls = useRef<string[]>([]);

  useEffect(() => {
    let live = true;
    loading.then((t) => live && setThumbs(t), () => live && setThumbs(null));
    return () => {
      live = false;
    };
  }, [loading]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const remote = thumbs === "loading" ? null : thumbs;
  const small = (f: string) => remote?.[f]?.small ?? local[f];
  const large = (f: string) => remote?.[f]?.large ?? local[f];
  const dups = files.filter((f) => remote?.[f]?.dup);
  const shown = all ? files : files.slice(0, FIRST);

  async function start() {
    if (!canPickFolder()) return setFlow({ step: "unsupported" });
    try {
      const dir = await pickFolder();
      if (!dir) return;
      setFlow({ step: "scan", seen: 0 });
      const scan = await scanFolder(dir, files, (seen) => setFlow({ step: "scan", seen }));
      setFlow({ step: "ready", dir, scan });
      // Drive không có hình thì hiện tạm hình từ ảnh vừa tìm thấy trên máy
      const add: Record<string, string> = {};
      for (const f of files.slice(0, FIRST)) {
        if (small(f) || !scan.first[f]) continue;
        add[f] = URL.createObjectURL(await scan.first[f].getFile());
        urls.current.push(add[f]);
      }
      if (Object.keys(add).length) setLocal((l) => ({ ...l, ...add }));
    } catch {
      setFlow({ step: "error", text: "Không đọc được thư mục này. Bạn thử lại hoặc chọn thư mục khác, và bấm cho phép khi trình duyệt hỏi quyền nhé." });
    }
  }

  async function copy(dir: FileSystemDirectoryHandle, scan: ScanResult) {
    const total = scan.jobs.length;
    setFlow({ step: "copy", done: 0, total });
    try {
      const { name, failed } = await copyFiles(dir, destName(album, total), scan.jobs, (done) => setFlow({ step: "copy", done, total }));
      setFlow({ step: "done", where: dir.name, name, ok: total - failed.length, total, failed });
    } catch {
      setFlow({ step: "error", text: "Chưa chép được vào thư mục này. Bạn thử lại và bấm cho phép khi trình duyệt hỏi quyền nhé." });
    }
  }

  const busy = flow.step === "scan" || flow.step === "copy";
  // Đang chép mà đóng trang thì trình duyệt hỏi lại
  useEffect(() => {
    if (flow.step !== "copy") return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", ask);
    return () => removeEventListener("beforeunload", ask);
  }, [flow.step]);

  return (
    <div className="card p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-baseline gap-x-2">
        <b className="text-xl">{files.length} ảnh</b>
        <span className="text-sm text-muted">gửi lúc {sentAt} (mới nhất)</span>
      </div>
      {note && <p className="mb-3 whitespace-pre-wrap rounded-xl bg-bg-alt px-3 py-2 text-sm">“{note}”</p>}

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <button type="button" className="btn btn-primary" onClick={start} disabled={busy}>
          Lấy ảnh ra thư mục riêng
        </button>
        <CopyButton text={files.join(", ")} label="Copy tên file" className="btn btn-ghost" />
        <CopyButton text={files.map(plain).join(",")} label="Copy cho Lightroom" className="btn btn-ghost" />
      </div>

      <div aria-live="polite">
        <FlowBox flow={flow} total={files.length} album={album} onStart={start} onCopy={copy} onClose={() => setFlow({ step: "idle" })} />
      </div>

      {thumbs === null && <p className="mt-3 text-sm text-muted">Chưa lấy được hình từ Google Drive. Tên file vẫn đúng, bạn tải lại trang để thử lại nhé.</p>}
      {dups.length > 0 && (
        <p className="mt-3 rounded-xl bg-warn-bg px-3 py-2 text-sm text-warn break-words">
          Album có nhiều ảnh trùng tên: {dups.join(", ")}. Hình bên dưới có thể không phải tấm khách chọn, bạn hỏi lại khách cho chắc nhé.
        </p>
      )}

      <ul className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {shown.map((f, i) => (
          <li key={f} className="overflow-hidden rounded-xl border border-line bg-field">
            <button
              type="button"
              className="block aspect-square w-full bg-bg-alt text-xs text-muted enabled:cursor-zoom-in"
              onClick={() => setOpen(i)}
              disabled={!small(f)}
              aria-label={`Xem lớn ${f}`}
            >
              {small(f) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={small(f)} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
              ) : thumbs === "loading" ? (
                "Đang tải hình…"
              ) : remote ? (
                "Không còn trong Drive"
              ) : (
                "Chưa có hình"
              )}
            </button>
            <CopyButton text={f} label={f} className="min-h-11 w-full cursor-pointer px-2.5 py-1.5 text-left text-[0.8rem] font-medium break-all hover:bg-bg-alt" />
          </li>
        ))}
      </ul>
      {files.length > shown.length && (
        <button type="button" className="btn btn-ghost mt-3 w-full" onClick={() => setAll(true)}>
          Xem tất cả {files.length} ảnh
        </button>
      )}
      <p className="mt-3 text-xs text-muted">
        Bấm vào hình để xem lớn, bấm vào tên để copy tên đó. Dùng Lightroom: <b>Library → Filter → Text → Filename → Contains</b>, rồi dán danh sách vừa copy.
      </p>

      {open !== null && <Viewer files={files} index={open} src={large} onMove={setOpen} onClose={() => setOpen(null)} />}
    </div>
  );
}

function FlowBox({
  flow,
  total,
  album,
  onStart,
  onCopy,
  onClose,
}: {
  flow: Flow;
  total: number;
  album: string;
  onStart: () => void;
  onCopy: (dir: FileSystemDirectoryHandle, scan: ScanResult) => void;
  onClose: () => void;
}) {
  const box = "mt-3 flex flex-col gap-3 rounded-xl border border-line bg-field p-4 text-sm";
  const warn = "rounded-lg bg-warn-bg px-3 py-2 text-warn break-words";
  const again = (label: string, cls = "btn-ghost") => (
    <button type="button" className={`btn ${cls}`} onClick={onStart}>
      {label}
    </button>
  );
  const close = (label: string) => (
    <button type="button" className="btn btn-ghost" onClick={onClose}>
      {label}
    </button>
  );

  if (flow.step === "idle") return null;
  if (flow.step === "unsupported")
    return (
      <div className={box}>
        <p>Chức năng này cần Chrome hoặc Edge trên máy tính. Bạn mở trang này trên máy tính có ảnh gốc nhé. Ở đây bạn vẫn xem hình và copy tên file được.</p>
        <div>{close("Đã hiểu")}</div>
      </div>
    );
  if (flow.step === "error")
    return (
      <div className={box}>
        <p className={warn}>{flow.text}</p>
        <div className="flex flex-wrap gap-2">
          {again("Thử lại", "btn-primary")}
          {close("Thôi")}
        </div>
      </div>
    );
  if (flow.step === "scan") return <p className={box}>Đang tìm ảnh trong thư mục…{flow.seen > 0 && ` đã xem ${flow.seen} file`}</p>;
  if (flow.step === "copy")
    return (
      <div className={box}>
        <p>
          Đang chép {flow.done}/{flow.total} ảnh… Bạn đừng đóng trang này nhé.
        </p>
        <div className="h-2 overflow-hidden rounded-full bg-bg-alt">
          <div className="h-full rounded-full bg-ok transition-[width] motion-reduce:transition-none" style={{ width: `${(flow.done / flow.total) * 100}%` }} />
        </div>
      </div>
    );
  if (flow.step === "done")
    return (
      <div className={flow.failed.length ? box : "mt-3 flex flex-col gap-3 rounded-xl bg-ok-bg p-4 text-sm"}>
        <p className={`text-base font-semibold ${flow.failed.length ? "" : "text-ok"}`}>
          Đã chép {flow.ok}/{flow.total} ảnh{flow.failed.length ? "" : " ✓"}
        </p>
        {flow.failed.length > 0 && <p className={warn}>Chưa chép được: {flow.failed.join(", ")}. Bạn kiểm tra dung lượng ổ đĩa rồi lấy lại nhé.</p>}
        <p className="break-words">
          Mở thư mục <b>{flow.where}</b>, vào <b>{flow.name}</b> để chỉnh sửa.
        </p>
        <div className="flex flex-wrap gap-2">
          <CopyButton text={flow.name} label="Copy tên thư mục" className="btn btn-ghost" />
          {close("Xong")}
        </div>
      </div>
    );

  const { dir, scan } = flow;
  return (
    <div className={box}>
      <p className="text-base font-semibold break-words">
        Tìm thấy {scan.found}/{total} ảnh trong “{dir.name}”
      </p>
      {scan.missing.length > 0 && <p className={`${warn} max-h-40 overflow-auto`}>Không tìm thấy: {scan.missing.join(", ")}</p>}
      {scan.hasDup && <p className={warn}>Có ảnh trùng tên ở nhiều thư mục con. Các bản trùng sẽ được chép hết và đánh số (2), (3) để bạn tự xem lại.</p>}
      {scan.found > 0 ? (
        <>
          <p className="break-words">
            Ảnh sẽ được chép vào thư mục mới <b>{destName(album, scan.jobs.length)}</b>, nằm trong “{dir.name}”. Ảnh gốc giữ nguyên.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary" onClick={() => onCopy(dir, scan)}>
              Chép {scan.jobs.length} ảnh
            </button>
            {again("Chọn thư mục khác")}
            {close("Thôi")}
          </div>
        </>
      ) : (
        <>
          <p>Bạn chọn lại đúng thư mục chứa ảnh gốc của album này nhé.</p>
          <div className="flex flex-wrap gap-2">
            {again("Chọn thư mục khác", "btn-primary")}
            {close("Thôi")}
          </div>
        </>
      )}
    </div>
  );
}

function Viewer({ files, index, src, onMove, onClose }: { files: string[]; index: number; src: (f: string) => string | undefined; onMove: (i: number) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  const go = (step: number) => onMove((index + step + files.length) % files.length);
  const f = files[index];
  const url = src(f);
  return (
    <dialog
      ref={ref}
      aria-label={`Ảnh ${f}`}
      className="m-auto max-w-[min(94vw,900px)] overflow-hidden rounded-2xl bg-surface p-0 text-ink backdrop:bg-black/80"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") go(-1);
        if (e.key === "ArrowRight") go(1);
      }}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={f} src={url} alt={f} referrerPolicy="no-referrer" className="mx-auto block max-h-[74vh] min-h-40 max-w-full object-contain" />
      ) : (
        <p className="px-10 py-20 text-center text-muted">Chưa có hình của ảnh này</p>
      )}
      <p className="px-3 pt-3 text-center font-semibold break-all">
        {f} <span className="font-normal text-muted">({index + 1}/{files.length})</span>
      </p>
      <div className="grid grid-cols-2 gap-2 p-3 sm:flex sm:justify-center">
        <button type="button" className="btn btn-ghost" onClick={() => go(-1)}>← Trước</button>
        <button type="button" className="btn btn-ghost" onClick={() => go(1)}>Sau →</button>
        <CopyButton key={f} text={f} label="Copy tên" className="btn btn-ghost" />
        <button type="button" className="btn btn-ghost" onClick={() => ref.current?.close()}>Đóng</button>
      </div>
    </dialog>
  );
}
