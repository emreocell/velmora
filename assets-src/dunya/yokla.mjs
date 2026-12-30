// Hızlı ön izleme: dünyayı kurar, gölgeli haritayı shots/dunya-harita.png olarak çizer, yol ve durak eğimlerini yazar.
import { buildWorld } from './yer.mjs';
import { clamp, lerp } from './gurultu.mjs';
import { writePng } from './png.mjs';
import { ANCHORS, DISCOVERIES, PADS } from '../../src/world/layout/plan.ts';

const SEED = 7, SIZE = 1200, VIEW = 2100;
const t0 = Date.now(); const w = buildWorld(SEED); console.log('kuruldu sn', (Date.now() - t0) / 1000);
const px = new Uint8Array(SIZE * SIZE * 3); const g = w.fine;
const put = (x, z, c, r = 1) => { const i = Math.round((x / VIEW + 0.5) * SIZE), j = Math.round((z / VIEW + 0.5) * SIZE); for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const k = ((j + b) * SIZE + i + a) * 3; if (k >= 0 && k < px.length) px.set(c, k); } };
for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
  const x = (i / SIZE - 0.5) * VIEW, z = (j / SIZE - 0.5) * VIEW, h = g.at(x, z); const dx = (g.at(x + 2, z) - g.at(x - 2, z)) / 4, dz = (g.at(x, z + 2) - g.at(x, z - 2)) / 4;
  const shade = clamp((0.55 + dx * 0.6 + dz * 0.45) / Math.hypot(1, dx, dz) + 0.15, 0.08, 1.2), s = Math.hypot(dx, dz);
  const land = h < 0 ? [40, clamp(170 + h * 5, 60, 170), 175] : s > 0.8 ? [165, 150, 138] : [lerp(110, 205, clamp(h / 300)), lerp(150, 190, clamp(h / 300)), lerp(75, 165, clamp(h / 300))];
  px.set(land.map((v) => clamp(v * shade, 0, 255)), (j * SIZE + i) * 3);
}
for (const r of w.rivers) for (const p of r.pts) put(p[0], p[1], [40, 110, 230]);
for (const r of w.roads) for (const p of r.pts) put(p[0], p[1], [235, 190, 120], 0);
for (const b of w.bridges) put(b.a[0], b.a[2], [255, 0, 0], 2);
for (const a of ANCHORS) put(a.x, a.z, [255, 255, 0], 1);
for (const d of DISCOVERIES) put(d.x, d.z, [255, 0, 255], 2);
writePng('shots/dunya-harita.png', SIZE, SIZE, 3, px);
for (const r of w.roads) { let worst = 0, cut = 0; r.pts.forEach((p, i) => { if (i) worst = Math.max(worst, Math.abs(p[2] - r.pts[i - 1][2]) / Math.hypot(p[0] - r.pts[i - 1][0], p[1] - r.pts[i - 1][1])); cut = Math.max(cut, Math.abs(g.at(p[0], p[1]) - p[2])); }); console.log(r.id, r.pts.length * 3, 'm, en dik', worst.toFixed(2), 'zeminden fark', cut.toFixed(1)); }
for (const r of w.rivers) console.log(r.id, r.pts.filter((_, i) => i % 12 === 0).map((p) => p[2].toFixed(0)).join(' '));
for (const p of PADS) if (!p.ice) { const ring = Array.from({ length: 12 }, (_, i) => Math.round(g.at(p.x + Math.cos(i / 1.91) * (p.r + p.blend + 3), p.z + Math.sin(i / 1.91) * (p.r + p.blend + 3)) - w.heights[p.id])); console.log('alan', p.id, w.heights[p.id].toFixed(0), 'çevre farkı', ring.join(' ')); }
console.log('köprü', w.bridges.map((b) => `${b.id}:${Math.hypot(b.a[0] - b.b[0], b.a[2] - b.b[2]).toFixed(0)}`).join(' '));
