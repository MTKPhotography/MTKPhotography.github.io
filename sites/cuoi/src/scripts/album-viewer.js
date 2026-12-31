/**
 * Trang xem ảnh cho khách (/xem-anh/?k=MTK-XXXXXX).
 * Giao diện và cách dùng giữ theo trang chia sẻ ảnh cũ của studio (anh.mtkphotography.io.vn).
 * Khác bản cũ ở chỗ lấy dữ liệu:
 *  - thông tin album (thư mục Drive, hạn lưu trữ, số ảnh được chọn...) hỏi MTK Manager;
 *  - danh sách ảnh và ảnh đọc thẳng từ Google Drive bằng khoá API của studio;
 *  - trái tim = chọn ảnh, bấm "Gửi studio" để danh sách về MTK Manager.
 */
"use strict";

/* ---------- tiện ích dùng chung ---------- */
const $ = (id) => document.getElementById(id);
function el(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const k in props || {}) {
    if (k === "class") e.className = props[k];
    else if (k === "html") e.innerHTML = props[k]; // chỉ dùng cho icon tĩnh bên dưới
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), props[k]);
    else e.setAttribute(k, props[k]);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
}
const p_ = (d) => `<svg class="i" viewBox="0 0 24 24"><path d="${d}"/></svg>`;
const ICON = {
  heart: '<svg viewBox="0 0 24 24"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 5 6.4 5c2 0 3.5 1 4.6 2.6h2C14.1 6 15.6 5 17.6 5 21 5 23.1 8.4 21.6 11.8 19.5 16.4 12 21 12 21z"/></svg>',
  dl: p_("M12 3v12M7 10l5 5 5-5M5 21h14"),
  x: p_("M18 6L6 18M6 6l12 12"),
  left: p_("M15 18l-6-6 6-6"),
  right: p_("M9 18l6-6-6-6"),
  send: p_("M21 3 10 14M21 3l-7 18-4-7-7-4z"),
  grid: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>',
  rows: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="7" rx="1"/><rect x="3" y="13" width="18" height="7" rx="1"/></svg>',
  play: '<svg class="i" viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>',
  pause: '<svg class="i" viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>',
  share: '<svg class="i" viewBox="0 0 24 24"><circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/></svg>',
};
const fmtSize = (b) => (b < 1024 ? b + " B" : b < 1048576 ? (b / 1024).toFixed(0) + " KB" : b < 1073741824 ? (b / 1048576).toFixed(1) + " MB" : (b / 1073741824).toFixed(2) + " GB");
const fmtDate = (ms) => { const d = new Date(ms); return String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0") + "/" + d.getFullYear(); };
function toast(msg, err) {
  let t = $("toast");
  if (!t) { t = el("div", { class: "toast", id: "toast" }); document.body.append(t); }
  const d = el("div", { class: err ? "err" : "" }, msg);
  t.append(d);
  setTimeout(() => d.remove(), err ? 6500 : 3200);
}
const slug = (s) => (s || "album").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "album";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const B = document.body.dataset;
const API = B.api || "";
const BRAND = { name: B.name || "", logo: B.logo || "", logoDark: B.logoDark || B.logo || "", contact: B.contact || "" };
/** Logo sáng hiện trên trang bìa, logo tối hiện trên nền trắng (CSS chọn). */
function brandBlock() {
  const a = el("a", { class: "brand", href: "/" });
  if (BRAND.logo) a.append(el("img", { class: "lg-l", src: BRAND.logo, alt: BRAND.name }), el("img", { class: "lg-d", src: BRAND.logoDark, alt: BRAND.name }));
  else a.append(BRAND.name);
  return a;
}

/* ---------- trạng thái ---------- */
// Mã album: trang riêng /xem-anh/MTK-XXXXXX/ ghi sẵn trong data-code, trang chung đọc từ ?k=
const params = new URLSearchParams(location.search);
const pathCode = (location.pathname.match(/\/xem-anh\/(MTK-[A-Za-z0-9]+)\/?$/i) || [])[1] || "";
const CODE = (document.body.dataset.code || pathCode || params.get("k") || params.get("ma") || "").trim().toUpperCase();
let ALBUM_PIN = "";
let album = null, photos = [], view = "all", visible = [], lbIndex = -1, group = "";
let density = "many";
try { if (localStorage.getItem("density") === "few") density = "few"; } catch (e) {}
const favs = new Set(); // id ảnh đã thả tim (= đã chọn)
const FKEY = "mtk-sel:" + CODE;
const saveFavs = () => { try { localStorage.setItem(FKEY, JSON.stringify(photos.filter((p) => favs.has(p.id)).map((p) => p.name))); } catch (e) {} };
const canShareFiles = () => { try { return !!(navigator.canShare && navigator.share && navigator.canShare({ files: [new File([new Uint8Array(1)], "a.jpg", { type: "image/jpeg" })] })); } catch (e) { return false; } };
const coarse = () => matchMedia("(pointer:coarse)").matches;

/* ---------- Google Drive ---------- */
const DRIVE = "https://www.googleapis.com/drive/v3/files";
/** k: "t" ảnh nhỏ cho lưới, "m" ảnh vừa màn hình, "o" ảnh gốc, "s" bản 2048px đăng mạng xã hội */
function U(p, k) {
  if (k === "o") return `${DRIVE}/${encodeURIComponent(p.id)}?alt=media&supportsAllDrives=true&key=${encodeURIComponent(album.apiKey)}`;
  const size = k === "t" ? (density === "few" ? 1000 : 480) : k === "th" ? 160 : 2048;
  return p.thumb ? `${p.thumb}=s${size}` : `https://drive.google.com/thumbnail?id=${encodeURIComponent(p.id)}&sz=w${size}`;
}
/** Link ảnh nhỏ của Drive có hạn dùng: hỏng thì đổi sang đường dự phòng. */
function imgFallback(img, p, size) {
  img.addEventListener("error", () => {
    const fb = `https://drive.google.com/thumbnail?id=${encodeURIComponent(p.id)}&sz=w${size}`;
    if (img.src !== fb) img.src = fb;
  });
}

async function listDrive(folderId, key, onProgress) {
  const out = [];
  const queue = [{ id: folderId, group: "" }];
  const seen = new Set();
  while (queue.length) {
    const { id, group } = queue.shift();
    if (seen.has(id)) continue;
    seen.add(id);
    let token = "";
    do {
      const q = encodeURIComponent(`'${id}' in parents and trashed=false`);
      const url = `${DRIVE}?q=${q}&key=${encodeURIComponent(key)}&pageSize=1000&orderBy=name` +
        `&fields=nextPageToken,files(id,name,mimeType,size,thumbnailLink,imageMediaMetadata(width,height,rotation,time,cameraMake,cameraModel))` +
        `&supportsAllDrives=true&includeItemsFromAllDrives=true` + (token ? `&pageToken=${encodeURIComponent(token)}` : "");
      let res = null;
      for (let i = 0; i < 3; i++) {
        if (i) await sleep(800 * i);
        res = await fetch(url).catch(() => null);
        if (res && (res.ok || (res.status < 500 && res.status !== 429))) break;
      }
      if (!res || !res.ok) throw new Error("drive");
      const j = await res.json();
      for (const f of j.files || []) {
        if (f.mimeType === "application/vnd.google-apps.folder") queue.push({ id: f.id, group: group || f.name });
        else if (/^image\//.test(f.mimeType)) {
          const m = f.imageMediaMetadata || {};
          let w = m.width, h = m.height;
          if (m.rotation === 1 || m.rotation === 3) [w, h] = [h, w];
          const t = /^(\d{4}):(\d\d):(\d\d)/.exec(m.time || "");
          out.push({
            id: f.id, name: f.name, type: f.mimeType, size: Number(f.size || 0), w, h, group,
            cam: [m.cameraMake, m.cameraModel].filter(Boolean).join(" ").trim(),
            taken: t ? `${t[1]}-${t[2]}-${t[3]}` : "",
            thumb: f.thumbnailLink ? f.thumbnailLink.replace(/=s\d+[^/]*$/, "") : null,
          });
        }
      }
      token = j.nextPageToken || "";
      onProgress(out.length);
    } while (token);
  }
  const coll = new Intl.Collator("vi", { numeric: true, sensitivity: "base" });
  out.sort((a, b) => coll.compare(a.group, b.group) || coll.compare(a.name, b.name));
  return out;
}

/* ---------- ZIP không nén (giữ nguyên từng byte ảnh gốc) ---------- */
const CRC = new Uint32Array(256);
for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; }
function crc32(buf) { let c = -1; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }
function makeZip(files) {
  const te = new TextEncoder(), parts = [], central = [];
  let offset = 0;
  const d = new Date(), time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  for (const f of files) {
    const nm = te.encode(f.name), crc = crc32(f.bytes), size = f.bytes.length;
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(10, time, true); lh.setUint16(12, date, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, size, true); lh.setUint32(22, size, true); lh.setUint16(26, nm.length, true);
    parts.push(new Uint8Array(lh.buffer), nm, f.bytes);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
    ch.setUint16(12, time, true); ch.setUint16(14, date, true); ch.setUint32(16, crc, true); ch.setUint32(20, size, true); ch.setUint32(24, size, true);
    ch.setUint16(28, nm.length, true); ch.setUint32(42, offset, true);
    central.push(new Uint8Array(ch.buffer), nm);
    offset += 30 + nm.length + size;
  }
  let cs = 0; for (const c of central) cs += c.length;
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, cs, true); end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: "application/zip" });
}
function batches(list, maxN, maxBytes) {
  const out = []; let cur = [], bytes = 0;
  for (const p of list) {
    if (cur.length && (cur.length >= maxN || bytes + p.size > maxBytes)) { out.push(cur); cur = []; bytes = 0; }
    cur.push(p); bytes += p.size;
  }
  if (cur.length) out.push(cur);
  return out;
}
const sumSize = (l) => l.reduce((s, p) => s + p.size, 0);

