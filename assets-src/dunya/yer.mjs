// Yer şeklini kurar: elle çizilmiş plan -> taban -> su aşındırması -> uçurum, teras, dere, yapı alanı, yol.
import { Grid, clamp, curve, lerp, makeNoise, makeRng, nearest, smax, smin, smooth } from './gurultu.mjs';
import { erode } from './asindirma.mjs';
import { layRoads } from './yollar.mjs';
import { BASE, BOWL, CLIFF, COAST, COVE, GORGE, HILL, ISLES, KNOLLS, RIDGES, VOLCANO } from './sekil.mjs';
import { COAST as WORLD_COAST, ISLES as WORLD_ISLES, WORLD_BASE, WORLD_CLIFF, carriedField, joinRegions } from './kita.mjs';
import { ANCHORS, CAUSEWAY, DISCOVERIES, EXTENT, LAKES, MESAS, PADS, RIVERS, WORLD_HALF, shiftOf } from '../../src/world/layout/plan.ts';

/** Bölgelerin çizildiği kare; oyun bunu görmez, dünya karesi `EXTENT`tir. */
const DRAW_EXTENT = 3072, DRAW_FAR = 1180;
export const OUTER_EXTENT = 12288;
const DRAWN = { coast: COAST, isles: ISLES, base: BASE, cliff: CLIFF, far: DRAW_FAR, turn: [1, 0] };
/** Gürültü ızgarası dünyada döndürülür: `turn` kosinüs ve sinüstür. */
const WORLD = { coast: WORLD_COAST, isles: WORLD_ISLES, base: WORLD_BASE, cliff: WORLD_CLIFF, far: WORLD_HALF, turn: [0.85, 0.527] };
const SEA_FLOOR = -34;
const RIVER_STEP = 3;

const shepard = (pts, x, z, soft, out) => {
  out.fill(0); let t = 0;
  for (const p of pts) { const q = (x - p[0]) ** 2 + (z - p[1]) ** 2 + soft; const w = 1 / (q * q); t += w; for (let i = 0; i < out.length; i++) out[i] += w * p[i + 2]; }
  for (let i = 0; i < out.length; i++) out[i] /= t;
  return out;
};

/** Kıyıya işaretli uzaklık; kara artı. */
function coastField(coast, n, extent) {
  const line = curve([...coast, coast[0]], 60); const g = new Grid(n, extent);
  return g.each((x, z) => {
    let best = 1e18, inside = false;
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i], dx = b[0] - a[0], dz = b[1] - a[1]; const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz));
      best = Math.min(best, (x - a[0] - dx * t) ** 2 + (z - a[1] - dz * t) ** 2);
      if (a[1] > z !== b[1] > z && x < a[0] + ((z - a[1]) / (b[1] - a[1])) * dx) inside = !inside;
    }
    return Math.sqrt(best) * (inside ? 1 : -1);
  });
}

const angleGap = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

function volcano(h, x, z, N) {
  const V = VOLCANO; const dx = x - V.x, dz = z - V.z, a = Math.atan2(dz, dx); const r0 = Math.hypot(dx, dz);
  if (r0 > 620) return h;
  const r = r0 / (1 + 0.15 * N.n(Math.cos(a) * 1.2 + 2, Math.sin(a) * 1.2) * smooth(90, 150, r0)) + 13 * N.fbm(x / 70, z / 70, 3) * smooth(60, 150, r0);
  const notch = smooth(0.42, 0.13, angleGap(a, V.notch));
  const rim = lerp(V.rim + 20 * N.n(Math.cos(a) * 1.7 + 5, Math.sin(a) * 1.7) + 7 * N.n(Math.cos(a) * 6, Math.sin(a) * 6 + 3), V.notchH, notch);
  if (r < V.rimR) return lerp(V.floor, rim, smooth(V.floorR, V.rimR + 6, r) ** 0.85);
  const outer = r - V.rimR; const drop = Math.exp(-Math.max(0, outer - 6) / V.fall);
  const turn = (a / (Math.PI * 2)) * 3 - 1.5 * Math.log(r / V.rimR); const saw = turn - Math.floor(turn);
  const spine = (saw < 0.7 ? (saw / 0.7) ** 1.8 : (1 - (saw - 0.7) / 0.3) ** 1.3) * 58 * smooth(-8, 60, outer) * smooth(330, 120, outer);
  const cone = V.foot + (rim - V.foot) * drop + spine * (1 - notch);
  return lerp(cone, h, smooth(190, 400, outer));
}

