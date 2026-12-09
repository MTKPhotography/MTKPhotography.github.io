/**
 * Trang xem ảnh cho khách (/xem-anh/?k=MTK-XXXXXX).
 * 1. Hỏi MTK CRM thông tin album (thư mục Drive, hạn lưu trữ, số ảnh được chọn...).
 * 2. Đọc danh sách ảnh thẳng từ Google Drive bằng khoá API của studio.
 * 3. Khách xem ảnh lớn, chọn ảnh rồi "Gửi studio" (về CRM), hoặc tải ảnh về.
 */
import { ZipBuilder } from "./zip";

type AlbumInfo = {
  code: string;
  title: string;
  subtitle: string | null;
  folderId: string;
  apiKey: string;
  keepDays: number;
  expiresAt: string;
  allowSelect: boolean;
  allowDownload: boolean;
  maxSelect: number | null;
  lastSelection: { files: string[]; at: string } | null;
};

type Photo = {
  id: string;
  name: string;
  size: number;
  thumb: string | null;
  ratio: number;
  group: string;
  el?: HTMLElement;
};

const DRIVE = "https://www.googleapis.com/drive/v3/files";
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const body = document.body;
const API = body.dataset.api ?? "";
const ZALO = body.dataset.zalo ?? "";
const STUDIO = body.dataset.studio ?? "Studio";
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const isTouch = matchMedia("(hover: none)").matches;
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

let album: AlbumInfo;
let photos: Photo[] = [];
const selected = new Set<string>(); // theo tên file
let storeKey = "";

// ---------------- màn hình chờ / lỗi ----------------

function fail(msg: string, html = false) {
  $("spinner").hidden = true;
  const m = $("screenMsg");
  if (html) m.innerHTML = msg;
  else m.textContent = msg;
  $("screenActions").hidden = false;
  $("screen").hidden = false;
}