/* ---------- chữ trên trang ---------- */
const fmtYmd = (s) => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s || ""); return m ? `${m[3]}/${m[2]}/${m[1]}` : ""; };
function eyebrowText() {
  const c = album.category;
  if (c === "cuoi") return "Album ngày cưới của hai bạn";
  if (c === "prewedding") return "Album Pre-wedding";
  if (c === "gia-dinh") return "Album gia đình";
  if (c === "su-kien") return "Album sự kiện";
  return "Album ảnh";
}
function shootDateText() {
  const d = fmtYmd(album.shootDate); if (d) return d;
  const first = photos.filter((p) => p.taken).sort((a, b) => (a.taken < b.taken ? -1 : 1))[0];
  return first ? fmtYmd(first.taken) : "";
}
const THANKS = {
  couple: { title: "Cảm ơn hai bạn", text: "đã tin tưởng và để chúng mình đồng hành\ntrong ngày trọng đại.\nChúc hai bạn trăm năm hạnh phúc." },
  family: { title: "Cảm ơn gia đình", text: "đã tin tưởng và đồng hành cùng chúng mình.\nChúc gia đình luôn bình an và hạnh phúc." },
  other: { title: "Cảm ơn bạn", text: "đã tin tưởng chúng mình.\nRất mong được gặp lại bạn." },
};
function renderThanks() {
  const c = album.category;
  const t = THANKS[c === "cuoi" || c === "prewedding" ? "couple" : c === "gia-dinh" ? "family" : "other"];
  $("thanks").replaceChildren(...[
    el("div", { class: "h" }, t.title), el("div", { class: "l" }), el("p", {}, t.text),
    BRAND.logoDark ? el("img", { src: BRAND.logoDark, alt: BRAND.name }) : null,
    BRAND.contact ? el("p", { class: "ct" }, BRAND.contact) : null,
  ].filter(Boolean));
  $("thanks").classList.toggle("hidden", !photos.length);
}

/* ---------- chọn ảnh (trái tim) ---------- */
const nSel = () => photos.filter((p) => favs.has(p.id)).length;
function heartBtn(p) {
  const b = el("button", { class: "fav" + (favs.has(p.id) ? " on" : ""), "aria-label": "Chọn ảnh này", html: ICON.heart });
  b.addEventListener("click", (e) => { e.stopPropagation(); toggleFav(p.id); });
  b.dataset.id = p.id;
  return b;
}
function toggleFav(id) {
  if (favs.has(id)) favs.delete(id);
  else {
    favs.add(id);
  }
  saveFavs();
  document.querySelectorAll('.fav[data-id="' + CSS.escape(id) + '"]').forEach((b) => {
    b.classList.toggle("on", favs.has(id));
    b.parentElement.classList.toggle("sel", favs.has(id));
  });
  renderTabs();
  if (view === "fav" && lbIndex < 0) renderGrid();
  if (lbIndex >= 0) syncLbHeart();
}
function renderTabs() {
  const n = nSel();
  $("tabAll").textContent = `Tất cả (${photos.length})`;
  $("tabFav").replaceChildren(el("span", { class: "heart" }, "♥"), ` Đã chọn (${n})`);
  $("tabAll").classList.toggle("on", view === "all");
  $("tabFav").classList.toggle("on", view === "fav");
  const list = view === "fav" ? photos.filter((p) => favs.has(p.id)) : photos;
  $("dlBtn").replaceChildren(el("span", { html: ICON.dl }),
    el("span", { class: "full" }, view === "fav" ? `Tải ${list.length} ảnh đã chọn` : "Tải toàn bộ album"),
    el("span", { class: "short" }, view === "fav" ? `Tải ${list.length} ảnh` : "Tải về"));
  $("dlBtn").disabled = !list.length;
  $("sendBtn").replaceChildren(el("span", { html: ICON.send }), n ? `Gửi studio (${n})` : "Gửi studio");
}
function inGroup(p) { return !group || p.group === group; }
function renderGrid() {
  visible = (view === "fav" ? photos.filter((p) => favs.has(p.id)) : photos).filter(inGroup);
  const main = $("main"); main.textContent = "";
  if (!visible.length) {
    main.append(el("div", { class: "empty" },
      el("h3", {}, view === "fav" ? "Chưa có ảnh nào được chọn" : "Album chưa có ảnh"),
      view === "fav" ? "Bấm vào biểu tượng ♡ trên ảnh để chọn những ảnh bạn thích." : "Studio chưa tải ảnh lên. Vui lòng quay lại sau."));
    return;
  }
  if (album.allowSelect && view === "all") {
    main.append(el("p", { class: "hint" }, `Bấm ♡ trên ảnh để chọn, rồi bấm “Gửi studio”.`));
  }
  // Mỗi thư mục con trên Drive là một nhóm có tiêu đề riêng
  const groups = [];
  for (const p of visible) {
    let g = groups[groups.length - 1];
    if (!g || g.name !== p.group) { g = { name: p.group, items: [] }; groups.push(g); }
    g.items.push(p);
  }
  for (const g of groups) {
    const rows = el("div", { class: "rows" });
    for (const p of g.items) {
      const img = el("img", { src: U(p, "t"), alt: p.name, loading: "lazy", decoding: "async" });
      img.addEventListener("load", () => img.classList.add("ld"));
      imgFallback(img, p, density === "few" ? 1000 : 480);
      const tile = el("figure", { class: "tile" + (favs.has(p.id) ? " sel" : ""), tabindex: "0", onclick: () => openLb(visible.indexOf(p)) }, el("i"), img, album.allowSelect ? heartBtn(p) : null);
      tile.style.setProperty("--r", (p.w && p.h ? p.w / p.h : 1.5).toFixed(4));
      tile.addEventListener("keydown", (e) => { if (e.key === "Enter") openLb(visible.indexOf(p)); });
      rows.append(tile);
    }
    const head = g.name && groups.length > 1 ? el("div", { class: "ghead" }, el("h2", {}, g.name), el("span", {}, `${g.items.length} ảnh`)) : null;
    main.append(el("section", { class: "group" }, head, rows));
  }
}
/**
 * Album không chia thư mục con nhưng chụp bằng 2 máy trở lên: tự chia thành "Máy 1", "Máy 2"…
 * theo tên máy ảnh trong thông tin ảnh (máy nhiều ảnh hơn là Máy 1). Có thư mục con thì giữ cách chia theo thư mục.
 */
