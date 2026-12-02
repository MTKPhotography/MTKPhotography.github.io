// Tạo ảnh mẫu giữ chỗ (chỉ dùng khi chưa có ảnh thật)
import sharp from "sharp";
import { mkdirSync } from "node:fs";
const out = process.argv[2];
mkdirSync(out, { recursive: true });
const palettes = [
  ["#2b2420", "#8a6f55", "#d8c3a5"], ["#1d1f22", "#4f5a63", "#c9c2b6"], ["#3a2a26", "#a27b6a", "#efe0d2"],
  ["#22261f", "#66705a", "#d9d6c4"], ["#2f2730", "#8d7584", "#e8dcdf"], ["#191715", "#5d4a3a", "#cbb39a"],
];
const sizes = { p: [1600, 2000], l: [2000, 1333], h: [2400, 1500] };
const list = [
  ["hero", "h", 5], ...Array.from({ length: 18 }, (_, i) => [`mau-${String(i + 1).padStart(2, "0")}`, i % 3 === 1 ? "l" : "p", i % 6]),
];
for (const [name, kind, pi] of list) {
  const [w, h] = sizes[kind];
  const [a, b, c] = palettes[pi];
  const cx = 30 + ((pi * 17) % 40), cy = 35 + ((pi * 23) % 30);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <defs>
      <radialGradient id="g" cx="${cx}%" cy="${cy}%" r="80%"><stop offset="0" stop-color="${c}"/><stop offset=".45" stop-color="${b}"/><stop offset="1" stop-color="${a}"/></radialGradient>
      <filter id="n"><feTurbulence baseFrequency=".9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .07 0"/></filter>
    </defs>
    <rect width="100%" height="100%" fill="url(#g)"/>
    <ellipse cx="${w * 0.52}" cy="${h * 0.62}" rx="${w * 0.12}" ry="${h * 0.3}" fill="${a}" opacity=".35"/>
    <ellipse cx="${w * 0.62}" cy="${h * 0.6}" rx="${w * 0.1}" ry="${h * 0.32}" fill="${a}" opacity=".3"/>
    <rect width="100%" height="100%" filter="url(#n)"/>
    <text x="50%" y="${h - 60}" text-anchor="middle" font-family="DejaVu Sans, sans-serif" font-size="${Math.round(w / 60)}" letter-spacing="6" fill="#fff" opacity=".55">ANH MAU · ${name.toUpperCase()}</text>
  </svg>`;
  await sharp(Buffer.from(svg)).jpeg({ quality: 82, mozjpeg: true }).toFile(`${out}/${name}.jpg`);
}
console.log("done", list.length);