let toastTimer = 0;
function toast(msg: string, ms = 2800) {
  const t = $("toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (t.hidden = true), ms);
}

// ---------------- đọc dữ liệu ----------------

function readCode() {
  const p = new URLSearchParams(location.search);
  return (p.get("k") ?? p.get("ma") ?? "").trim().toUpperCase();
}

async function loadAlbum(code: string): Promise<AlbumInfo> {
  if (!API) throw new Error("Phần xem ảnh chưa được cài đặt. Bạn nhắn studio giúp mình nhé.");
  let res: Response;
  try {
    res = await fetch(`${API}/api/public/album/${encodeURIComponent(code)}`, { cache: "no-store" });
  } catch {
    throw new Error("Không kết nối được máy chủ. Bạn kiểm tra mạng rồi tải lại trang nhé.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Không mở được album. Bạn thử lại sau nhé.");
  return data as AlbumInfo;
}

type DriveFile = {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  thumbnailLink?: string;
  imageMediaMetadata?: { width?: number; height?: number; rotation?: number };
};

/** Đọc mọi ảnh trong thư mục (kể cả thư mục con, mỗi thư mục con là một nhóm). */
async function listDrive(folderId: string, key: string, onProgress: (n: number) => void): Promise<Photo[]> {
  const out: Photo[] = [];
  const queue: { id: string; group: string }[] = [{ id: folderId, group: "" }];
  const seen = new Set<string>();
  while (queue.length) {
    const { id, group } = queue.shift()!;
    if (seen.has(id)) continue;
    seen.add(id);
    let token = "";
    do {
      const q = encodeURIComponent(`'${id}' in parents and trashed=false`);
      const url =
        `${DRIVE}?q=${q}&key=${encodeURIComponent(key)}&pageSize=1000&orderBy=name` +
        `&fields=nextPageToken,files(id,name,mimeType,size,thumbnailLink,imageMediaMetadata(width,height,rotation))` +
        `&supportsAllDrives=true&includeItemsFromAllDrives=true` +
        (token ? `&pageToken=${encodeURIComponent(token)}` : "");
      let res: Response | null = null;
      for (let i = 0; i < 3 && !res?.ok; i++) {
        if (i) await sleep(800 * i);
        res = await fetch(url).catch(() => null);
        if (res && res.status < 500 && res.status !== 429) break;
      }
      if (!res?.ok) throw new Error("Chưa tải được danh sách ảnh từ Google Drive. Bạn tải lại trang hoặc nhắn studio giúp mình nhé.");
      const j = (await res.json()) as { files?: DriveFile[]; nextPageToken?: string };
      for (const f of j.files ?? []) {
        if (f.mimeType === "application/vnd.google-apps.folder") {
          queue.push({ id: f.id, group: group || f.name });
        } else if (f.mimeType.startsWith("image/")) {
          const m = f.imageMediaMetadata ?? {};
          let w = m.width || 3, h = m.height || 2;
          if (m.rotation === 1 || m.rotation === 3) [w, h] = [h, w];
          out.push({
            id: f.id,
            name: f.name,
            size: Number(f.size ?? 0),
            thumb: f.thumbnailLink ? f.thumbnailLink.replace(/=s\d+[^/]*$/, "") : null,
            ratio: Math.min(3, Math.max(0.33, w / h)),
            group,
          });
        }
      }
      token = j.nextPageToken ?? "";
      onProgress(out.length);
    } while (token);
  }
  const coll = new Intl.Collator("vi", { numeric: true, sensitivity: "base" });
  out.sort((a, b) => coll.compare(a.group, b.group) || coll.compare(a.name, b.name));
  return out;
}

const thumbUrl = (p: Photo, size: number) =>
  p.thumb ? `${p.thumb}=s${size}` : `https://drive.google.com/thumbnail?id=${encodeURIComponent(p.id)}&sz=w${size}`;
const mediaUrl = (p: Photo) => `${DRIVE}/${encodeURIComponent(p.id)}?alt=media&supportsAllDrives=true&key=${encodeURIComponent(album.apiKey)}`;

// ---------------- chọn ảnh ----------------

function saveSelection() {
  try {
    localStorage.setItem(storeKey, JSON.stringify([...selected]));
  } catch {
    /* chế độ ẩn danh: bỏ qua */
  }
}

function loadSelection() {
  try {
    const v = JSON.parse(localStorage.getItem(storeKey) ?? "null");
    if (Array.isArray(v)) return v as string[];
  } catch {
    /* bỏ qua */
  }
  return null;
}

function toggle(p: Photo, on = !selected.has(p.name)) {
  if (on && album.maxSelect && selected.size >= album.maxSelect) {
    toast(`Bạn đã chọn đủ ${album.maxSelect} ảnh. Bỏ chọn bớt để chọn ảnh khác nhé.`);
    return;
  }
  if (on) selected.add(p.name);
  else selected.delete(p.name);
  p.el?.classList.toggle("is-sel", on);
  saveSelection();
  updateCounts();
  if (lbIndex >= 0) syncLightbox();
}

function updateCounts() {
  $("nAll").textContent = String(photos.length);
  $("nSel").textContent = String(selected.size);
  $("selCount").textContent = String(selected.size);
  $("selMax").textContent = album.maxSelect ? `/ ${album.maxSelect}` : "";
  $("selbar").hidden = !album.allowSelect || selected.size === 0 || lbIndex >= 0;
  $("empty").hidden = !(tab === "sel" && selected.size === 0);
}

// ---------------- lưới ảnh ----------------

let tab: "all" | "sel" = "all";
let group = "";

function renderGrid() {
  const grid = $("grid");
  const frag = document.createDocumentFragment();
  const size = window.innerWidth <= 520 ? 400 : 640;
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const img = e.target as HTMLImageElement;
        img.src = img.dataset.src!;
        io.unobserve(img);
      }
    },
    { rootMargin: "800px 0px" },
  );

  photos.forEach((p, i) => {
    const tile = document.createElement("figure");
    tile.className = "tile";
    tile.style.setProperty("--r", p.ratio.toFixed(3));
    tile.dataset.i = String(i);
    if (selected.has(p.name)) tile.classList.add("is-sel");
    const img = document.createElement("img");
    img.alt = p.name;
    img.decoding = "async";
    img.dataset.src = thumbUrl(p, size);
    img.onload = () => img.classList.add("is-in");
    img.onerror = () => {
      // link ảnh nhỏ của Drive hết hạn: đổi sang đường dự phòng
      const fb = `https://drive.google.com/thumbnail?id=${encodeURIComponent(p.id)}&sz=w${size}`;
      if (img.src !== fb) img.src = fb;
    };
    tile.append(document.createElement("i"), img);
    if (album.allowSelect) {
      const b = document.createElement("button");
      b.className = "pick";
      b.type = "button";
      b.setAttribute("aria-label", `Chọn ảnh ${p.name}`);
      tile.append(b);
    }
    p.el = tile;
    frag.append(tile);
    io.observe(img);
  });
  grid.replaceChildren(frag);

  grid.addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    const tile = t.closest<HTMLElement>(".tile");
    if (!tile) return;
    const p = photos[Number(tile.dataset.i)];
    if (t.closest(".pick")) toggle(p);
    else openLightbox(Number(tile.dataset.i));
  });

  // Nhóm ảnh theo thư mục con trên Drive (vd: "Lễ gia tiên", "Tiệc cưới")
  const groups = [...new Set(photos.map((p) => p.group))].filter(Boolean);
  if (groups.length > 1 || (groups.length === 1 && photos.some((p) => !p.group))) {
    const box = $("groups");
    const btn = (label: string, value: string) => `<button type="button" data-g="${esc(value)}" class="${value === group ? "is-on" : ""}">${esc(label)}</button>`;
    box.innerHTML = btn("Tất cả", "") + groups.map((g) => btn(g, g)).join("");
    box.hidden = false;
    box.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button");
      if (!b) return;
      group = b.dataset.g ?? "";
      box.querySelectorAll("button").forEach((x) => x.classList.toggle("is-on", x === b));
      grid.classList.toggle("has-group", Boolean(group));
      photos.forEach((p) => p.el?.classList.toggle("in-group", p.group === group));
    });
  }
}