function splitByCamera() {
  if (photos.some((p) => p.group)) return;
  const count = new Map();
  for (const p of photos) if (p.cam) count.set(p.cam, (count.get(p.cam) || 0) + 1);
  if (count.size < 2) return;
  const order = [...count.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  const label = new Map(order.map((k, i) => [k, "Máy " + (i + 1)]));
  for (const p of photos) p.group = label.get(p.cam) || "Ảnh khác";
  const rank = (g) => (g === "Ảnh khác" ? 999 : Number(g.slice(4)));
  const coll = new Intl.Collator("vi", { numeric: true, sensitivity: "base" });
  photos.sort((a, b) => rank(a.group) - rank(b.group) || coll.compare(a.name, b.name));
}
function renderGroups() {
  const names = [...new Set(photos.map((p) => p.group))].filter(Boolean);
  if (names.length < 2) return;
  const box = $("groups");
  const btn = (label, v) => el("button", { class: v === group ? "on" : "", onclick: () => { group = v; renderGroups(); renderGrid(); } }, label);
  box.replaceChildren(btn("Tất cả", ""), ...names.map((n) => btn(n, n)));
  box.classList.remove("hidden");
}
function applyDensity() {
  document.body.classList.toggle("d-few", density === "few"); document.body.classList.toggle("d-many", density !== "few");
  $("segMany").classList.toggle("on", density !== "few"); $("segFew").classList.toggle("on", density === "few");
  $("segMany").setAttribute("aria-pressed", density !== "few"); $("segFew").setAttribute("aria-pressed", density === "few");
}
function setDensity(d) {
  if (d === density) return; density = d;
  try { localStorage.setItem("density", d); } catch (e) {}
  applyDensity(); renderGrid();
}
function setView(v) {
  view = v; renderTabs(); renderGrid();
  const tb = $("toolbar"); if (tb.getBoundingClientRect().top <= 0) window.scrollTo({ top: tb.offsetTop });
}

/* ---------- xem ảnh lớn ---------- */
function syncLbHeart() { const p = visible[lbIndex]; const b = $("lbHeart"); if (b && p) b.classList.toggle("on", favs.has(p.id)); }
let stripFor = null, slide = false, playing = false, slideMs = 4000, slideTimer = 0, scrubTimer = 0;
const SPEEDS = [2000, 4000, 6000];
function buildStrip() {
  const s = $("lbStrip"); s.textContent = ""; stripFor = visible;
  visible.forEach((q, idx) => {
    const b = el("button", { class: "th", "aria-label": "Ảnh " + (idx + 1), onclick: () => openLb(idx) });
    const img = el("img", { alt: "", loading: "lazy", decoding: "async", src: U(q, "th") });
    imgFallback(img, q, 160);
    b.append(img); s.append(b);
  });
}
function markStrip() {
  const s = $("lbStrip"); const old = s.querySelector(".th.on"); if (old) old.classList.remove("on");
  const cur = s.children[lbIndex]; if (!cur) return;
  cur.classList.add("on");
  s.scrollTo({ left: cur.offsetLeft - (s.clientWidth - cur.offsetWidth) / 2, behavior: old ? "smooth" : "auto" });
}
/* trình chiếu */
function scheduleNext() {
  clearTimeout(slideTimer);
  const pr = $("lbProg"); pr.style.transition = "none"; pr.style.width = "0";
  if (!playing) return;
  void pr.offsetWidth; pr.style.transition = `width ${slideMs}ms linear`; pr.style.width = "100%";
  slideTimer = setTimeout(() => { if (playing && lbIndex >= 0) openLb((lbIndex + 1) % visible.length); }, slideMs);
}
function renderSlideUI() {
  $("lb").classList.toggle("slide", slide);
  $("lbSlide").classList.toggle("hidden", !slide);
  $("slPlay").innerHTML = playing ? ICON.pause : ICON.play; $("slPlay").setAttribute("aria-label", playing ? "Tạm dừng" : "Phát tiếp");
  $("slSpeed").textContent = "Tốc độ: " + slideMs / 1000 + " giây";
}
function startSlide() { if (visible.length < 2) return; slide = true; playing = true; renderSlideUI(); scheduleNext(); }
function stopSlide() { slide = false; playing = false; clearTimeout(slideTimer); if ($("lbProg")) { $("lbProg").style.transition = "none"; $("lbProg").style.width = "0"; } renderSlideUI(); if (lbIndex >= 0) markStrip(); }
function togglePlay() { playing = !playing; renderSlideUI(); scheduleNext(); }
function cycleSpeed() { slideMs = SPEEDS[(SPEEDS.indexOf(slideMs) + 1) % SPEEDS.length]; renderSlideUI(); scheduleNext(); }

function openLb(i) {
  if (i < 0 || i >= visible.length) return;
  const wasOpen = lbIndex >= 0;
  lbIndex = i; const p = visible[i];
  if (stripFor !== visible) buildStrip();
  const pos = i + 1 + " / " + visible.length;
  $("lbName").textContent = p.name; $("lbCnt").textContent = pos;
  const rg = $("lbRange"); rg.max = visible.length; rg.value = i + 1; $("lbRangeTxt").textContent = pos;
  const img = $("lbImg"); zReset(true); img.alt = p.name; img.src = U(p, "t");
  const big = new Image();
  big.onload = big.onerror = () => { if (visible[lbIndex] !== p) return; if (big.naturalWidth && Z.full !== p) img.src = big.src; zApply(); scheduleNext(); };
  big.src = U(p, "m");
  const b = $("lbBtns"); b.textContent = "";
  b.append(
    visible.length > 1 ? el("button", { class: "ib", "aria-label": "Trình chiếu", title: "Trình chiếu", html: ICON.play, onclick: () => { if (slide) stopSlide(); else startSlide(); } }) : null,
    el("button", { class: "ib", "aria-label": "Chia sẻ album", title: "Chia sẻ", html: ICON.share, onclick: shareAlbum }),
    album.allowSelect ? el("button", { class: "ib" + (favs.has(p.id) ? " on" : ""), id: "lbHeart", "aria-label": "Chọn ảnh này", title: "Chọn ảnh", html: ICON.heart, onclick: () => toggleFav(p.id) }) : null,
    album.allowDownload ? el("button", { class: "ib", "aria-label": "Tải ảnh gốc", title: "Tải ảnh gốc", html: ICON.dl, onclick: () => (canShareFiles() ? startShare([p], "o") : downloadOne(p)) }) : null,
    el("button", { class: "ib", "aria-label": "Đóng", html: ICON.x, onclick: () => closeLb() }));
  $("lb").classList.add("show"); document.body.style.overflow = "hidden";
  if (!wasOpen) history.pushState({ lb: 1 }, "");
  markStrip(); zHint();
  for (const q of [visible[i + 1], visible[i - 1]]) if (q) new Image().src = U(q, "m");
}
function closeLb(fromHistory) {
  if (lbIndex < 0) return;
  stopSlide(); clearTimeout(scrubTimer); zReset(true);
  $("lb").classList.remove("show"); document.body.style.overflow = ""; lbIndex = -1; stripFor = null; $("lbStrip").textContent = ""; $("lbImg").removeAttribute("src");
  if (!fromHistory && history.state && history.state.lb) history.back();
  if (view === "fav") renderGrid();
}
// Nút "quay lại" của điện thoại đóng ảnh lớn thay vì rời trang
window.addEventListener("popstate", () => closeLb(true));
function stepLb(d) { if (lbIndex >= 0 && visible.length > 1) openLb((lbIndex + d + visible.length) % visible.length); }
document.addEventListener("keydown", (e) => {
  if (lbIndex < 0) return;
  if (e.key === "Escape") { closeLb(); return; }
  if (e.target && e.target.id === "lbRange") return; // thanh trượt tự xử lý phím mũi tên
  if (e.key === "ArrowLeft") stepLb(-1); else if (e.key === "ArrowRight") stepLb(1);
  else if (e.key === "+" || e.key === "=") zoomBy(1.5);
  else if (e.key === "-" || e.key === "_") zoomBy(1 / 1.5);
  else if (e.key === "0") zReset();
});
let tx = null;
let multi = false; // đang dùng 2 ngón (chụm/giãn) thì không được tính là vuốt chuyển ảnh
$("stage").addEventListener("touchstart", (e) => { if (e.touches.length > 1) multi = true; tx = e.touches[0].clientX; }, { passive: true });
$("stage").addEventListener("touchend", (e) => {
  const wasMulti = multi; if (e.touches.length === 0) multi = false;
  if (tx == null) return; const dx = e.changedTouches[0].clientX - tx;
  if (e.touches.length === 0) tx = null;
  if (wasMulti || Z.s > 1.001) return; // đang phóng to: kéo ảnh, không chuyển ảnh
  if (Math.abs(dx) > 60) stepLb(dx < 0 ? 1 : -1);
});
$("stage").addEventListener("click", (e) => { if (e.target === $("stage")) closeLb(); });
$("lbRange").addEventListener("input", (e) => {
  const v = +e.target.value, pos = v + " / " + visible.length;
  $("lbRangeTxt").textContent = pos; $("lbCnt").textContent = pos;
  clearTimeout(scrubTimer); scrubTimer = setTimeout(() => openLb(v - 1), 150); // chờ người dùng dừng tay rồi mới tải ảnh
});
$("slPlay").onclick = togglePlay; $("slSpeed").onclick = cycleSpeed; $("slStop").onclick = stopSlide;
$("slPrev").onclick = () => stepLb(-1); $("slNext").onclick = () => stepLb(1);
$("slPrev").innerHTML = ICON.left; $("slNext").innerHTML = ICON.right;

/* ---------- phóng to / thu nhỏ ảnh ---------- */
const Z = { s: 1, x: 0, y: 0, max: 5, full: null, loading: null };
let zAnimT = 0, zHinted = false, zHintT = 0;
function zFit() {
  const im = $("lbImg"), bw = im.offsetWidth, bh = im.offsetHeight, nw = im.naturalWidth, nh = im.naturalHeight;
  if (!nw || !nh || !bw || !bh) return { bw, bh, fw: bw, fh: bh };
  const r = nw / nh; return r > bw / bh ? { bw, bh, fw: bw, fh: bw / r } : { bw, bh, fw: bh * r, fh: bh };
}
function zApply(anim) {
  const im = $("lbImg"); if (!im) return;
  Z.s = Math.min(Z.max, Math.max(1, Z.s));
  const g = zFit(), mx = Math.max(0, (g.fw * Z.s - g.bw) / 2), my = Math.max(0, (g.fh * Z.s - g.bh) / 2);
  if (Z.s <= 1.001) { Z.s = 1; Z.x = Z.y = 0; } else { Z.x = Math.min(mx, Math.max(-mx, Z.x)); Z.y = Math.min(my, Math.max(-my, Z.y)); }
  clearTimeout(zAnimT);
  im.style.transition = anim ? "transform .18s ease" : "none";
  if (anim) zAnimT = setTimeout(() => { im.style.transition = "none"; }, 220);
  im.style.transform = Z.s === 1 ? "" : `translate(${Z.x}px,${Z.y}px) scale(${Z.s})`;
  im.classList.toggle("zoomed", Z.s > 1);
  $("zPct").textContent = Math.round(Z.s * 100) + "%";
  $("zOut").disabled = Z.s <= 1; $("zIn").disabled = Z.s >= Z.max;
  if (Z.s > 1 && playing) { playing = false; renderSlideUI(); scheduleNext(); } // đang phóng to thì tạm dừng trình chiếu
  if (Z.s > 1.4) zLoadFull();
}
function zReset(instant) { Z.s = 1; Z.x = Z.y = 0; Z.full = null; zApply(!instant); }
function zoomAt(ns, cx, cy, anim) {
  ns = Math.min(Z.max, Math.max(1, ns));
  const im = $("lbImg"), r = im.getBoundingClientRect();
  const px = cx - (r.left + r.width / 2 - Z.x), py = cy - (r.top + r.height / 2 - Z.y);
  const ux = (px - Z.x) / Z.s, uy = (py - Z.y) / Z.s;
  Z.x = px - ux * ns; Z.y = py - uy * ns; Z.s = ns; zApply(anim);
}
function zoomBy(f) { const r = $("stage").getBoundingClientRect(); zoomAt(Z.s * f, r.left + r.width / 2, r.top + r.height / 2, true); }
function zLoadFull() { // phóng to nhiều thì mới tải ảnh gốc để nét
  const p = visible[lbIndex]; if (!p || Z.full === p || Z.loading === p) return;
  Z.loading = p; const o = new Image();
  o.onload = () => { if (Z.loading === p) Z.loading = null; if (visible[lbIndex] !== p || !o.naturalWidth) return; Z.full = p; $("lbImg").src = o.src; };
  o.onerror = () => { if (Z.loading === p) Z.loading = null; Z.full = p; }; // ảnh gốc không mở được thì giữ ảnh đang xem
  o.src = U(p, "o");
}
function zHint() {
  if (zHinted) return; zHinted = true;
  const h = $("zoomHint"); h.textContent = coarse() ? "Chụm 2 ngón hoặc chạm đúp để phóng to" : "Cuộn chuột hoặc nhấp đúp để phóng to";
  h.classList.add("show"); zHintT = setTimeout(() => h.classList.remove("show"), 3200);
}
$("zIn").onclick = () => zoomBy(1.5); $("zOut").onclick = () => zoomBy(1 / 1.5); $("zPct").onclick = () => zReset();
$("stage").addEventListener("wheel", (e) => {
  if (lbIndex < 0) return; e.preventDefault();
  zoomAt(Z.s * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)), e.clientX, e.clientY, false);
}, { passive: false });
(function () {
  const im = $("lbImg"), pts = new Map(); let lastTap = null, moved = 0, pinch = null;
  const mid = () => { const a = [...pts.values()]; return { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2, d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1 }; };
  im.addEventListener("pointerdown", (e) => {
    if (lbIndex < 0) return; clearTimeout(zHintT); $("zoomHint").classList.remove("show");
    try { im.setPointerCapture(e.pointerId); } catch (_) {}
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0;
    if (pts.size === 2) pinch = mid();
    if (Z.s > 1) im.classList.add("panning");
  });
  im.addEventListener("pointermove", (e) => {
    const q = pts.get(e.pointerId); if (!q) return;
    const dx = e.clientX - q.x, dy = e.clientY - q.y; q.x = e.clientX; q.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
    if (pts.size >= 2 && pinch) {
      const m = mid(), ns = Z.s * (m.d / pinch.d);
      const px = m.x - pinch.x, py = m.y - pinch.y;
      zoomAt(ns, pinch.x, pinch.y, false); Z.x += px; Z.y += py; zApply(false); pinch = m;
    } else if (pts.size === 1 && Z.s > 1) { Z.x += dx; Z.y += dy; zApply(false); }
  });
  const up = (e) => {
    if (!pts.has(e.pointerId)) return;
    const wasPinch = pts.size >= 2; pts.delete(e.pointerId); im.classList.remove("panning"); pinch = pts.size >= 2 ? mid() : null;
    if (wasPinch) { lastTap = null; return; }
    if (e.type !== "pointerup" || moved > 10) { lastTap = null; return; }
    const now = Date.now(); // chạm đúp / nhấp đúp: phóng to tại điểm chạm, chạm đúp lần nữa để về cỡ vừa khung
    if (lastTap && now - lastTap.t < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 40) {
      lastTap = null; if (Z.s > 1.001) zReset(); else zoomAt(2.5, e.clientX, e.clientY, true);
    } else lastTap = { t: now, x: e.clientX, y: e.clientY };
  };
  im.addEventListener("pointerup", up); im.addEventListener("pointercancel", up);
  im.addEventListener("dragstart", (e) => e.preventDefault());
})();

