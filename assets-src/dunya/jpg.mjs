// Bağımlılıksız temel JPEG yazıcı (renk örneklemesi 4:4:4) ve oyunun ekran görüntülerini açan PNG okuyucu.
import { inflateSync } from 'node:zlib';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const ZIG = [0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63];
const LUMA = [16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62, 18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99];
const COS = Array.from({ length: 64 }, (_, k) => Math.cos(((2 * (k & 7) + 1) * (k >> 3) * Math.PI) / 16) * (k >> 3 ? 0.5 : Math.SQRT1_2 / 2));

/** Sabit uzunluklu kodlar: DC 4 bit, AC 8 bit; dosya biraz büyür, tablo sade kalır. */
const DC = Array.from({ length: 12 }, (_, i) => i), AC = [];
for (let run = 0; run < 16; run++) for (let size = 1; size <= 10; size++) AC.push(run * 16 + size);
AC.push(0x00, 0xf0);
const dcCode = new Map(DC.map((s, i) => [s, i])), acCode = new Map(AC.map((s, i) => [s, i]));

const segment = (mark, body) => Buffer.concat([Buffer.from([0xff, mark, (body.length + 2) >> 8, (body.length + 2) & 255]), Buffer.from(body)]);
const table = (id, bits, values) => segment(0xc4, [id, ...Array.from({ length: 16 }, (_, i) => (i + 1 === bits ? values.length : 0)), ...values]);

export function writeJpg(path, w, h, rgb, quality = 88) {
  const scale = quality < 50 ? 50 / quality : 2 - quality / 50, quant = LUMA.map((q) => Math.max(1, Math.min(255, Math.round(q * scale))));
  const out = []; let hold = 0, held = 0;
  const bits = (v, n) => { for (let i = n - 1; i >= 0; i--) { hold = (hold << 1) | ((v >> i) & 1); if (++held === 8) { out.push(hold); if (hold === 255) out.push(0); hold = 0; held = 0; } } };
  const amount = (v) => 32 - Math.clz32(Math.abs(v)), value = (v, n) => bits(v < 0 ? v + (1 << n) - 1 : v, n);
  const block = new Float64Array(64), half = new Float64Array(64), last = [0, 0, 0], mix = [[0.299, 0.587, 0.114, -128], [-0.1687, -0.3313, 0.5, 0], [0.5, -0.4187, -0.0813, 0]];
  for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) for (let c = 0; c < 3; c++) {
    const m = mix[c];
    for (let k = 0; k < 64; k++) { const at = (Math.min(h - 1, y + (k >> 3)) * w + Math.min(w - 1, x + (k & 7))) * 3; block[k] = rgb[at] * m[0] + rgb[at + 1] * m[1] + rgb[at + 2] * m[2] + m[3]; }
    for (let v = 0; v < 8; v++) for (let u = 0; u < 8; u++) { let s = 0; for (let i = 0; i < 8; i++) s += block[v * 8 + i] * COS[u * 8 + i]; half[v * 8 + u] = s; }
    const q = ZIG.map((at) => { let s = 0; for (let i = 0; i < 8; i++) s += half[i * 8 + (at & 7)] * COS[(at >> 3) * 8 + i]; return Math.round(s / quant[at]); });
    const step = q[0] - last[c], n0 = amount(step); last[c] = q[0]; bits(dcCode.get(n0), 4); value(step, n0);
    let run = 0; for (let k = 1; k < 64; k++) { if (!q[k]) { run++; continue; } while (run > 15) { bits(acCode.get(0xf0), 8); run -= 16; } const n = amount(q[k]); bits(acCode.get(run * 16 + n), 8); value(q[k], n); run = 0; }
    if (run) bits(acCode.get(0), 8);
  }
  if (held) bits(127, 8 - held);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, Buffer.concat([
    Buffer.from([0xff, 0xd8]), segment(0xe0, [74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]), segment(0xdb, [0, ...ZIG.map((at) => quant[at])]),
    segment(0xc0, [8, h >> 8, h & 255, w >> 8, w & 255, 3, 1, 0x11, 0, 2, 0x11, 0, 3, 0x11, 0]), table(0x00, 4, DC), table(0x10, 8, AC),
    segment(0xda, [3, 1, 0, 2, 0, 3, 0, 0, 63, 0]), Buffer.from(out), Buffer.from([0xff, 0xd9]),
  ]));
}

/** Sekiz bitlik RGB ya da RGBA PNG açar; saydamlık atılır. */
export function readPng(path) {
  const file = readFileSync(path), w = file.readUInt32BE(16), h = file.readUInt32BE(20), n = file[25] === 6 ? 4 : 3, parts = [];
  for (let at = 8; at < file.length; at += file.readUInt32BE(at) + 12) if (file.toString('latin1', at + 4, at + 8) === 'IDAT') parts.push(file.subarray(at + 8, at + 8 + file.readUInt32BE(at)));
  const raw = inflateSync(Buffer.concat(parts)), row = w * n, px = new Uint8Array(row * h), rgb = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let i = 0; i < row; i++) {
    const kind = raw[y * (row + 1)], at = y * row + i, a = i >= n ? px[at - n] : 0, b = y ? px[at - row] : 0, c = i >= n && y ? px[at - row - n] : 0, p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
    px[at] = raw[y * (row + 1) + 1 + i] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][kind];
  }
  for (let k = 0; k < w * h; k++) for (let c = 0; c < 3; c++) rgb[k * 3 + c] = px[k * n + c];
  return { w, h, rgb };
}