function setTab(t: "all" | "sel") {
  tab = t;
  document.querySelectorAll<HTMLButtonElement>(".tab").forEach((b) => b.classList.toggle("is-on", b.dataset.tab === t));
  $("grid").classList.toggle("only-sel", t === "sel");
  updateCounts();
  const bar = $("anh");
  if (bar.getBoundingClientRect().top > 0) bar.scrollIntoView({ behavior: "smooth" });
}

/** Thứ tự ảnh đang hiện trên lưới (theo tab và nhóm). */
function visibleIndexes() {
  return photos
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => (tab === "all" || selected.has(p.name)) && (!group || p.group === group))
    .map(({ i }) => i);
}

// ---------------- xem ảnh lớn ----------------

let lbIndex = -1;
let lbList: number[] = [];

function lbSize() {
  return Math.min(2048, Math.ceil((Math.max(window.innerWidth, window.innerHeight) * Math.min(2, devicePixelRatio || 1)) / 100) * 100);
}

function openLightbox(i: number) {
  lbList = visibleIndexes();
  lbIndex = i;
  $("lb").hidden = false;
  document.documentElement.style.overflow = "hidden";
  history.pushState({ lb: true }, "");
  showLb();
  updateCounts();
}

function closeLightbox(fromHistory = false) {
  if (lbIndex < 0) return;
  const el = photos[lbIndex].el;
  lbIndex = -1;
  $("lb").hidden = true;
  document.documentElement.style.overflow = "";
  if (!fromHistory && history.state?.lb) history.back();
  el?.scrollIntoView({ block: "nearest" });
  updateCounts();
}

function step(d: number) {
  const pos = lbList.indexOf(lbIndex);
  const next = lbList[pos + d];
  if (next === undefined) return;
  lbIndex = next;
  showLb();
}

function showLb() {
  const p = photos[lbIndex];
  const img = $<HTMLImageElement>("lbImg");
  const src = thumbUrl(p, lbSize());
  img.classList.add("is-loading");
  img.onload = () => img.classList.remove("is-loading");
  img.onerror = () => {
    const fb = `https://drive.google.com/thumbnail?id=${encodeURIComponent(p.id)}&sz=w${lbSize()}`;
    if (img.src !== fb) img.src = fb;
    else img.classList.remove("is-loading");
  };
  img.src = src;
  img.alt = p.name;
  const pos = lbList.indexOf(lbIndex);
  $("lbPos").textContent = `${pos + 1} / ${lbList.length}`;
  $("lbName").textContent = p.name;
  $<HTMLButtonElement>("lbPrev").style.visibility = pos > 0 ? "" : "hidden";
  $<HTMLButtonElement>("lbNext").style.visibility = pos < lbList.length - 1 ? "" : "hidden";
  // tải trước ảnh bên cạnh cho mượt
  for (const d of [1, -1]) {
    const n = lbList[pos + d];
    if (n !== undefined) new Image().src = thumbUrl(photos[n], lbSize());
  }
  syncLightbox();
}