/* ---------- hộp thoại ---------- */
let cancelled = false;
function openModal(nodes) { $("box").className = "box"; $("modal").classList.remove("blur"); $("box").replaceChildren(...nodes.filter(Boolean)); $("modal").classList.add("show"); }
function closeModal() { cancelled = true; $("modal").classList.remove("show", "blur"); $("box").className = "box"; }
// Bảng "Lưu ý về dữ liệu" phải bấm "Tôi đã hiểu" mới đóng
$("modal").addEventListener("click", (e) => { if (e.target === $("modal") && !$("box").classList.contains("notice")) closeModal(); });
const closeBtn = (t = "Đóng") => el("button", { class: "btn", onclick: closeModal }, t);

/* ---------- chia sẻ album ---------- */
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch (e) {}
  try { const ta = el("textarea", { style: "position:fixed;left:-999px;top:0;opacity:0" }); ta.value = t; document.body.append(ta); ta.select(); const ok = document.execCommand("copy"); ta.remove(); return ok; } catch (e) { return false; }
}
function shareAlbum() {
  // Luôn dùng link dạng /xem-anh/MTK-XXXXXX/: khi gửi qua Messenger, Zalo sẽ hiện tên album và ảnh bìa
  const url = location.origin + "/xem-anh/" + encodeURIComponent(album.code) + "/";
  const inp = el("input", { class: "inp", readonly: "", value: url, "aria-label": "Liên kết album", onfocus: (e) => e.target.select() });
  const rows = [el("button", { class: "opt", onclick: async () => {
    if (await copyText(url)) { closeModal(); toast("Đã sao chép liên kết"); } else { inp.focus(); inp.select(); toast("Hãy giữ vào ô liên kết rồi chọn Sao chép", true); }
  } }, el("b", {}, "Sao chép liên kết"), el("small", {}, "Dán vào tin nhắn Zalo, Messenger…"))];
  if (navigator.share && coarse()) rows.push(el("button", { class: "opt", onclick: async () => {
    try { await navigator.share({ title: album ? album.title : "", url }); closeModal(); } catch (e) {}
  } }, el("b", {}, "Chia sẻ qua ứng dụng…"), el("small", {}, "Mở bảng chia sẻ của điện thoại")));
  openModal([el("h3", {}, "Chia sẻ album này"), el("p", {}, "Người nhận mở link là xem và tải được ảnh. Link hết hạn cùng lúc với album."), inp,
    el("div", { class: "stack", style: "margin-top:12px" }, ...rows), el("div", { class: "row" }, closeBtn())]);
}

