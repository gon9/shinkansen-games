/* 生成した画像（マゼンタ背景）を切り抜いて、透過 PNG にする道具。macOS の sips を使う。
   使い方: node tools/cutout.js 入力.jpg 出力.png 幅 高さ [切り出す範囲 x y w h]
   外側からつながったマゼンタだけを消すので、中にある紫色の部品は残る。
   れんこんの穴のような、はっきりしたマゼンタは内側でも消す。 */
const { execFileSync } = require('node:child_process');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), zlib = require('node:zlib');
const [, , src, dst, ...nums] = process.argv, [W, H, rx = 0, ry = 0, rw = Infinity, rh = Infinity] = nums.map(Number);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cutout-')), bmp = path.join(dir, 'a.bmp');
execFileSync('sips', ['-s', 'format', 'bmp', src, '--out', bmp], { stdio: 'ignore' });
const b = fs.readFileSync(bmp), off = b.readUInt32LE(10), fw = b.readInt32LE(18), hh = b.readInt32LE(22), fh = Math.abs(hh), w = Math.min(rw, fw - rx), h = Math.min(rh, fh - ry), bpp = b.readUInt16LE(28) / 8;
fs.rmSync(dir, { recursive: true });
const stride = Math.ceil((fw * bpp) / 4) * 4, px = new Float32Array(w * h * 4);
for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
  const o = off + (hh > 0 ? fh - 1 - y - ry : y + ry) * stride + (x + rx) * bpp, i = (y * w + x) * 4;
  px[i] = b[o + 2]; px[i + 1] = b[o + 1]; px[i + 2] = b[o]; px[i + 3] = 1;
}
const key = (i) => Math.min(px[i * 4], px[i * 4 + 2]) - px[i * 4 + 1]; // マゼンタらしさ 0〜255
const out = new Uint8Array(w * h), q = [];
const visit = (i) => { if (!out[i] && key(i) > 40) { out[i] = 1; q.push(i); } };
for (let x = 0; x < w; x++) { visit(x); visit((h - 1) * w + x); }
for (let y = 0; y < h; y++) { visit(y * w); visit(y * w + w - 1); }
for (let i = 0; i < w * h; i++) if (key(i) > 175) visit(i);
while (q.length) { const i = q.pop(), x = i % w; if (x) visit(i - 1); if (x < w - 1) visit(i + 1); if (i >= w) visit(i - w); if (i < w * (h - 1)) visit(i + w); }
// 輪郭のすぐ内側に映りこんだ桃色を抜く
const near = (i) => { const x = i % w, y = (i / w) | 0; for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) if (x + u >= 0 && x + u < w && y + v >= 0 && y + v < h && out[i + v * w + u]) return true; return false; };
for (let i = 0; i < w * h; i++) { const k = key(i); if (!out[i] && k > 0 && near(i)) { px[i * 4] -= k; px[i * 4 + 2] -= k; } }
let x0 = w, x1 = 0, y0 = h, y1 = 0;
for (let i = 0; i < w * h; i++) {
  const x = i % w, y = (i / w) | 0;
  if (!out[i]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); continue; }
  const a = Math.max(0, 1 - key(i) / 215), g = px[i * 4 + 1];
  px[i * 4] = px[i * 4 + 2] = g; px[i * 4 + 3] = a < 0.12 ? 0 : a; // ふちに残る桃色を灰色へ寄せる
}
// 切り抜いた形の中心を画像の中心に合わせて縮める（回したときに ぶれない）
const cx = (x0 + x1 + 1) / 2, cy = (y0 + y1 + 1) / 2, sw = x1 - x0 + 3, sh = y1 - y0 + 3, zx = sw / W, zy = sh / H, raw = Buffer.alloc((W * 4 + 1) * H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  let r = 0, g = 0, bl = 0, a = 0, n = 0;
  for (let v = Math.floor(cy - sh / 2 + y * zy); v < cy - sh / 2 + (y + 1) * zy; v++) for (let u = Math.floor(cx - sw / 2 + x * zx); u < cx - sw / 2 + (x + 1) * zx; u++) {
    n++; if (u < 0 || v < 0 || u >= w || v >= h) continue;
    const i = (v * w + u) * 4, k = px[i + 3]; r += px[i] * k; g += px[i + 1] * k; bl += px[i + 2] * k; a += k;
  }
  const o = y * (W * 4 + 1) + 1 + x * 4;
  if (a) { raw[o] = r / a; raw[o + 1] = g / a; raw[o + 2] = bl / a; raw[o + 3] = (a / n) * 255; }
}
const crc = (d) => { let c = ~0; for (const v of d) { c ^= v; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0); } return ~c >>> 0; };
const chunk = (t, d) => { const o = Buffer.alloc(12 + d.length); o.writeUInt32BE(d.length); o.write(t, 4); d.copy(o, 8); o.writeUInt32BE(crc(o.subarray(4, 8 + d.length)), 8 + d.length); return o; };
const head = Buffer.alloc(13); head.writeUInt32BE(W); head.writeUInt32BE(H, 4); head[8] = 8; head[9] = 6;
fs.writeFileSync(dst, Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