function syncLightbox() {
  const p = photos[lbIndex];
  const on = selected.has(p.name);
  $("lbPick").classList.toggle("is-sel", on);
  $("lbPickText").textContent = on
    ? `Đã chọn${album.maxSelect ? ` (${selected.size}/${album.maxSelect})` : ""}`
    : "Chọn ảnh này";
}

function bindLightbox() {
  $("lbClose").onclick = () => closeLightbox();
  $("lbPrev").onclick = () => step(-1);
  $("lbNext").onclick = () => step(1);
  $("lbPick").onclick = () => toggle(photos[lbIndex]);
  $("lbDl").onclick = () => downloadOne(photos[lbIndex]);
  window.addEventListener("popstate", () => closeLightbox(true));
  document.addEventListener("keydown", (e) => {
    if (lbIndex < 0) return;
    if (e.key === "Escape") closeLightbox();
    else if (e.key === "ArrowLeft") step(-1);
    else if (e.key === "ArrowRight") step(1);
    else if (e.key === " " && album.allowSelect) {
      e.preventDefault();
      toggle(photos[lbIndex]);
    }
  });
  // vuốt trái/phải để chuyển ảnh, vuốt xuống để đóng
  let x0 = 0, y0 = 0, multi = false;
  const stage = $("lbStage");
  stage.addEventListener("touchstart", (e) => {
    multi = e.touches.length > 1;
    x0 = e.touches[0].clientX;
    y0 = e.touches[0].clientY;
  }, { passive: true });
  stage.addEventListener("touchend", (e) => {
    if (multi || (window.visualViewport && window.visualViewport.scale > 1.05)) return;
    const dx = e.changedTouches[0].clientX - x0;
    const dy = e.changedTouches[0].clientY - y0;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
    else if (dy > 90 && Math.abs(dy) > Math.abs(dx) * 1.5) closeLightbox();
  });
  // bấm vùng trống hai bên ảnh trên máy tính để chuyển ảnh
  stage.addEventListener("click", (e) => {
    if (isTouch || e.target !== stage) return;
    step(e.clientX < stage.clientWidth / 2 ? -1 : 1);
  });
}

// ---------------- hộp thoại ----------------

function openSheet(html: string) {
  $("sheet").innerHTML = html;
  $("sheetWrap").hidden = false;
  return $("sheet");
}
function closeSheet() {
  $("sheetWrap").hidden = true;
  $("sheet").innerHTML = "";
}

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });

function showNotice(force = false) {
  const key = `mtk-note-${album.code}`;
  if (!force && localStorage.getItem(key)) return;
  const steps = [
    album.allowSelect &&
      `Chạm vào <b>vòng tròn ở góc ảnh</b> để chọn ảnh${album.maxSelect ? ` (tối đa <b>${album.maxSelect} ảnh</b>)` : ""}, rồi bấm <b>Gửi studio</b>. Danh sách tự lưu trên máy, bạn chọn dần cũng được.`,
    album.allowDownload && `Bấm <b>Tải ảnh</b> để lưu ảnh về máy. Album nhiều ảnh thì nên tải bằng máy tính và mạng Wi-Fi.`,
    `Album được lưu trữ đến hết ngày <b>${fmtDate(album.expiresAt)}</b>. Sau thời gian này link sẽ đóng, bạn nhớ tải ảnh về máy và sao lưu ở ít nhất 2 nơi nhé.`,
  ].filter(Boolean);
  const s = openSheet(`
    <h2>Chào mừng bạn đến với album</h2>
    <ul>${steps.map((x) => `<li>${x}</li>`).join("")}</ul>
    <div class="row"><button class="btn btn-solid" data-ok>Mình đã hiểu</button></div>`);
  s.querySelector<HTMLButtonElement>("[data-ok]")!.onclick = () => {
    try {
      localStorage.setItem(key, "1");
    } catch {
      /* bỏ qua */
    }
    closeSheet();
  };
}

// ---------------- gửi studio ----------------

