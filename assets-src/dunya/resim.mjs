// Rapor resimleri: shots/harita-tepe.jpg (eski ve yeni dünya aynı ölçekte) ve shots/harita-gecis.jpg (altı uçuş karesi).
import { existsSync } from 'node:fs';
import { buildWorld, drawRegions } from './yer.mjs';
import { clamp, lerp } from './gurultu.mjs';
import { readPng, writeJpg } from './jpg.mjs';
import { REGIONS, WORLD_HALF } from '../../src/world/layout/plan.ts';

const SEED = 7, SIZE = 1100, VIEW = 2560, GUTTER = 20, OLD_HALF = 1200;
/** Uçuş kareleri: `shot` aracının saniyeye göre adlandırdığı görüntüler, iki sütun. */
const PASSAGES = [9, 8, 4, 10, 11, 12].map((t) => `shots/oyun-${t}.png`);
const INK = [40, 34, 58], EDGE = [250, 240, 214];
const TINT = { goldenfield: [226, 178, 84], observatory: [176, 186, 120], mirrorcove: [96, 190, 176], windteeth: [214, 184, 140], rootlibrary: [70, 122, 74], froststrait: [226, 236, 248], ashcrown: [120, 78, 82] };

const wide = SIZE * 2 + GUTTER, page = new Uint8Array(wide * SIZE * 3).fill(24);
const world = buildWorld(SEED), old = drawRegions(SEED, 1025, 2049);
const inner = world.fine.extent / 2 - 8;
draw(0, (x, z) => old.at(x, z), (r) => r.home, OLD_HALF, { roads: [], rivers: [] });
draw(SIZE + GUTTER, (x, z) => (Math.max(Math.abs(x), Math.abs(z)) < inner ? world.fine.at(x, z) : world.outer.cubic(x, z)), (r) => [r.x, r.z], WORLD_HALF, world);
writeJpg('shots/harita-tepe.jpg', wide, SIZE, page);
if (PASSAGES.every((path) => existsSync(path))) passages();

function draw(left, height, at, half, { roads, rivers }) {
  const put = (x, z, colour, r) => { const i = Math.round((x / VIEW + 0.5) * SIZE), j = Math.round((z / VIEW + 0.5) * SIZE); for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (i + a >= 0 && i + a < SIZE && j + b >= 0 && j + b < SIZE) page.set(colour, ((j + b) * wide + left + i + a) * 3); };
  for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
    const x = (i / SIZE - 0.5) * VIEW, z = (j / SIZE - 0.5) * VIEW, h = height(x, z), dx = (height(x + 3, z) - height(x - 3, z)) / 6, dz = (height(x, z + 3) - height(x, z - 3)) / 6, s = Math.hypot(dx, dz);
    const shade = clamp((0.62 + dx * 0.55 + dz * 0.45) / Math.hypot(1, dx, dz) + 0.3, 0.2, 1.25);
    let colour = h < 0 ? [48, clamp(168 + h * 3, 76, 168), 178] : [lerp(128, 206, clamp(h / 320)), lerp(152, 190, clamp(h / 320)), lerp(92, 176, clamp(h / 320))];
    for (const r of h < 0 ? [] : REGIONS) { const [cx, cz] = at(r), e = Math.hypot((x - cx) / r.rx, (z - cz) / r.rz); if (e < 1.15) colour = colour.map((v, c) => lerp(v, TINT[r.id][c], 0.75 * clamp((1.15 - e) / 0.3))); }
    if (s > 0.8 && h > 0) colour = colour.map((v) => lerp(v, 150, 0.4));
    page.set(colour.map((v) => clamp(v * shade, 0, 255)), (j * wide + left + i) * 3);
  }
  for (const r of rivers) for (const p of r.pts) put(p[0], p[1], [50, 110, 210], 1);
  for (const r of roads) for (const p of r.pts) put(p[0], p[1], [250, 226, 176], 0);
  for (const r of REGIONS) { const [cx, cz] = at(r); for (let k = 0; k < 720; k++) { const a = (k * Math.PI) / 360; if (k % 12 < 8) put(cx + Math.cos(a) * r.rx, cz + Math.sin(a) * r.rz, INK, 1); } put(cx, cz, INK, 4); put(cx, cz, EDGE, 2); }
  for (let k = -half; k <= half; k += 1.5) for (const [x, z] of [[k, -half], [k, half], [-half, k], [half, k]]) put(x, z, EDGE, 1);
}

function passages() {
  const shots = PASSAGES.map(readPng), { w, h } = shots[0], gap = 8, W = w * 2 + gap, H = h * 3 + gap * 2, out = new Uint8Array(W * H * 3).fill(16);
  shots.forEach(({ rgb }, k) => { const x = (k % 2) * (w + gap), y = Math.floor(k / 2) * (h + gap); for (let j = 0; j < h; j++) out.set(rgb.subarray(j * w * 3, (j + 1) * w * 3), ((y + j) * W + x) * 3); });
  writeJpg('shots/harita-gecis.jpg', W, H, out);
}
