// Dünya verisini tohumdan üretir: node assets-src/dunya/uret.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { buildWorld } from './yer.mjs';
import { paintMaps } from './haritalar.mjs';
import { layoutData } from './yerlesim.mjs';
import { pack } from './paket.mjs';
import { writePng } from './png.mjs';
import { EXTENT } from '../../src/world/layout/plan.ts';

export const SEED = 7;
/** Yükseklik santimetreyle, bu kadar aşağıdan başlar. */
export const HEIGHT_BASE = -50;
const toCm = (d) => Uint16Array.from(d, (h) => Math.round((h - HEIGHT_BASE) * 100) & 0xffff);

const t0 = Date.now();
const world = buildWorld(SEED); const maps = paintMaps(world, SEED); const layout = layoutData(world, maps);
const peak = world.outer.d.reduce((a, b) => Math.max(a, b)); if (peak - HEIGHT_BASE > 655) throw new Error(`16 bite sığmıyor: ${peak}`);
const files = {
  'public/world/yukseklik.bin': pack([['height', world.fine.n, toCm(world.fine.d)], ['outer', world.outer.n, toCm(world.outer.d)]], { seed: SEED, base: HEIGHT_BASE }),
  'public/world/haritalar.bin': pack(maps, { seed: SEED }),
};
mkdirSync('public/world', { recursive: true }); let total = 0;
for (const [path, data] of Object.entries(files)) { writeFileSync(path, data); total += data.length; console.log(path, (data.length / 1e6).toFixed(2), 'MB'); }
writeFileSync('src/world/layout/generated.json', JSON.stringify(layout));
console.log('toplam', (total / 1e6).toFixed(2), 'MB; en yüksek', peak.toFixed(0), 'm; ilgi noktası', layout.pois.length, 'şelale', layout.falls.length, 'sn', (Date.now() - t0) / 1000);
console.log(layout.bridges.filter((b) => b.kind === 'rope').map((b) => `${b.id} ${Math.hypot(b.a[0] - b.b[0], b.a[2] - b.b[2]).toFixed(0)} m ${b.a[1]}->${b.b[1]}`).join('\n'));

const STEEP = 0.36; const grade = (a, b) => Math.abs(a[2] - b[2]) / Math.max(0.5, Math.hypot(a[0] - b[0], a[1] - b[1]));
for (const r of layout.roads) { const bad = r.pts.filter((p, i) => i && grade(p, r.pts[i - 1]) > STEEP); if (bad.length) console.log(`dik yol ${r.id}:`, bad.slice(0, 8).map((p) => p.map(Math.round).join(',')).join(' ')); }

// Karışım haritasının denetim görüntüsü.
const COLORS = { meadow: [111, 143, 60], wheat: [227, 179, 74], soil: [140, 98, 66], rock: [167, 159, 143], sand: [236, 214, 160], snow: [240, 245, 255], ash: [74, 62, 74], moss: [48, 88, 56] }; const n = maps[0][1], half = (n + 1) / 2, px = new Uint8Array(n * n * 3), at = (v) => Math.round((v / EXTENT + 0.5) * (n - 1));
for (let k = 0; k < n * n; k++) { const c = [0, 0, 0]; let t = 0; for (const [name, , d] of maps) { const col = COLORS[name]; if (col) { t += d[k]; col.forEach((v, i) => (c[i] += v * d[k])); } } COLORS.meadow.forEach((v, i) => (c[i] += v * Math.max(0, 248 - t))); t = Math.max(t, 248); const ao = maps.find((m) => m[0] === 'ao')[2][k] / 180, r = maps.find((m) => m[0] === 'road')[2][k] > 190; const sea = maps.find((m) => m[0] === 'depth')[2][k]; px.set(r ? [250, 220, 170] : sea > 0 ? [30, 170 - sea * 0.5, 180] : c.map((v) => Math.min(255, (v / t) * ao)), k * 3); }
const treeMap = maps.find((m) => m[0] === 'tree')[2]; for (let j = 0; j < half; j += 2) for (let i = 0; i < half; i += 2) if (treeMap[j * half + i] > 100) px.set([20, 50, 30], (j * 2 * n + i * 2) * 3); for (const p of layout.pois) for (let a = -2; a < 3; a++) px.set([255, 0, 255], (at(p.z) * n + at(p.x) + a) * 3);
writePng('shots/dunya-karisim.png', n, n, 3, px);