function selectedNames() {
  return photos.filter((p) => selected.has(p.name)).map((p) => p.name);
}

function sendSheet() {
  const names = selectedNames();
  if (!names.length) return toast("Bạn chưa chọn ảnh nào");
  const last = album.lastSelection;
  const s = openSheet(`
    <h2>Gửi ${names.length} ảnh đã chọn</h2>
    <p>Studio sẽ nhận danh sách và bắt đầu chỉnh sửa${album.maxSelect ? ` (bạn được chọn tối đa ${album.maxSelect} ảnh)` : ""}.
    ${last ? `<br>Bạn đã gửi ${last.files.length} ảnh lúc ${new Date(last.at).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" })}. Gửi lại sẽ thay bằng danh sách mới.` : ""}</p>
    <label class="visually-hidden" for="note">Lời nhắn</label>
    <textarea id="note" maxlength="2000" placeholder="Lời nhắn cho studio (không bắt buộc), ví dụ: tấm 0123 làm mịn da giúp mình"></textarea>
    <div class="row">
      <button class="btn" data-cancel>Chọn thêm</button>
      <button class="btn btn-solid" data-send>Gửi studio</button>
    </div>`);
  s.querySelector<HTMLButtonElement>("[data-cancel]")!.onclick = closeSheet;
  const btn = s.querySelector<HTMLButtonElement>("[data-send]")!;
  btn.onclick = async () => {
    btn.disabled = true;
    btn.textContent = "Đang gửi…";
    try {
      const res = await fetch(`${API}/api/public/album/${encodeURIComponent(album.code)}/chon`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ files: names, note: s.querySelector<HTMLTextAreaElement>("#note")!.value }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Chưa gửi được, bạn thử lại nhé.");
      album.lastSelection = { files: names, at: new Date().toISOString() };
      const d = openSheet(`
        <h2>Đã gửi cho studio ✓</h2>
        <p>${esc(STUDIO)} đã nhận <b>${names.length} ảnh</b> bạn chọn. Nếu muốn đổi ảnh, bạn chọn lại rồi bấm <b>Gửi studio</b> lần nữa nhé.</p>
        <div class="row"><button class="btn btn-solid" data-ok>Xong</button></div>`);
      d.querySelector<HTMLButtonElement>("[data-ok]")!.onclick = closeSheet;
    } catch (e) {
      btn.disabled = false;
      btn.textContent = "Gửi lại";
      toast((e as Error).message, 4500);
    }
  };
}

// ---------------- tải ảnh ----------------

async function fetchBlob(url: string) {
  let last: unknown;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.blob();
    } catch (e) {
      last = e;
      await sleep(700 * (i + 1));
    }
  }
  throw last;
}

/** quality: "orig" = file gốc; "social" = bản 2048px nhẹ để đăng mạng xã hội */
async function photoBlob(p: Photo, quality: "orig" | "social") {
  if (quality === "social") {
    try {
      const b = await fetchBlob(thumbUrl(p, 2048));
      if (b.size > 8000 && b.type.startsWith("image/")) return b;
    } catch {
      /* dùng file gốc */
    }
  }
  return fetchBlob(mediaUrl(p));
}

const outName = (p: Photo, quality: "orig" | "social") =>
  quality === "social" ? p.name.replace(/\.[^.]+$/, "") + "_mxh.jpg" : p.name;

function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const canShareFiles = () => {
  try {
    return isTouch && "canShare" in navigator && navigator.canShare({ files: [new File([""], "a.jpg", { type: "image/jpeg" })] });
  } catch {
    return false;
  }
};

async function downloadOne(p: Photo) {
  toast("Đang tải ảnh gốc…", 60_000);
  try {
    const blob = await photoBlob(p, "orig");
    const file = new File([blob], p.name, { type: blob.type || "image/jpeg" });
    $("toast").hidden = true;
    if (canShareFiles()) {
      // Điện thoại: mở bảng chia sẻ để "Lưu hình ảnh" vào Thư viện
      try {
        await navigator.share({ files: [file] });
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
        // cần chạm lại để chia sẻ (đã quá thời gian chờ): hiện nút lưu
        const s = openSheet(`<h2>Ảnh đã sẵn sàng</h2><p>${esc(p.name)}</p><div class="row"><button class="btn" data-x>Đóng</button><button class="btn btn-solid" data-save>Lưu ảnh</button></div>`);
        s.querySelector<HTMLButtonElement>("[data-x]")!.onclick = closeSheet;
        s.querySelector<HTMLButtonElement>("[data-save]")!.onclick = async () => {
          closeSheet();
          await navigator.share({ files: [file] }).catch(() => saveBlob(blob, p.name));
        };
        return;
      }
    }
    saveBlob(blob, p.name);
    toast("Ảnh đã được lưu vào thư mục Tải về");
  } catch {
    toast("Chưa tải được ảnh. Bạn kiểm tra mạng rồi thử lại nhé.", 4000);
  }
}

function downloadSheet() {
  const nSel = selected.size;
  const phone = canShareFiles();
  const picker = "showDirectoryPicker" in window && !isTouch;
  const s = openSheet(`
    <h2>Tải ảnh về máy</h2>
    ${nSel ? `<div class="scope">
      <label><input type="radio" name="scope" value="all" checked> Tất cả (${photos.length})</label>
      <label><input type="radio" name="scope" value="sel"> Đã chọn (${nSel})</label>
    </div>` : `<p>Toàn bộ <b>${photos.length} ảnh</b> trong album.</p>`}
    <button class="opt" data-q="orig"><div><b>Ảnh gốc chất lượng cao</b><span>Dùng để in ấn, lưu trữ. Dung lượng lớn.</span></div></button>
    <button class="opt" data-q="social"><div><b>Bản nhẹ đăng mạng xã hội</b><span>Cạnh dài 2048px, tải nhanh, đăng Facebook/Zalo vẫn nét.</span></div></button>
    <p style="margin-top:14px;font-size:.84rem">${
      phone
        ? "Trên điện thoại, ảnh được lưu theo từng đợt 10 tấm: bấm <b>Lưu ảnh</b> ở mỗi đợt. Album nhiều ảnh nên tải bằng máy tính."
        : picker
          ? "Bạn sẽ chọn một thư mục trên máy, ảnh được lưu thẳng vào đó."
          : "Ảnh được gói thành file .zip (album lớn sẽ chia thành nhiều file)."
    } Nên dùng Wi-Fi và giữ trang này mở đến khi tải xong.</p>
    <div class="row"><button class="btn" data-x>Đóng</button></div>`);
  s.querySelector<HTMLButtonElement>("[data-x]")!.onclick = closeSheet;
  s.querySelectorAll<HTMLButtonElement>("[data-q]").forEach((b) => {
    b.onclick = () => {
      const scope = s.querySelector<HTMLInputElement>('input[name="scope"]:checked')?.value ?? "all";
      const list = scope === "sel" ? photos.filter((p) => selected.has(p.name)) : photos;
      const q = b.dataset.q as "orig" | "social";
      if (phone) void saveToPhone(list, q);
      else if (picker) void saveToFolder(list, q);
      else void saveAsZip(list, q);
    };
  });
}

function progressSheet(title: string) {
  const s = openSheet(`
    <h2>${esc(title)}</h2>
    <div class="progress"><i></i></div>
    <p data-msg>Đang chuẩn bị…</p>
    <div class="row"><button class="btn" data-stop>Dừng tải</button></div>`);
  const state = { stopped: false };
  s.querySelector<HTMLButtonElement>("[data-stop]")!.onclick = () => {
    state.stopped = true;
    closeSheet();
  };
  return {
    state,
    set(done: number, total: number, msg: string) {
      const bar = s.querySelector<HTMLElement>(".progress i");
      if (bar) bar.style.width = `${Math.round((done / total) * 100)}%`;
      const m = s.querySelector<HTMLElement>("[data-msg]");
      if (m) m.innerHTML = msg;
    },
    finish(msg: string) {
      const d = openSheet(`<h2>Tải xong</h2><p>${msg}</p><div class="row"><button class="btn btn-solid" data-ok>Xong</button></div>`);
      d.querySelector<HTMLButtonElement>("[data-ok]")!.onclick = closeSheet;
    },
  };
}

/** Tải song song vài ảnh một lúc, giữ đúng thứ tự khi giao kết quả. */
async function pool<T>(items: Photo[], q: "orig" | "social", stop: { stopped: boolean }, each: (p: Photo, blob: Blob | null) => Promise<T>) {
  const N = q === "orig" ? 3 : 5;
  const jobs = new Map<number, Promise<Blob | null>>();
  const start = (i: number) => {
    if (i < items.length) jobs.set(i, photoBlob(items[i], q).catch(() => null));
  };
  for (let i = 0; i < N; i++) start(i);
  for (let i = 0; i < items.length; i++) {
    if (stop.stopped) return;
    const blob = await jobs.get(i)!;
    jobs.delete(i);
    start(i + N);
    await each(items[i], blob);
  }
}

async function saveToFolder(list: Photo[], q: "orig" | "social") {
  let dir: FileSystemDirectoryHandle;
  try {
    dir = await (window as unknown as { showDirectoryPicker: (o: object) => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker({ mode: "readwrite" });
  } catch {
    return; // khách bấm huỷ
  }
  const ui = progressSheet("Đang tải ảnh về máy");
  const failed: string[] = [];
  let done = 0;
  await pool(list, q, ui.state, async (p, blob) => {
    done++;
    if (!blob) failed.push(p.name);
    else {
      const fh = await dir.getFileHandle(outName(p, q), { create: true });
      const w = await fh.createWritable();
      await w.write(blob);
      await w.close();
    }
    ui.set(done, list.length, `Đã tải <b>${done}/${list.length}</b> ảnh`);
  });
  if (ui.state.stopped) return;
  ui.finish(`Đã lưu ${list.length - failed.length} ảnh vào thư mục bạn chọn.${failed.length ? `<br>Có ${failed.length} ảnh chưa tải được: ${esc(failed.slice(0, 5).join(", "))}${failed.length > 5 ? "…" : ""}. Bạn tải lại riêng các ảnh này nhé.` : ""}`);
}

async function saveAsZip(list: Photo[], q: "orig" | "social") {
  const LIMIT = 900 * 1024 * 1024; // mỗi file zip dưới ~900MB
  const ui = progressSheet("Đang gói ảnh thành file zip");
  const base = `${album.title}`.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").replace(/[^\w-]+/g, "-").replace(/^-|-$/g, "") || album.code;
  let zip = new ZipBuilder();
  let part = 1;
  let done = 0;
  const failed: string[] = [];
  const flush = () => {
    if (!zip.count) return;
    saveBlob(zip.finish(), `${base}${q === "social" ? "_mxh" : ""}_phan-${part}.zip`);
    part++;
    zip = new ZipBuilder();
  };
  await pool(list, q, ui.state, async (p, blob) => {
    done++;
    if (!blob) failed.push(p.name);
    else {
      if (zip.size + blob.size > LIMIT) flush();
      await zip.add(outName(p, q), blob);
    }
    ui.set(done, list.length, `Đã tải <b>${done}/${list.length}</b> ảnh${part > 1 ? ` · đã lưu ${part - 1} file zip` : ""}`);
  });
  if (ui.state.stopped) return;
  flush();
  ui.finish(`Đã lưu ${part - 1} file zip vào thư mục Tải về.${failed.length ? `<br>Có ${failed.length} ảnh chưa tải được: ${esc(failed.slice(0, 5).join(", "))}${failed.length > 5 ? "…" : ""}.` : ""}`);
}

async function saveToPhone(list: Photo[], q: "orig" | "social") {
  const B = 10;
  const total = Math.ceil(list.length / B);
  for (let b = 0; b < total; b++) {
    const batch = list.slice(b * B, (b + 1) * B);
    const ui = progressSheet(`Đợt ${b + 1}/${total}: đang tải ${batch.length} ảnh`);
    const files: File[] = [];
    let done = 0;
    await pool(batch, q, ui.state, async (p, blob) => {
      done++;
      if (blob) files.push(new File([blob], outName(p, q), { type: blob.type || "image/jpeg" }));
      ui.set(done, batch.length, `Đã tải <b>${done}/${batch.length}</b> ảnh của đợt này`);
    });
    if (ui.state.stopped) return;
    // Chia sẻ cần một lần chạm của khách
    const ok = await new Promise<boolean>((resolve) => {
      const s = openSheet(`
        <h2>Đợt ${b + 1}/${total} đã sẵn sàng</h2>
        <p>Bấm <b>Lưu ảnh</b>, rồi chọn <b>${isIOS ? `Lưu ${files.length} hình ảnh` : "lưu vào Thư viện/Ảnh"}</b>.</p>
        <div class="row"><button class="btn" data-x>Dừng</button><button class="btn btn-solid" data-save>Lưu ảnh</button></div>`);
      s.querySelector<HTMLButtonElement>("[data-x]")!.onclick = () => resolve(false);
      s.querySelector<HTMLButtonElement>("[data-save]")!.onclick = async () => {
        try {
          await navigator.share({ files });
          resolve(true);
        } catch (e) {
          resolve((e as Error).name !== "AbortError" ? true : confirm("Bạn bỏ qua đợt này và tải tiếp đợt sau?"));
        }
      };
    });
    if (!ok) return closeSheet();
  }
  const d = openSheet(`<h2>Tải xong</h2><p>Đã lưu ${list.length} ảnh vào máy. Bạn mở ứng dụng Ảnh để xem nhé.</p><div class="row"><button class="btn btn-solid" data-ok>Xong</button></div>`);
  d.querySelector<HTMLButtonElement>("[data-ok]")!.onclick = closeSheet;
}

// ---------------- khởi động ----------------

async function main() {
  const code = readCode();
  if (!code) {
    location.replace("/chon-anh/");
    return;
  }
  try {
    album = await loadAlbum(code);
  } catch (e) {
    return fail((e as Error).message);
  }

  try {
    photos = await listDrive(album.folderId, album.apiKey, (n) => {
      $("screenMsg").textContent = n ? `Đang tải danh sách ảnh… (${n})` : "Đang tải danh sách ảnh…";
    });
  } catch (e) {
    return fail((e as Error).message);
  }
  if (!photos.length) {
    return fail(`Album <b>${esc(album.title)}</b> chưa có ảnh. Studio đang cập nhật, bạn quay lại sau nhé.`, true);
  }

  document.title = `${album.title} | ${STUDIO}`;
  $("title").textContent = album.title;
  $("subtitle").textContent = album.subtitle ?? "";
  $("count").textContent = `${photos.length} ảnh`;
  $("footNote").textContent = `Album lưu trữ đến hết ngày ${fmtDate(album.expiresAt)}.`;

  // Ảnh bìa: file tên "cover"/"bia" nếu có, không thì ảnh ngang đầu tiên
  const cover = photos.find((p) => /^(cover|bia|anh-bia)\b/i.test(p.name)) ?? photos.find((p) => p.ratio >= 1.2) ?? photos[0];
  const coverImg = $<HTMLImageElement>("coverImg");
  coverImg.onload = () => coverImg.classList.add("is-in");
  coverImg.src = thumbUrl(cover, Math.min(2560, Math.ceil(Math.max(innerWidth, innerHeight) * Math.min(2, devicePixelRatio || 1) / 100) * 100));

  // Chọn ảnh: khôi phục danh sách trên máy, hoặc danh sách đã gửi studio lần trước
  storeKey = `mtk-sel-${album.code}`;
  const names = new Set(photos.map((p) => p.name));
  for (const n of loadSelection() ?? album.lastSelection?.files ?? []) if (names.has(n)) selected.add(n);

  document.querySelectorAll<HTMLElement>('[data-need="select"]').forEach((el) => (el.hidden = !album.allowSelect));
  document.querySelectorAll<HTMLElement>('[data-need="download"]').forEach((el) => (el.hidden = !album.allowDownload));
  if (album.allowSelect) {
    $("hint").textContent = `Chạm vào vòng tròn ở góc ảnh để chọn${album.maxSelect ? ` (tối đa ${album.maxSelect} ảnh)` : ""}, rồi bấm “Gửi studio”.`;
  }

  renderGrid();
  bindLightbox();
  document.querySelectorAll<HTMLButtonElement>(".tab").forEach((b) => (b.onclick = () => setTab(b.dataset.tab as "all" | "sel")));
  $("btnSend").onclick = sendSheet;
  $("btnDownload").onclick = downloadSheet;
  $("sheetWrap").addEventListener("click", (e) => {
    if (e.target === e.currentTarget) closeSheet();
  });
  updateCounts();

  $("screen").hidden = true;
  $("album").hidden = false;
  showNotice();
}

if (!ZALO) console.warn("Thiếu số Zalo của studio");
void main();
