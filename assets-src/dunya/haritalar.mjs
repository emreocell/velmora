// Kurulmuş araziden boyama haritaları: karışım, ıslaklık, kıyı, yol, çukur gölgesi, bölge ağırlığı, serpme.
import { Grid, clamp, lerp, makeNoise, nearest, smooth } from './gurultu.mjs';
import { GORGE as DRAWN_GORGE } from './sekil.mjs';
import { carriedField, nearerTo } from './kita.mjs';
import { EXTENT, LAKES, MESAS, PADS, REGIONS, carried, shiftOf } from '../../src/world/layout/plan.ts';

const GORGE = carried('windteeth', DRAWN_GORGE), FROST = carried('froststrait', { x: 760, z: -590 }), FIELDS = carried('goldenfield', { x: 0, z: 620 }), [GOLD_DX, GOLD_DZ] = shiftOf('goldenfield');
const ROAD_REACH = 12, SHORE_REACH = 32, DEPTH_MAX = 25;
/** Kar bu genişlikteki eğime bakar, metre: tek oluğa değil bütün yamaca serilir. */
const SNOW_SPAN = 9;
const byte = (v) => Math.round(clamp(v) * 255);
/** Karışım 5 bitte tutulur: göz ayırt etmez, dosya yarıya iner. */
const step5 = (v) => Math.round(clamp(v) * 31) * 8;

const ell = (x, z, cx, cz, rx, rz) => Math.hypot((x - cx) / rx, (z - cz) / rz);

/** Kareli olmayan tarla parselleri: döndürülmüş, kaydırılmış hücreler. */
function parcel(x, z, N) {
  const wx = x + 14 * N.n(x / 120, z / 120), wz = z + 14 * N.n(x / 120 + 9, z / 120); const c = Math.cos(0.42), s = Math.sin(0.42); const u = (wx * c + wz * s) / 74, v = (-wx * s + wz * c) / 46;
  let best = 9, second = 9, id = 0;
  for (let j = Math.floor(v) - 1; j <= Math.floor(v) + 1; j++) for (let i = Math.floor(u) - 1; i <= Math.floor(u) + 1; i++) {
    const q = Math.imul(i + 71, 0x45d9f3b) ^ Math.imul(j + 37, 0x119de1f3), a = ((q ^ (q >>> 13)) >>> 0) / 4294967296, b = ((Math.imul(q, 0x2545f491) ^ (q >>> 9)) >>> 0) / 4294967296;
    const d = Math.max(Math.abs(u - i - 0.3 - a * 0.4), Math.abs(v - j - 0.3 - b * 0.4)); if (d < best) { second = best; best = d; id = (a * 7.13 + b * 3.71) % 1; } else if (d < second) second = d;
  }
  return { id, edge: (second - best) * 25 };
}

/** Öklid uzaklık dönüşümü (Felzenszwalb), hücre cinsinden kare. */
function distanceTo(mask, n) {
  const f = new Float64Array(n), out = new Float64Array(n * n), v = new Int32Array(n), z = new Float64Array(n + 1); for (let k = 0; k < n * n; k++) out[k] = mask[k] ? 0 : 1e12;
  const pass = (at, stride) => { for (let q = 0; q < n; q++) f[q] = out[at + q * stride]; let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20; for (let q = 1; q < n; q++) { let s; do { const p = v[k]; s = (f[q] + q * q - f[p] - p * p) / (2 * q - 2 * p); } while (s <= z[k] && k-- > 0); k++; v[k] = q; z[k] = s; z[k + 1] = 1e20; } k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; out[at + q * stride] = (q - v[k]) ** 2 + f[v[k]]; } };
  for (let i = 0; i < n; i++) pass(i, n); for (let j = 0; j < n; j++) pass(j * n, 1);
  return out;
}

