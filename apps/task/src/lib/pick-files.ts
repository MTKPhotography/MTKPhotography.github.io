/**
 * Lấy ảnh khách đã chọn từ thư mục ảnh gốc trên máy tính ra một thư mục riêng (File System Access API:
 * Chrome, Edge trên máy tính). Chỉ đọc ảnh gốc và chép sang thư mục mới, không xoá hay sửa file nào.
 * Ảnh không được gửi lên mạng.
 */

type Dir = FileSystemDirectoryHandle & { values(): AsyncIterable<FileSystemDirectoryHandle | FileSystemFileHandle> };
type PickerWindow = Window & { showDirectoryPicker?: (o: { id?: string; mode?: "read" | "readwrite" }) => Promise<FileSystemDirectoryHandle> };
export type CopyJob = { handle: FileSystemFileHandle; out: string };
export type ScanResult = { found: number; missing: string[]; hasDup: boolean; jobs: CopyJob[]; first: Record<string, FileSystemFileHandle> };

const PREFIX = "Khach chon - ";

export const canPickFolder = () => typeof window !== "undefined" && "showDirectoryPicker" in window;

/** Mở hộp chọn thư mục. Người dùng bấm Huỷ thì trả về null. */
export async function pickFolder() {
  try {
    return await (window as PickerWindow).showDirectoryPicker!({ id: "mtk-anh-goc", mode: "readwrite" });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") return null;
    throw e;
  }
}

/** So tên không phân biệt hoa thường; .jpeg và .jpg coi như một. */
const keyOf = (name: string) => name.normalize("NFC").toLowerCase().replace(/\.jpeg$/, ".jpg");

/** Tên thư mục mới: "Khach chon - KIKI - 8 anh" (bỏ dấu và ký tự Windows không cho phép). */
export function destName(album: string, count: number) {
  const clean = album
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60)
    .replace(/[. ]+$/, "");
  return `${PREFIX}${clean || "Album"} - ${count} anh`;
}

/** Tìm ảnh theo tên trong thư mục và các thư mục con (bỏ qua các thư mục "Khach chon - ..." đã lấy trước đó). */
export async function scanFolder(dir: FileSystemDirectoryHandle, files: string[], onTick: (seen: number) => void): Promise<ScanResult> {
  const want = new Set(files.map(keyOf));
  const hit = new Map<string, FileSystemFileHandle[]>();
  let seen = 0;
  const walk = async (d: FileSystemDirectoryHandle) => {
    for await (const h of (d as Dir).values()) {
      if (h.kind === "directory") {
        if (!h.name.startsWith(PREFIX)) await walk(h as FileSystemDirectoryHandle);
      } else {
        if (++seen % 200 === 0) onTick(seen);
        const k = keyOf(h.name);
        if (want.has(k)) hit.set(k, [...(hit.get(k) ?? []), h as FileSystemFileHandle]);
      }
    }
  };
  await walk(dir);

  const jobs: CopyJob[] = [];
  const missing: string[] = [];
  const first: ScanResult["first"] = {};
  const used = new Set<string>();
  let hasDup = false;
  const done = new Set<string>();
  for (const name of files) {
    const found = hit.get(keyOf(name));
    if (!found) {
      missing.push(name);
      continue;
    }
    first[name] = found[0];
    // Hai tên khách chọn chỉ khác hoa/thường thì cùng trỏ vào một nhóm file: chép một lần
    if (done.has(keyOf(name))) continue;
    done.add(keyOf(name));
    if (found.length > 1) hasDup = true;
    for (const handle of found) {
      let out = handle.name;
      for (let i = 2; used.has(out.toLowerCase()); i++) out = handle.name.replace(/(\.[^.]+)?$/, ` (${i})$1`);
      used.add(out.toLowerCase());
      jobs.push({ handle, out });
    }
  }
  return { found: files.length - missing.length, missing, hasDup, jobs, first };
}

/** Tên chưa dùng trong thư mục: đã có thì thêm (2), (3)... để không ghi đè. */
async function freeName(dir: FileSystemDirectoryHandle, base: string) {
  for (let i = 1; ; i++) {
    const name = i > 1 ? `${base} (${i})` : base;
    try {
      await dir.getDirectoryHandle(name);
    } catch (e) {
      if (e instanceof DOMException && e.name === "NotFoundError") return name;
      if (!(e instanceof DOMException && e.name === "TypeMismatchError")) throw e;
    }
  }
}

/** Chép từng ảnh rồi so lại dung lượng. Trả về tên thư mục mới và các ảnh chưa chép được. */
export async function copyFiles(dir: FileSystemDirectoryHandle, base: string, jobs: CopyJob[], onProgress: (done: number) => void) {
  const name = await freeName(dir, base);
  const dest = await dir.getDirectoryHandle(name, { create: true });
  const queue = [...jobs];
  const failed: string[] = [];
  let done = 0;
  const worker = async () => {
    for (let j = queue.shift(); j; j = queue.shift()) {
      try {
        const src = await j.handle.getFile();
        const target = await dest.getFileHandle(j.out, { create: true });
        await src.stream().pipeTo(await target.createWritable());
        if ((await target.getFile()).size !== src.size) throw new Error("size");
      } catch {
        failed.push(j.out);
        await dest.removeEntry(j.out).catch(() => {}); // bỏ bản chép dở trong thư mục mới
      }
      onProgress(++done);
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  return { name, failed };
}