function bowl(h, x, z, N) {
  const B = BOWL; const dx = x - B.x, dz = z - B.z, r0 = Math.hypot(dx, dz); if (r0 > B.rimR + B.outer + 60) return h;
  const a = Math.atan2(dz, dx); const r = r0 / (1 + 0.2 * N.n(Math.cos(a) * 1.3 + 6, Math.sin(a) * 1.3 + 1) * smooth(B.shore - 10, B.shore + 60, r0)) + 18 * N.fbm(x / 58, z / 58, 3) * smooth(B.shore, B.shore + 40, r0);
  const notch = smooth(0.52, 0.2, angleGap(a, B.notch));
  const rim = lerp(B.rim + 12 * N.n(Math.cos(a) * 2 + 9, Math.sin(a) * 2), 50, notch);
  const t = clamp((r - B.shore) / (B.rimR - B.shore)); const f = t * 4; const ledge = (Math.floor(f) + smooth(0.45, 0.95, f - Math.floor(f))) / 4;
  const inside = B.floor + (rim - B.floor) * lerp(t, ledge, 0.85);
  return lerp(inside, lerp(rim, h, smooth(0, B.outer, r - B.rimR)), smooth(B.rimR - 8, B.rimR + 12, r));
}

const [TEETH_DX, TEETH_DZ] = shiftOf('windteeth'), DRAWN_MESAS = MESAS.map((m) => ({ ...m, x: m.x - TEETH_DX, z: m.z - TEETH_DZ }));
function gorge(h, x, z, N) {
  const G = GORGE; const east = smooth(G.x + 60, G.x + 190, x);
  const w = lerp(62 * N.n(x / 105 + 8, z / 105), 0, east) + 20 * N.fbm(x / 60 + 3, z / 60, 3) + 6 * N.n(x / 13, z / 13);
  const e = (Math.hypot((x - G.x) / G.rx, (z - G.z) / G.rz) - 1) * Math.min(G.rx, G.rz) + w - 60 * smooth(0.5, 1, Math.cos(Math.atan2(z - G.z, x - G.x) - 2.6));
  if (e > 30) return h;
  const wall = smooth(-15, 5, e);
  let out = lerp(G.floor + 12 * N.fbm(x / 34, z / 34, 3) + 26 * Math.exp(Math.min(0, e + 12) / 22), h, wall);
  for (const m of DRAWN_MESAS) {
    const dx = x - m.x, dz = z - m.z, d0 = Math.hypot(dx, dz); if (d0 > m.r + 70) continue;
    const a = Math.atan2(dz, dx); const lobes = 1 + 0.26 * N.n(Math.cos(a) * 1.4 + m.x, Math.sin(a) * 1.4 + m.z) + 0.09 * N.n(Math.cos(a) * 7 + m.z, Math.sin(a) * 7 + m.x);
    const d = d0 - m.r * lobes; const y = m.top + 1.6 * N.fbm(x / 14, z / 14, 2);
    const body = d < 0 ? y : y - 3 * smooth(0, 3, d) - (y - 100) * smooth(1.5, 10.5, d) - 40 * smooth(8, 34, d);
    out = smax(out, body, 4);
  }
  return out;
}

function hill(h, x, z, N) {
  const d = Math.hypot(x, z) * (1 + 0.16 * N.fbm(x / 90 + 7, z / 90, 2)); if (d > HILL.foot + 20) return h;
  const y = lerp(HILL.top, h, smooth(HILL.r, HILL.foot, d) ** 0.82); const south = smooth(-0.5, 0.5, (z + x * 0.35) / (d + 1));
  const band = 13, f = y / band + 0.25 * N.n(x / 40, z / 40); const step = (Math.floor(f) + smooth(0.3, 0.6, f - Math.floor(f))) * band;
  return lerp(y, Math.min(step, HILL.top), 0.72 * south * smooth(HILL.r, HILL.r + 20, d) * smooth(HILL.foot, HILL.foot - 40, d));
}