/* ---------- gửi studio ---------- */
function sendToStudio() {
  const list = photos.filter((p) => favs.has(p.id));
  if (!list.length) {
    openModal([el("h3", {}, "Chưa chọn ảnh nào"), el("p", {}, `Bấm ♡ trên những ảnh bạn thích, rồi bấm “Gửi studio” để studio bắt đầu chỉnh sửa.`), el("div", { class: "row" }, closeBtn())]);
    return;
  }
  const last = album.lastSelection;
  const note = el("textarea", { class: "inp", maxlength: "2000", placeholder: "Lời nhắn cho studio (không bắt buộc). Ví dụ: tấm 0123 làm mịn da giúp mình" });
  const status = el("div", { class: "status" });
  const send = el("button", { class: "btn primary", onclick: async () => {
    send.disabled = true; status.textContent = "Đang gửi…";
    try {
      const res = await fetch(`${API}/api/public/album/${encodeURIComponent(album.code)}/chon`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ files: list.map((p) => p.name), note: note.value, pin: ALBUM_PIN }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Chưa gửi được, bạn thử lại nhé.");
      album.lastSelection = { files: list.map((p) => p.name), at: new Date().toISOString() };
      openModal([el("h3", {}, "Đã gửi cho studio ✓"), el("p", {}, `Studio đã nhận ${list.length} ảnh bạn chọn. Muốn đổi ảnh, bạn chọn lại rồi bấm “Gửi studio” lần nữa nhé.`), el("div", { class: "row" }, closeBtn("Xong"))]);
    } catch (e) { send.disabled = false; status.textContent = e.message; }
  } }, el("span", { html: ICON.send }), `Gửi ${list.length} ảnh`);
  openModal([
    el("h3", {}, `Gửi ${list.length} ảnh đã chọn`),
    el("p", {}, "Studio sẽ nhận danh sách và bắt đầu chỉnh sửa." + (last ? ` Bạn đã gửi ${last.files.length} ảnh lúc ${new Date(last.at).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" })}; gửi lại sẽ thay bằng danh sách mới.` : "")),
    note, el("div", { class: "row" }, closeBtn("Chọn thêm"), send), status,
  ]);
}

/* ---------- tải ảnh ---------- */
function startDownload() {
  const list = view === "fav" ? photos.filter((p) => favs.has(p.id)) : photos.filter(inGroup);
  if (!list.length) return;
  let q = "o";
  const info = el("p", {});
  const setInfo = () => { info.textContent = q === "o" ? `${list.length} ảnh · ${fmtSize(sumSize(list))} · chất lượng gốc` : `${list.length} ảnh · bản nhẹ 2048px, tải nhanh, đăng Facebook/Zalo vẫn nét`; };
  const qb = (v, label) => { const b = el("button", { class: v === q ? "on" : "", onclick: () => { q = v; qbox.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); setInfo(); } }, label); return b; };
  const qbox = el("div", { class: "q" }, qb("o", "Ảnh gốc"), qb("s", "Bản nhẹ đăng MXH"));
  setInfo();
  const opts = [];
  if (canShareFiles()) opts.push(el("button", { class: "opt", onclick: () => startShare(list, q) }, el("b", {}, "Lưu vào thư viện ảnh trên điện thoại"), el("small", {}, "Khuyên dùng trên iPhone/Android. Ảnh hiện ngay trong Thư viện như vừa chụp xong.")));
  opts.push(el("button", { class: "opt", onclick: () => startZip(list, q) }, el("b", {}, "Tải file ZIP về máy"), el("small", {}, "Phù hợp máy tính. Ảnh không bị nén lại.")));
  const title = view === "fav" ? `Tải ${list.length} ảnh đã chọn` : group ? `Tải nhóm ${group}` : "Tải toàn bộ album";
  openModal([el("h3", {}, title), qbox, info, el("div", { class: "stack" }, ...opts), el("div", { class: "row" }, closeBtn("Để sau"))]);
}

async function fetchFile(p, onBytes, q = "o") {
  let last;
  for (let i = 0; i < 3; i++) {
    try {
      if (q === "s") {
        const r = await fetch(U(p, "s"));
        if (r.ok) { const b = await r.blob(); if (b.size > 8000 && /^image\//.test(b.type)) { onBytes(p.size); return b; } }
      }
      const r = await fetch(U(p, "o"));
      if (!r.ok) throw new Error("HTTP " + r.status);
      if (!r.body || !r.body.getReader) { const b = await r.blob(); onBytes(b.size); return b; }
      const reader = r.body.getReader(), chunks = [];
      for (;;) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); onBytes(value.length); if (cancelled) throw new Error("cancelled"); }
      return new Blob(chunks, { type: p.type });
    } catch (e) {
      if (cancelled) throw e;
      last = e; await sleep(800 * (i + 1));
    }
  }
  throw last;
}
const outName = (p, q) => (q === "s" ? p.name.replace(/\.[^.]+$/, "") + "_mxh.jpg" : p.name);