function blur(src, n, r) {
  const a = new Float32Array(n * n), b = new Float32Array(n * n); const run = (from, to, at, stride) => { let s = 0; for (let q = -r; q <= r; q++) s += from[at + clamp(q, 0, n - 1) * stride]; for (let q = 0; q < n; q++) { to[at + q * stride] = s / (2 * r + 1); s += from[at + Math.min(n - 1, q + r + 1) * stride] - from[at + Math.max(0, q - r) * stride]; } };
  for (let j = 0; j < n; j++) run(src, a, j * n, 1); for (let i = 0; i < n; i++) run(a, b, i, n); return b;
}

export function paintMaps(world, seed, n = 769) {
  const half = (n + 1) / 2, N = makeNoise(seed + 404), mottle = carriedField((x, z) => N.fbm(x / 46, z / 46, 4)), sweep = carriedField((x, z) => N.fbm(x / 130 + 5, z / 130, 3)), nearFrost = nearerTo('froststrait');
  const f = world.fine; const g = new Grid(n, EXTENT); const size = n * n;
  const plane = () => new Uint8Array(size);
  const names = ['meadow', 'wheat', 'soil', 'rock', 'sand', 'snow', 'ash', 'moss']; const splat = Object.fromEntries(names.map((k) => [k, plane()]));
  const road = plane(), wet = plane(), ao = plane(), shore = plane(), depth = plane();

  const roadD = new Float32Array(size).fill(1e9), roadW = new Float32Array(size); for (const r of world.roads) { const own = nearest(g, r.pts, ROAD_REACH + 4); for (let k = 0; k < size; k++) { const d = own.dist[k] - r.width / 2; if (d < roadD[k]) { roadD[k] = d; roadW[k] = r.width; } } }
  const riverD = new Float32Array(size).fill(1e9), riverY = new Float32Array(size); for (const r of world.rivers) nearest(g, r.pts, 40, 2, riverD, riverY);

  // Kıyı uzaklığı ince ızgarada bulunur; deniz ve göller.
  const lakeLevel = (x, z) => { for (const l of LAKES) if (Math.hypot(x - l.x, z - l.z) < l.r * 1.3) return l.level; return 0; };
  const level = new Float32Array(f.n * f.n), waterMask = new Uint8Array(f.n * f.n), landMask = new Uint8Array(f.n * f.n);
  new Grid(f.n, EXTENT, new Float32Array(f.n * f.n)).each((x, z, _, k) => { level[k] = lakeLevel(x, z); waterMask[k] = f.d[k] < level[k] ? 1 : 0; landMask[k] = 1 - waterMask[k]; return 0; });
  const toWater = distanceTo(waterMask, f.n), toLand = distanceTo(landMask, f.n); let sd = new Float32Array(f.n * f.n); for (let k = 0; k < sd.length; k++) sd[k] = (Math.sqrt(toLand[k]) - Math.sqrt(toWater[k])) * f.cell; sd = new Grid(f.n, EXTENT, blur(sd, f.n, 1));

  const h = new Float32Array(size); g.each((x, z, _, k) => (h[k] = f.at(x, z)));
  const cav = [2, 6, 18].map((r) => blur(h, n, r)); const tree = new Grid(half, EXTENT), rockS = new Grid(half, EXTENT), flower = new Grid(half, EXTENT);
  const weights = regionWeights(N);

  const local = (x, z) => {
    const y = f.at(x, z), s = f.slope(x, z, 2.2), n1 = mottle(x, z), n2 = sweep(x, z);
    const frost = smooth(1.12, 0.86, ell(x, z, FROST.x, FROST.z, 470, 300) + 0.16 * n2 + 0.05 * n1) * smooth(-24, 14, nearFrost(x, z) + 30 * n1), high = smooth(226, 286, y + 26 * n1) * (1 - weights.ash(x, z));
    const p = parcel(x - GOLD_DX, z - GOLD_DZ, N); const fields = smooth(1.04, 0.94, ell(x, z, FIELDS.x, FIELDS.z, 350, 285) + 0.2 * n2) * smooth(0.3, 0.2, s);
    return { y, s, n1, n2, frost, high, p, fields };
  };
  const padNear = (x, z, m) => PADS.some((p) => p.kind !== 'arena' && Math.hypot(x - p.x, z - p.z) < p.r + m);

  g.each((x, z, _, k) => {
    const { y, s, n1, n2, frost, high, p, fields } = local(x, z); const sdHere = sd.at(x, z); const w = Object.fromEntries(names.map((q) => [q, 0]));
    const cavity = clamp(0.5 + (y - cav[0][k]) / 3) * 0.3 + clamp(0.5 + (y - cav[1][k]) / 12) * 0.35 + clamp(0.5 + (y - cav[2][k]) / 44) * 0.35;
    const river = riverD[k] - 3.5;
    const damp = Math.max(smooth(12, 0, river), smooth(9, 0, -sdHere) * (y < 4 || lakeLevel(x, z) > 0 ? 1 : 0), 0.7 * smooth(0.5, 0.36, cavity) * smooth(0.7, 0.2, s));
    const beach = lakeLevel(x, z) > 0 ? 0 : smooth(5.2, 1.6, y + 1.6 * n1) * smooth(0.62, 0.36, s) * smooth(60, 20, -sdHere);
    w.meadow = 1; const lay = (name, a) => { for (const q of names) w[q] *= 1 - a; w[name] += a; };
    lay('soil', 0.55 * smooth(0.36, 0.6, s + 0.2 * n1) + 0.35 * smooth(0.25, 0.6, n1) * smooth(0.12, 0.3, s));
    lay('moss', clamp(weights.library(x, z) * (0.75 + 0.5 * n1) + damp * 0.6 * (1 - fields)));
    if (fields > 0 && !padNear(x, z, 3)) { const inner = smooth(1.2, 3, p.edge) * fields * smooth(5, 9, river) * smooth(0, 3, roadD[k]); if (p.id < 0.62) lay('wheat', inner); else if (p.id < 0.76) lay('soil', inner * 0.9); }
    lay('ash', clamp(weights.ash(x, z) * 1.15 + 0.3 * n1 * weights.ash(x, z)));
    lay('rock', smooth(0.6, 0.98, s + 0.22 * n1));
    // Yanardağın dış eteği: rüzgârın süpürdüğü kül kuşakları ve oyuklara tutunan yosun, tek renk duvarı böler.
    const skirt = weights.ash(x, z) * smooth(0.45, 0.75, s);
    lay('ash', skirt * smooth(0, 0.22, n2 - 0.4 * n1)); lay('moss', 0.75 * skirt * smooth(0.02, 0.24, n1) * smooth(1.7, 1.1, s) * smooth(230, 170, y));
    lay('sand', beach); if (y < -0.2 && lakeLevel(x, z) === 0) lay('rock', smooth(0.2, 0.6, n1 + 0.3 * s) * 0.8);
    lay('snow', Math.max(frost, high) * smooth(1.45, 0.8, 0.3 * s + 0.7 * f.slope(x, z, SNOW_SPAN) + 0.3 * n1) * smooth(-2.4, -1.2, y));
    for (const q of names) splat[q][k] = step5(w[q]);
    road[k] = byte(1 - clamp((roadD[k] + 3) / ROAD_REACH)); wet[k] = step5(damp); ao[k] = Math.round(clamp(0.5 + (cavity - 0.5) * 1.25) * 63) * 4;
    shore[k] = byte(0.5 + sdHere / (2 * SHORE_REACH)); depth[k] = byte(Math.sqrt(clamp((lakeLevel(x, z) - y) / DEPTH_MAX)));
    return 0;
  });

  tree.each((x, z, _, k) => {
    const { y, s, n1, n2, frost, p, fields } = local(x, z); const at = (a) => a[Math.round((z - g.o) / g.cell) * n + Math.round((x - g.o) / g.cell)]; const level = lakeLevel(x, z);
    const dry = y > level + 0.8 && at(riverD) > 6 && at(roadD) > 2.5 && !padNear(x, z, 2) && !MESAS.some((m) => Math.hypot(x - m.x, z - m.z) < m.r * 0.75); const steep = smooth(0.85, 0.5, s); const ash = weights.ash(x, z), lib = weights.library(x, z), gorge = smooth(1.25, 1, ell(x, z, GORGE.x, GORGE.z, GORGE.rx, GORGE.rz));
    const grove = smooth(0.02, 0.26, n1 + 0.5 * n2) * smooth(0, 0.16, s + 0.12 * n1), hedge = fields * smooth(1.6, 0.6, p.edge) * 0.5;
    // Yamaç örtüsü: ağaçlık eteklerde sık, kayalıkta çalıya kalır.
    const brow = 0.6 * smooth(0.16, 0.34, s) * smooth(1.15 + 0.35 * ash, 0.75 + 0.35 * ash, s) * smooth(-0.2, 0.12, n1 - 0.3 * n2);
    const t = Math.max(grove * 0.8, hedge, lib * (0.55 + 0.5 * n1), smooth(22, 6, at(riverD)) * 0.35) * (fields > 0.4 && p.edge > 2 ? 0 : 1);
    flower.d[k] = dry ? clamp(0.25 + n1 + 0.5 * n2) * smooth(0.5, 0.25, s) * (1 - ash) * (1 - frost) * (fields > 0.5 && p.id < 0.76 ? 0.25 : 1) : 0;
    rockS.d[k] = y > level - 0.6 && at(roadD) > 1.5 && !padNear(x, z, 0) ? clamp(smooth(0.35, 0.8, s) * 0.7 + smooth(9, 3, at(riverD)) * 0.5 + ash * (0.25 + 0.5 * smooth(-0.1, 0.25, n1)) + 0.4 * smooth(0.35, 0.6, n1)) * smooth(1.5, 0.9, s) : 0;
    return dry ? clamp(Math.max(t * steep * (1 - 0.93 * ash), brow * (1 - 0.25 * ash)) * (1 - 0.65 * frost) * (1 - gorge) * smooth(300, 230, y)) : 0;
  });
  const to8 = (grid) => Uint8Array.from(grid.d, (v) => step5(v));
  const m = (n + 3) / 4, rg = new Grid(m, EXTENT); const regions = REGIONS.map((r) => { const out = new Uint8Array(m * m), nearer = nearerTo(r.id); rg.each((x, z, _, k) => { out[k] = byte(smooth(1.3, 0.85, ell(x, z, r.x, r.z, r.rx, r.rz) + 0.1 * N.fbm(x / 90, z / 90, 2)) * smooth(-56, 22, nearer(x, z))); return 0; }); return [r.id, m, out]; });
  // Çayır taşınmaz: ötekilerin toplamından artandır.
  return [...names.slice(1).map((k) => [k, n, splat[k]]), ['road', n, road], ['wet', n, wet], ['ao', n, ao], ['shore', n, shore], ['depth', n, depth], ['tree', half, to8(tree)], ['rocks', half, to8(rockS)], ['flower', half, to8(flower)], ...regions];
}

function regionWeights(N) {
  const by = (id) => REGIONS.find((r) => r.id === id); const a = by('ashcrown'), l = by('rootlibrary');
  const nearAsh = nearerTo('ashcrown'), nearRoot = nearerTo('rootlibrary'), ashy = carriedField((x, z) => N.fbm(x / 80, z / 80, 3)), mossy = carriedField((x, z) => N.fbm(x / 70, z / 70, 3));
  return {
    ash: (x, z) => { const e = ell(x, z, a.x, a.z, a.rx, a.rz); if (e > 1.6) return 0; const n = ashy(x, z); return smooth(1.32, 0.92, e + 0.2 * n) * smooth(-24, 14, nearAsh(x, z) + 30 * n); },
    library: (x, z) => { const e = ell(x, z, l.x, l.z, l.rx, l.rz); if (e > 1.6) return 0; const n = mossy(x, z); return smooth(1.25, 0.8, e + 0.2 * n) * smooth(-40, 10, nearRoot(x, z) + 30 * n); },
  };
}