function cove(h, x, z, sd, N) {
  const C = COVE; const dx = x - C.x, dz = z - C.z; const d = Math.hypot(dx, dz); const s = sd + 5 * N.n(x / 34, z / 34);
  const w = smooth(C.r, C.r - 46, d) * smooth(70, 20, dx) * smooth(150, 118, dz) * smooth(-150, -112, dz); if (w <= 0 || s < C.steps[0][0]) return h;
  let y = 0; for (const [at, to] of C.steps) y = lerp(y, to, smooth(at, at + 4.5, s));
  return lerp(h, y + 0.012 * Math.max(0, s), w);
}

/** Taban + sırtlar + kıyı; hem iç hem dış ızgara için. */
function continent(seed, { isles, base, cliff: cliffs, far: farAt, turn }) {
  const N = makeNoise(seed), M = makeNoise(seed + 11); const b = [0, 0], c = [0];
  return (x, z, sd, lift = 0, soft = 1) => {
    shepard(base, x, z, 2600, b);
    const far = Math.max(0, -farAt - x, -farAt - z); const away = smooth(0, 1300, far);
    const rough = lerp(b[1], 1, away), u = x * turn[0] - z * turn[1], v = x * turn[1] + z * turn[0];
    let h = b[0] + lift + rough * (74 * (M.ridged(u / 360, v / 360, 5) - 0.42) + 9 * N.fbm(x / 85, z / 85, 4)) + 3.2 * N.fbm(x / 120, z / 120, 3);
    if (far > 0) h += away * (60 + 430 * M.ridged(x / 1900 + 4, z / 1900, 5) ** 1.5);
    shepard(cliffs, x, z, 1500, c); const cliff = lerp(c[0], 0.75, smooth(1300, 1900, Math.max(Math.abs(x), z)));
    const s = sd + soft * (11 * N.fbm(x / 95, z / 95, 3) + 9 * cliff * N.fbm(x / 26, z / 26, 3));
    const allowed = lerp(0.055 * s + 0.0011 * s * s, 1.9 * s, cliff);
    h = s > 0 ? smin(Math.max(h, 3), allowed, 4 + 7 * cliff) : Math.max(SEA_FLOOR + 5 * N.fbm(x / 70, z / 70, 3), -lerp(0.055 * -s + 0.0007 * s * s, 0.55 * -s + 2, cliff));
    for (const [ix, iz, r, top] of isles) { const d = Math.hypot(x - ix, z - iz) * (1 + 0.3 * N.fbm(x / r + ix, z / r, 3)); if (d < r * 1.7) h = Math.max(h, d < r ? top * (1 - (d / r) ** 1.6) * (0.75 + 0.5 * M.ridged(x / r, z / r, 4)) - 1 : -(d - r) * 0.5 - 1); }
    return h;
  };
}

function ridgeLift(grid, base) {
  const lift = new Grid(grid.n, grid.extent);
  for (const { w, p } of RIDGES) {
    const reach = w * 3; const { dist, val } = nearest(grid, curve(p, 14), reach);
    for (let k = 0; k < dist.length; k++) if (dist[k] < reach) lift.d[k] = Math.max(lift.d[k], (val[k] - base.d[k]) * (Math.exp(-((dist[k] / w) ** 1.25)) - 0.02));
  }
  return lift;
}

const flatten = (g, x, z, r, blend, h) => g.around(x, z, r + blend, (v, d) => lerp(h, v, smooth(r, r + blend, d)));
const meanAt = (g, x, z, r) => { let s = 0; for (let i = 0; i < 12; i++) s += g.at(x + Math.cos(i * 0.5236) * r, z + Math.sin(i * 0.5236) * r); return (s + g.at(x, z) * 4) / 16; };