async function downloadOne(p) {
  toast("Đang tải ảnh gốc…");
  try {
    const blob = await fetchFile(p, () => {});
    const url = URL.createObjectURL(blob);
    const a = el("a", { href: url, download: p.name });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (e) { toast("Chưa tải được ảnh. Bạn kiểm tra mạng rồi thử lại nhé.", true); }
}

/* Ảnh lưu vào thư viện điện thoại: ghi "ngày chụp" = lúc vừa lưu về, để ảnh nằm đầu Thư viện
   thay vì chèn lẫn vào ngày chụp cũ. Chỉ ghi đè chữ ngày giờ (EXIF/XMP), không đụng điểm ảnh. */
const pad2 = (n) => String(n).padStart(2, "0");
function patchExifDates(b, t, end, exif, offStr) {
  const ii = b[t] === 0x49 && b[t + 1] === 0x49, mm = b[t] === 0x4d && b[t + 1] === 0x4d;
  if (!ii && !mm) return false;
  const dv = new DataView(b.buffer, b.byteOffset, b.length);
  const u16 = (o) => dv.getUint16(o, ii), u32 = (o) => dv.getUint32(o, ii);
  let changed = false;
  const write = (abs, str, count) => {
    if (abs < t || abs + count > end) return;
    for (let i = 0; i < count - 1; i++) b[abs + i] = str.charCodeAt(i);
    b[abs + count - 1] = 0; changed = true;
  };
  const walk = (ifdOff, depth) => {
    let o = t + ifdOff; if (o + 2 > end) return;
    const n = u16(o); o += 2;
    for (let i = 0; i < n; i++, o += 12) {
      if (o + 12 > end) return;
      const tag = u16(o), type = u16(o + 2), count = u32(o + 4);
      if (tag === 0x8769 && depth === 0) walk(u32(o + 8), 1);
      else if (type === 2 && count === 20 && (tag === 0x0132 || tag === 0x9003 || tag === 0x9004)) write(t + u32(o + 8), exif, 20);
      else if (type === 2 && count === 7 && (tag === 0x9010 || tag === 0x9011 || tag === 0x9012)) write(t + u32(o + 8), offStr, 7);
    }
  };
  walk(u32(t + 4), 0);
  return changed;
}
function patchXmpDates(b, a, e, iso) {
  let s = ""; for (let i = a; i < e; i++) s += String.fromCharCode(b[i]);
  let any = false;
  const out = s.replace(/((?:xmp:CreateDate|xmp:ModifyDate|xmp:MetadataDate|photoshop:DateCreated|exif:DateTimeOriginal|exif:DateTimeDigitized|tiff:DateTime)(?:\s*=\s*["']|\s*>\s*))(\d{4}-\d\d-\d\d(?:T\d\d:\d\d(?::\d\d)?)?)/g,
    (all, pre, val) => { any = true; return pre + iso.slice(0, val.length); });
  if (!any) return false;
  for (let i = 0; i < out.length; i++) b[a + i] = out.charCodeAt(i);
  return true;
}
function patchJpegDates(b, when) {
  if (b[0] !== 0xff || b[1] !== 0xd8) return false;
  const exif = `${when.getFullYear()}:${pad2(when.getMonth() + 1)}:${pad2(when.getDate())} ${pad2(when.getHours())}:${pad2(when.getMinutes())}:${pad2(when.getSeconds())}`;
  const iso = exif.replace(":", "-").replace(":", "-").replace(" ", "T");
  const tz = -when.getTimezoneOffset(), offStr = (tz < 0 ? "-" : "+") + pad2(Math.floor(Math.abs(tz) / 60)) + ":" + pad2(Math.abs(tz) % 60);
  let changed = false, p = 2;
  while (p + 4 <= b.length && b[p] === 0xff) {
    const m = b[p + 1];
    if (m === 0xff) { p++; continue; }
    if (m === 0xda || m === 0xd9) break;
    if (m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { p += 2; continue; }
    const len = (b[p + 2] << 8) | b[p + 3], s = p + 4, e = p + 2 + len;
    if (len < 2 || e > b.length) break;
    if (m === 0xe1) {
      if (b[s] === 0x45 && b[s + 1] === 0x78 && b[s + 2] === 0x69 && b[s + 3] === 0x66 && b[s + 4] === 0 && b[s + 5] === 0) { if (patchExifDates(b, s + 6, e, exif, offStr)) changed = true; }
      else if (b[s] === 0x68 && b[s + 1] === 0x74 && b[s + 2] === 0x74 && b[s + 3] === 0x70 && len > 30) { if (patchXmpDates(b, s, e, iso)) changed = true; }
    }
    p = e;
  }
  return changed;
}
async function restampPhoto(blob, when) {
  if (blob.type !== "image/jpeg") return blob;
  try {
    const HEAD = Math.min(blob.size, 1048576);
    const head = new Uint8Array(await blob.slice(0, HEAD).arrayBuffer());
    if (!patchJpegDates(head, when)) return blob;
    return new Blob([head, blob.slice(HEAD)], { type: blob.type });
  } catch (e) { return blob; }
}

// Lưu vào thư viện ảnh: bước 1 chuẩn bị file, bước 2 bấm nút để mở khung chia sẻ (trình duyệt bắt buộc phải có thao tác bấm)
async function startShare(list, q = "o") {
  cancelled = false;
  const parts = q === "s" ? batches(list, 25, Infinity) : batches(list, 25, 220 * 1048576), baseTime = Date.now();
  let idx = 0;
  const prepare = async () => {
    const part = parts[idx], size = sumSize(part) || 1;
    const bar = el("i"), status = el("div", { class: "status" }, "Đang chuẩn bị…");
    openModal([el("h3", {}, parts.length > 1 ? `Chuẩn bị nhóm ${idx + 1}/${parts.length}` : "Đang chuẩn bị ảnh"), el("p", {}, `${part.length} ảnh${q === "o" ? " · " + fmtSize(size) : " · bản nhẹ"}`), el("div", { class: "bar" }, bar), status]);
    let got = 0; const files = [];
    try {
      for (let i = 0; i < part.length; i++) {
        status.textContent = `Ảnh ${i + 1}/${part.length}`;
        const blob = await fetchFile(part[i], (n) => { got += n; bar.style.width = Math.min(100, (got / size) * 100) + "%"; }, q);
        const k = parts.slice(0, idx).reduce((s, x) => s + x.length, 0) + i, when = new Date(baseTime - (list.length - 1 - k) * 1000);
        files.push(new File([await restampPhoto(blob, when)], outName(part[i], q), { type: blob.type || part[i].type, lastModified: when.getTime() }));
      }
    } catch (e) { if (!cancelled) openModal([el("h3", {}, "Không tải được ảnh"), el("p", {}, "Kiểm tra kết nối mạng rồi thử lại. Bạn cũng có thể chọn “Tải file ZIP”."), el("div", { class: "row" }, closeBtn())]); return; }
    ready(files);
  };
  const ready = (files) => {
    const label = `${files.length} ảnh`;
    const status = el("div", { class: "status" });
    const save = el("button", { class: "btn primary", onclick: () => {
      navigator.share({ files }).then(done, (err) => { if (err && err.name === "AbortError") status.textContent = "Bạn chưa lưu. Bấm lại nút để thử lần nữa."; else fail(err); });
    } }, el("span", { html: ICON.dl }), `Lưu ${label} vào máy`);
    openModal([el("h3", {}, `${label} đã sẵn sàng`), el("p", {}, "Bấm nút bên dưới, rồi chọn “Lưu " + files.length + " hình ảnh” (iPhone) hoặc “Lưu vào Thư viện” để ảnh vào thư viện của bạn."), el("div", { class: "row", style: "justify-content:stretch" }, save, closeBtn()), status]);
  };
  const done = () => {
    const more = idx + 1 < parts.length;
    openModal([el("h3", {}, "Đã lưu ảnh"), el("p", {}, "Ảnh đã vào máy của bạn." + (more ? ` Còn ${parts.length - idx - 1} nhóm nữa.` : "")),
      el("div", { class: "row" }, more ? el("button", { class: "btn primary", onclick: () => { idx++; prepare(); } }, `Chuẩn bị nhóm ${idx + 2}/${parts.length}`) : null, closeBtn(more ? "Để sau" : "Xong"))]);
  };
  const fail = (err) => openModal([el("h3", {}, "Máy không cho lưu trực tiếp"), el("p", {}, "Bạn thử chọn “Tải file ZIP” thay thế. (" + ((err && err.message) || "lỗi không rõ") + ")"), el("div", { class: "row" }, el("button", { class: "btn primary", onclick: () => startZip(list, q) }, "Tải file ZIP"), closeBtn())]);
  prepare();
}

// ZIP chia phần ≤ 400 MB cho đỡ nặng máy
function startZip(list, q = "o") {
  cancelled = false;
  const parts = q === "s" ? batches(list, 300, Infinity) : batches(list, 400, 400 * 1048576), base = slug(album.title) + (q === "s" ? "-mxh" : "");
  const rows = parts.map((part, i) => {
    const btn = el("button", { class: "btn sm primary" }, "Tải");
    const bar = el("div", { class: "bar hidden", style: "margin-top:8px" }, el("i"));
    const st = el("small", {}, q === "o" ? `${part.length} ảnh · ${fmtSize(sumSize(part))}` : `${part.length} ảnh · bản nhẹ`);
    btn.onclick = async () => {
      cancelled = false;
      btn.disabled = true; bar.classList.remove("hidden"); const fill = bar.firstChild; let got = 0; const total = sumSize(part) || 1;
      try {
        const files = []; const used = new Set();
        for (let k = 0; k < part.length; k++) {
          st.textContent = `Đang lấy ảnh ${k + 1}/${part.length}…`;
          const blob = await fetchFile(part[k], (n) => { got += n; fill.style.width = Math.min(100, (got / total) * 100) + "%"; }, q);
          const bytes = new Uint8Array(await blob.arrayBuffer());
          const nm0 = outName(part[k], q);
          let name = nm0, c = 2; const dot = nm0.lastIndexOf(".");
          while (used.has(name.toLowerCase())) { name = dot > 0 ? nm0.slice(0, dot) + ` (${c})` + nm0.slice(dot) : nm0 + ` (${c})`; c++; }
          used.add(name.toLowerCase()); files.push({ name, bytes });
        }
        st.textContent = "Đang đóng gói…";
        const url = URL.createObjectURL(makeZip(files));
        const a = el("a", { href: url, download: base + (parts.length > 1 ? `-phan-${i + 1}` : "") + ".zip" });
        document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
        st.textContent = "Đã tải xong ✓"; btn.textContent = "Tải lại"; btn.disabled = false;
      } catch (e) { if (!cancelled) { st.textContent = "Lỗi: " + e.message; btn.disabled = false; } }
    };
    return el("div", {}, el("div", { class: "part" }, el("div", {}, el("b", {}, parts.length > 1 ? `Phần ${i + 1}/${parts.length}` : "File ZIP"), st), btn), bar);
  });
  openModal([el("h3", {}, "Tải file ZIP"), el("p", {}, parts.length > 1 ? "Album lớn nên được chia thành nhiều phần để máy không bị nặng. Bấm tải từng phần." : "Bấm để tải. Vui lòng giữ trang này mở cho đến khi xong."),
    el("div", { class: "stack" }, ...rows), el("div", { class: "row" }, closeBtn())]);
}

/* ---------- lần đầu mở album: hướng dẫn ngắn ---------- */
// Lưu ý về dữ liệu: hiện mỗi lần mở link (mỗi phiên xem). Số ngày lấy theo album trong MTK Manager.
function showWelcome() {
  const key = "mtk-note:" + album.code;
  try { if (sessionStorage.getItem(key)) return; } catch (e) {}
  const days = Number(album.keepDays) > 0 ? Number(album.keepDays) : 60;
  const brand = (BRAND.name || "MTK Fotography").toLocaleUpperCase("vi-VN");
  const esc = (t) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const items = [
    `File ảnh hoàn thiện được lưu trữ trên link trong thời gian <b>${days} ngày</b>.`,
    "File source gốc của video được Studio lưu trữ trên hệ thống trong thời gian 30 ngày.",
    "Trong thời gian này, quý khách vui lòng tải toàn bộ dữ liệu về thiết bị cá nhân và liên hệ Studio để nhận source gốc video nếu có nhu cầu.",
    `Sau thời hạn <b>${days} ngày</b>, Studio có quyền xóa dữ liệu lưu trữ và không chịu trách nhiệm đối với việc mất mát, hư hỏng hoặc không thể khôi phục dữ liệu.`,
    `${esc(brand)} khuyến nghị quý khách nên sao lưu dữ liệu vào ít nhất 02 nơi lưu trữ khác nhau để đảm bảo an toàn lâu dài.`,
  ].map((h) => el("li", { html: h }));
  const ok = el("button", { class: "ok", onclick: () => { try { sessionStorage.setItem(key, "1"); } catch (e) {} closeModal(); } }, "Tôi đã hiểu");
  openModal([el("h3", {}, "Lưu ý về dữ liệu"), el("p", { class: "sub" }, "Anh chị vui lòng đọc trước khi xem album"), el("ul", {}, ...items), ok]);
  $("box").classList.add("notice"); $("modal").classList.add("blur");
  setTimeout(() => ok.focus(), 50);
}

/* ---------- mở trong Messenger, Zalo…: gợi ý mở bằng trình duyệt để xem toàn màn hình ---------- */
function inAppHint() {
  const ua = navigator.userAgent || "";
  if (!/FBAN|FBAV|FB_IAB|FBIOS|Messenger|Instagram|Zalo|\bLine\//i.test(ua)) return;
  try { if (localStorage.getItem("mtk-iab-hide")) return; } catch (e) {}
  const ios = /iPhone|iPad|iPod/i.test(ua), android = /Android/i.test(ua);
  if (!ios && !android) return;
  const page = location.origin + location.pathname + location.search;
  const href = ios
    ? "x-safari-" + page // iOS 17 trở lên: mở thẳng Safari
    : "intent://" + page.replace(/^https?:\/\//, "") + "#Intent;scheme=https;S.browser_fallback_url=" + encodeURIComponent(page) + ";end";
  // Messenger/Facebook chặn link mở thẳng Safari. Bấm nút: thử mở, nếu ~1,2 giây sau trang vẫn còn
  // (không chuyển được) thì hiện bảng hướng dẫn kèm nút sao chép link.
  const go = el("a", { class: "go", href }, ios ? "Cách mở Safari" : "Mở trình duyệt");
  go.addEventListener("click", () => {
    let left = false;
    const gone = () => { left = true; };
    document.addEventListener("visibilitychange", gone, { once: true });
    window.addEventListener("pagehide", gone, { once: true });
    setTimeout(() => { if (!left && document.visibilityState === "visible") openGuide(ios, page); }, 1200);
  });
  const bar = el("div", { class: "iab", role: "note" },
    el("p", {}, el("b", {}, "Xem toàn màn hình, nét hơn: "), ios ? "mở album bằng Safari." : "mở album bằng trình duyệt."),
    go,
    el("button", { class: "x", "aria-label": "Đóng gợi ý", onclick: () => { try { localStorage.setItem("mtk-iab-hide", "1"); } catch (e) {} bar.remove(); } }, "✕"));
  document.body.prepend(bar);
}
function openGuide(ios, page) {
  const app = ios ? "Safari" : "trình duyệt";
  const inp = el("input", { class: "inp", readonly: "", value: page, "aria-label": "Liên kết album", onfocus: (e) => e.target.select() });
  const copy = el("button", { class: "ok", onclick: async () => {
    if (await copyText(page)) { copy.textContent = "Đã sao chép ✓"; } else { inp.focus(); inp.select(); toast("Hãy giữ vào ô liên kết rồi chọn Sao chép", true); }
  } }, "Sao chép link");
  openModal([
    el("h3", {}, "Mở album bằng " + app),
    el("p", { class: "sub" }, "Ứng dụng nhắn tin không cho mở thẳng " + app + ". Anh chị làm 1 trong 2 cách:"),
    el("ol", {},
      el("li", { html: ios
        ? "Bấm <b>⋯</b> ở góc trên bên phải → chọn <b>Mở bằng trình duyệt ngoài</b> (hoặc <b>Mở trong Safari</b>)."
        : "Bấm <b>⋮</b> ở góc trên bên phải → chọn <b>Mở bằng trình duyệt</b>." }),
      el("li", { html: "Bấm <b>Sao chép link</b> bên dưới, rồi mở " + app + " và dán vào ô địa chỉ." })),
    inp, copy,
    el("button", { class: "later", onclick: closeModal }, "Để sau"),
  ]);
  $("box").classList.add("notice", "guide"); $("modal").classList.add("blur");
}

/* ---------- trang bìa: tên khách, ngày, số ảnh, nút Xem ảnh ---------- */
/** Ảnh bìa: file tên "cover"/"bia"; không có thì ảnh dọc đầu tiên cho màn hình đứng, ảnh ngang đầu tiên cho màn hình ngang. */
function pickCover() {
  const tall = window.innerHeight > window.innerWidth;
  return photos.find((p) => /^(cover|bia|anh-bia)\b/i.test(p.name))
    || photos.find((p) => p.w && p.h && (tall ? p.h / p.w >= 1.2 : p.w / p.h >= 1.2))
    || photos[0];
}
/** Hiện bìa, gọi `enter` sau khi khách bấm Xem ảnh. */
function showCover(enter) {
  const box = $("cover"), img = $("cvImg"), theme = document.querySelector('meta[name="theme-color"]'), light = theme.content;
  $("cvBrand").replaceChildren(brandBlock());
  $("cvTitle").textContent = album.title;
  $("cvSub").textContent = [shootDateText(), `${photos.length} ảnh`].filter(Boolean).join(" · ");
  const c = pickCover();
  img.addEventListener("load", () => img.classList.add("ld"), { once: true });
  imgFallback(img, c, 2048);
  img.src = U(c, "t");
  const big = new Image(); big.onload = () => { img.src = big.src; }; big.src = U(c, "m");
  theme.content = "#0b0a0a";
  document.body.classList.add("covered"); box.classList.remove("hidden");
  $("cvGo").onclick = () => {
    $("cvGo").onclick = null;
    theme.content = light;
    window.scrollTo(0, 0);
    document.body.classList.remove("covered"); box.classList.add("out");
    setTimeout(() => box.remove(), 400);
    enter();
  };
}

/* ---------- khởi động ---------- */
function showMessage(title, text) {
  $("brand").replaceChildren(brandBlock());
  $("title").textContent = title; $("sub").textContent = text; $("eyebrow").textContent = "";
  $("main").replaceChildren(); $("toolbar").classList.add("hidden");
  $("main").append(el("div", { class: "empty" }, el("a", { class: "btn", href: "/chon-anh/" }, "Nhập mã album khác")));
}
async function boot() {
  $("brand").replaceChildren(brandBlock());
  $("foot").textContent = [BRAND.name, BRAND.contact].filter(Boolean).join(" · ");
  if (!CODE) { location.replace("/chon-anh/"); return; }
  if (!API) return showMessage("Chưa mở được album", "Phần xem ảnh đang được cài đặt. Vui lòng nhắn studio để được hỗ trợ.");
  let res, data;
  // Album có mã PIN: hỏi khách, nhớ trong phiên này để không phải nhập lại
  const pinKey = "mtk-pin:" + CODE;
  let pin = sessionStorage.getItem(pinKey) || "";
  for (let tries = 0; ; tries++) {
    const q = pin ? `?pin=${encodeURIComponent(pin)}` : "";
    try { res = await fetch(`${API}/api/public/album/${encodeURIComponent(CODE)}${q}`, { cache: "no-store" }); } catch (e) { return showMessage("Không kết nối được", "Vui lòng kiểm tra mạng và tải lại trang."); }
    data = await res.json().catch(() => ({}));
    if (res.status !== 401 || !data.needPin) break;
    sessionStorage.removeItem(pinKey);
    if (tries >= 5) return showMessage("Sai mã PIN", "Bạn nhắn studio để lấy lại mã PIN của album nhé.");
    const typed = window.prompt(tries ? "Mã PIN chưa đúng, bạn nhập lại giúp mình nhé:" : "Album này có mã PIN. Bạn nhập mã studio đã gửi:");
    if (!typed) return showMessage("Cần mã PIN", "Album được bảo vệ bằng mã PIN. Tải lại trang để nhập mã.");
    pin = typed.trim();
  }
  if (pin) sessionStorage.setItem(pinKey, pin);
  ALBUM_PIN = pin;
  if (res.status === 410) return showMessage("Album đã hết hạn", "Link ảnh này đã hết hạn. Vui lòng liên hệ studio để được hỗ trợ.");
  if (!res.ok) return showMessage("Không tìm thấy album", data.error || "Đường link có thể bị thiếu hoặc sai. Vui lòng kiểm tra lại link studio đã gửi.");
  album = data; album.expires_at = Date.parse(data.expiresAt);
  $("title").textContent = album.title.toLocaleUpperCase("vi-VN");
  try {
    photos = await listDrive(album.folderId, album.apiKey, (n) => { $("main").replaceChildren(el("div", { class: "empty" }, `Đang tải danh sách ảnh… (${n})`)); });
  } catch (e) { return showMessage("Không tải được ảnh", "Vui lòng tải lại trang. Nếu vẫn lỗi, bạn nhắn studio giúp mình nhé."); }

  // Khôi phục ảnh đã chọn: trên máy này, hoặc danh sách đã gửi studio lần trước
  let names = null;
  try { names = JSON.parse(localStorage.getItem(FKEY) || "null"); } catch (e) {}
  const pick = new Set(Array.isArray(names) ? names : (album.lastSelection && album.lastSelection.files) || []);
  for (const p of photos) if (pick.has(p.name)) favs.add(p.id);

  document.title = album.title + (BRAND.name ? " · " + BRAND.name : "");
  const eb = eyebrowText(); $("eyebrow").textContent = eb; $("eyebrow").classList.toggle("hidden", !eb);
  const sd = shootDateText(); $("sub").textContent = sd; $("sub").classList.toggle("hidden", !sd);
  if (album.note) { $("note").textContent = album.note; $("note").classList.remove("hidden"); }
  const days = Math.ceil((album.expires_at - Date.now()) / 86400000);
  const ex = $("expiry");
  ex.replaceChildren("Link ảnh này sẽ hết hạn vào ngày ", el("b", {}, fmtDate(album.expires_at)), ` (còn ${days} ngày). Hãy nhớ tải ảnh về trước khi link bị xóa.`);
  ex.classList.toggle("warn", days <= 14); ex.classList.remove("hidden");

  $("tabFav").classList.toggle("hidden", !album.allowSelect);
  $("sendBtn").classList.toggle("hidden", !album.allowSelect);
  $("dlBtn").classList.toggle("hidden", !album.allowDownload);
  if (!album.allowSelect) $("dlBtn").classList.add("primary");
  $("toolbar").classList.remove("hidden");
  splitByCamera();
  renderGroups(); renderTabs(); renderGrid(); renderThanks();
  if (photos.length) showCover(() => { showWelcome(); inAppHint(); });
  else inAppHint();
}
/* ---------- thanh công cụ tự ẩn khi cuộn xuống, hiện lại khi cuộn lên ---------- */
(function () {
  const tb = $("toolbar"); let lastY = window.scrollY, acc = 0, ticking = false;
  const update = () => {
    ticking = false;
    const y = window.scrollY, d = y - lastY; lastY = y;
    if (lbIndex >= 0) return; // đang xem ảnh lớn: trang không cuộn, giữ nguyên
    const h = $("hero"), stuckFrom = h.offsetTop + h.offsetHeight; // vị trí thanh bắt đầu dính lên đầu màn hình
    if (y < stuckFrom + 80 || $("modal").classList.contains("show")) { acc = 0; tb.classList.remove("tuck"); return; }
    acc = (d > 0) === (acc > 0) ? acc + d : d; // cộng dồn theo cùng một hướng, đổi hướng thì đếm lại
    if (acc > 24) tb.classList.add("tuck");
    else if (acc < -12) tb.classList.remove("tuck");
  };
  window.addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  // bấm vào vùng sát đầu màn hình (chỗ thanh vừa ẩn) thì hiện lại
  tb.addEventListener("focusin", () => tb.classList.remove("tuck"));
})();

$("lbPrev").innerHTML = ICON.left; $("lbNext").innerHTML = ICON.right;
$("lbPrev").onclick = () => stepLb(-1); $("lbNext").onclick = () => stepLb(1);
$("tabAll").onclick = () => setView("all"); $("tabFav").onclick = () => setView("fav");
$("dlBtn").onclick = startDownload;
$("sendBtn").onclick = sendToStudio;
$("shareBtn").replaceChildren(el("span", { html: ICON.share }), el("span", { class: "lbl" }, "Chia sẻ")); $("shareBtn").onclick = shareAlbum;
$("segMany").innerHTML = ICON.grid; $("segFew").innerHTML = ICON.rows;
$("segMany").onclick = () => setDensity("many"); $("segFew").onclick = () => setDensity("few");
applyDensity();
boot();