function carveRiver(g, plan, N) {
  const pts = curve(plan.via, RIVER_STEP); let level = 1e9;
  const lakeAt = (x, z) => LAKES.find((l) => Math.hypot(x - l.x, z - l.z) < l.r * 1.02);
  let line = pts.map(([x, z]) => { const lake = lakeAt(x, z); level = lake ? Math.min(level, lake.level) : Math.min(level, Math.max(0, g.at(x, z) - 0.9)); return [x, z, level]; });
  for (let pass = 0; pass < 3; pass++) line = line.map((p, i) => { const a = line[Math.max(0, i - 1)][2], b = line[Math.min(line.length - 1, i + 1)][2]; return Math.abs(a - b) > 3 ? p : [p[0], p[1], (a + p[2] * 2 + b) / 4]; });
  for (let i = 1; i < line.length; i++) line[i][2] = Math.min(line[i][2], line[i - 1][2]);
  const reach = 30; const { dist, val } = nearest(g, line, reach); const taper = plan.spring ? nearest(g, line.map((p, i) => [p[0], p[1], lerp(0.35, 1, smooth(0, 40, i))]), reach).val : null;
  g.each((x, z, h, k) => {
    const d = dist[k] + 0.9 * N.n(x / 9, z / 9); if (d > reach - 2 || h < (lakeAt(x, z)?.level ?? -99)) return h; const y = val[k], half = (plan.width / 2) * (taper ? taper[k] : 1);
    if (h < 0.4 && y < 0.4) return h;
    if (d < half) return Math.min(h, y - 0.25 - 0.85 * (1 - (Math.max(0, d) / half) ** 2));
    const out = d - half; const banked = smin(h, y + 0.25 + out * 0.55 + out * out * 0.05, 1.2);
    return out < 9 ? Math.max(banked, lerp(y + 0.1 + Math.min(out, 1.5) * 0.35, banked, smooth(3, 9, out))) : banked;
  });
  return line.map((p, i) => [...p, plan.width * lerp(plan.spring ? 0.35 : 1, 1, smooth(0, 40, i))]);
}

/** Bölgelerin elle çizilmiş ve aşınmış hâli; bölge başına buradan kesilip dünyaya taşınır. */
export function drawRegions(seed, macro, fine) {
  const N = makeNoise(seed + 101), M = makeNoise(seed + 202); const rng = makeRng(seed + 303); const land = continent(seed, DRAWN);
  const sea = coastField(COAST, 385, DRAW_EXTENT);
  const base = new Grid(macro, DRAW_EXTENT); const tmp = [0, 0]; base.each((x, z) => shepard(BASE, x, z, 2600, tmp)[0]);
  const lift = ridgeLift(base, base);
  const g = new Grid(macro, DRAW_EXTENT).each((x, z) => {
    const wx = x + 24 * N.fbm(x / 150, z / 150, 3), wz = z + 24 * N.fbm(x / 150 + 40, z / 150, 3);
    let h = land(x, z, sea.at(x, z), lift.at(wx, wz) * (1 + 0.24 * M.fbm(x / 75, z / 75, 3)));
    for (const [kx, kz, r, top] of KNOLLS) { const d = Math.hypot(x - kx, z - kz) / r; if (d < 1.8) h = Math.max(h, lerp(h, top, Math.exp(-d * d * 1.6))); }
    return volcano(bowl(hill(h, x, z, N), x, z, N), x, z, N);
  });
  const strength = (x, z, h) => (h < 0.5 ? 0 : clamp(0.22 + (h - 40) / 130) * smooth(60, 210, Math.hypot(x, z - 560)) * smooth(110, 190, Math.hypot(x - 700, z - 670)));
  // Önce kaba ızgarada büyük vadiler, sonra ince ızgarada oluklar.
  const rough = new Grid(Math.max(65, (macro - 1) / 4 + 1), DRAW_EXTENT).each((x, z) => g.at(x, z)), before = new Grid(rough.n, DRAW_EXTENT, rough.d.slice());
  erode(rough, rng, strength); rough.each((x, z, h, k) => h - before.d[k]);
  g.each((x, z, h) => h + rough.cubic(x, z));
  erode(g, rng, strength);

  return new Grid(fine, DRAW_EXTENT).each((x, z) => {
    let h = g.cubic(x, z); const sd = sea.at(x, z);
    h = cove(h, x, z, sd, N); h = gorge(h, x, z, N);
    const slope = g.slope(x, z); const rocky = smooth(0.55, 1.1, slope);
    if (rocky > 0 && h > 1) { const band = 7.5, t = h / band + 0.7 * N.fbm(x / 55, z / 55, 2); h = lerp(h, h + (smooth(0.25, 0.75, t - Math.floor(t)) - (t - Math.floor(t))) * band, 0.6 * rocky); }
    return h + (0.12 + 1.1 * rocky) * M.fbm(x / 9, z / 9, 3) * smooth(0.2, 2, Math.abs(h));
  });
}

/** `size` çizim karesinin çözünürlüğüdür; dünya karesi aynı hücre boyunu kullanır. */
export function buildWorld(seed, { macro = 1025, fine = 2049 } = {}) {
  const scaled = (n) => Math.round(((n - 1) * EXTENT) / DRAW_EXTENT) + 1; const N = makeNoise(seed + 101), land = continent(seed, WORLD);
  const sea = coastField(WORLD_COAST, 289, EXTENT);
  const f = joinRegions(drawRegions(seed, macro, fine), land, sea, seed, makeRng(seed + 404), scaled(macro), scaled(fine));

  const wave = carriedField((x, z) => N.n(x / 17, z / 17));
  for (const l of LAKES) {
    const lobes = carriedField((x, z) => N.fbm(x / (l.r * 0.7), z / (l.r * 0.7), 2)), wobble = (x, z) => 1 + 0.16 * lobes(x, z);
    // Kara suyun çevresi oyuklu kaya duvarı, ötekilerin yumuşak kıyı.
    const bank = (out, x, z) => l.level + 0.3 + (l.dark === 1 ? out * 1.5 + 9 * Math.max(0, wave(x, z)) * smooth(1, 9, out) + 5 * smooth(5, 9, out) : out * 0.5 + out * out * 0.08);
    f.around(l.x, l.z, l.r * 1.7, (h, d, x, z) => { const q = d / (l.r * wobble(x, z)), out = (q - 1) * l.r; return q < 1 ? Math.min(h, l.level - l.depth * smooth(1, 0.55, q) - 0.15) : Math.min(Math.max(h, l.level + 0.3 + out * 0.05), bank(out, x, z)); });
  }
  const rivers = RIVERS.map((r) => ({ id: r.id, pts: carveRiver(f, r, N) }));

  const heights = {};
  const settle = (p) => { heights[p.id] = p.h ?? meanAt(f, p.x, p.z, p.r * 0.6); if (!p.ice) flatten(f, p.x, p.z, p.r, p.blend ?? 10, heights[p.id]); };
  { const a = CAUSEWAY.from, b = CAUSEWAY.to; const { dist } = nearest(f, [[...a, 0], [...b, 0]], 20); f.each((x, z, h, k) => (dist[k] < 14 ? Math.max(h, lerp(CAUSEWAY.h, h, smooth(CAUSEWAY.width / 2, CAUSEWAY.width / 2 + 3, dist[k]))) : h)); }
  PADS.forEach(settle);
  for (const m of MESAS) heights[m.id] = m.top;
  const { roads, bridges, settle: settleRoads } = layRoads(f, rivers, N);

  const small = [...ANCHORS.map((a) => ({ ...a, r: 1.6 })), ...DISCOVERIES.map((d) => ({ ...d, r: 2.6 }))].filter((a) => !a.ice && !PADS.some((p) => !p.ice && Math.hypot(p.x - a.x, p.z - a.z) < p.r - 1));
  for (const a of small) flatten(f, a.x, a.z, a.r, 7, Math.max(0.8, meanAt(f, a.x, a.z, a.r)));
  settleRoads();

  const outerSea = coastField(WORLD_COAST, 257, OUTER_EXTENT);
  const outer = new Grid(257, OUTER_EXTENT).each((x, z) => land(x, z, outerSea.at(x, z), 0, 0));
  const edge = EXTENT / 2;
  f.each((x, z, h) => { const d = edge - Math.max(Math.abs(x), Math.abs(z)); return d > 190 ? h : lerp(outer.at(x, z), h, smooth(6, 190, d)); });
  return { fine: f, outer, rivers, roads, bridges, heights, seed };
}
