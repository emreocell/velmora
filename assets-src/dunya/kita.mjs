// Bölgeleri çizim karesinden dünyadaki yerlerine taşır, aralarındaki araziyi kurar.
import { Grid, clamp, curve, lerp, makeNoise, nearest, smin, smooth } from './gurultu.mjs';
import { erode } from './asindirma.mjs';
import { BASE, CLIFF } from './sekil.mjs';
import { ANCHORS, DISCOVERIES, EXTENT, PADS, REGIONS, carried, shiftOf } from '../../src/world/layout/plan.ts';

/** Bölge elipsinin bu payı ve bütün durakları değişmeden gelir; ondan ötesi FADE metrede ara araziye karışır. */
const CORE = 0.9, FADE = 58, EDGE_WOBBLE = 26;
/** Bölge çizimi bu uzaklıktan sonra ara araziye söz vermez; KITA: hiçbir bölgeye yakın olmayan yerin payı. */
const REACH = 330, CONTINENT_AT = 150;
const SPOT_RADIUS = 14;
/** Sırttan ovaya inen kolların payı ve aralığı, metre. */
const SPUR = 0.8, SPUR_SPAN = 150;

const c = (id, list) => list.map(([x, z, ...rest]) => { const p = carried(id, { x, z }); return [p.x, p.z, ...rest]; });
/** Kara poligonu, dünya koordinatında; koy ve boğaz kıyıları bölgeleriyle gelir, güneybatıda koy oyulur. */
export const COAST = [
  [7000, -5200], [4000, -2400], [2300, -1150],
  ...c('froststrait', [[1650, -1010], [1290, -850], [1090, -742], [930, -706], [760, -684], [610, -672], [500, -640], [450, -585], [462, -510], [520, -446], [606, -424], [700, -418], [820, -400], [950, -372], [1080, -330]]),
  [950, 44], ...c('mirrorcove', [[1092, 470], [1010, 512], [905, 540], [830, 584], [796, 645], [806, 716], [848, 782], [930, 818], [1010, 822], [1070, 812], [1086, 844], [1040, 880], [960, 916], [860, 968], [730, 1012], [600, 1036]]),
  [402, 742], [300, 806], [190, 856], [80, 884], [-60, 888], [-190, 862], [-300, 880], [-392, 850], [-440, 770], [-500, 690], [-600, 640], [-700, 652], [-790, 706], [-900, 690], [-1040, 770],
  [-1400, 900], [-2300, 1500], [-4200, 2700], [-7000, 3700], [-7000, -7000], [7000, -7000],
];
export const ISLES = [[1760, 40, 170, 120], [2500, 760, 260, 210], [1420, 1240, 130, 80], [-420, 1900, 210, 110], [3500, -520, 420, 330], [900, 2500, 300, 170], ...c('mirrorcove', [[1236, 640, 24, 34], [1262, 676, 14, 22], [1204, 948, 17, 26]]), [-640, 800, 30, 52], [-540, 846, 17, 34], [-744, 868, 21, 40]];

/** Bölgeleri ayıran sırtlar: [x, z, tepe]; alçalan nokta geçittir. */
const RIDGES = [
  { w: 40, p: [[296, 240, 78], [316, 330, 104], [338, 410, 112], [356, 508, 66], [392, 580, 100], [430, 650, 74]] },
  { w: 46, p: [[-150, 330, 70], [-262, 356, 96], [-330, 420, 118], [-410, 520, 84], [-470, 600, 58]] },
  { w: 44, p: [[-190, -70, 92], [-300, -84, 138], [-420, -92, 176], [-560, -96, 204], [-720, -120, 238]] },
  { w: 42, p: [[-236, -300, 84], [-262, -420, 124], [-276, -540, 176], [-330, -650, 214]] },
  { w: 60, p: [[380, -372, 120], [480, -430, 190], [640, -480, 246], [800, -540, 262], [1000, -560, 230]] },
  { w: 96, p: [[-960, -380, 280], [-860, -560, 316], [-720, -700, 330], [-560, -800, 296], [-420, -880, 262], [-300, -1000, 250]] },
  { w: 90, p: [[430, -700, 196], [560, -790, 286], [740, -840, 320], [960, -820, 270]] },
];
/** Derelerin geniş yatağı: [x, z, taban]. */
const VALLEYS = [{ w: 62, p: [[-400, -204, 47], [-270, -212, 45], [-140, -262, 41], [-40, -270, 41], [50, -240, 40], [130, -200, 39], [208, -172, 36]] }, { w: 46, p: [[-158, 206, 48], [-118, 300, 44], [-60, 360, 40]] }];
/** Kıyı dikliği, dünya koordinatında. */
const SHORES = [[80, 890, 0], [-60, 890, 0], [260, 830, 0.15], [-300, 880, 0.5], [-440, 770, 0.8], [-600, 640, 0.95], [-790, 706, 0.9], [-1000, 760, 0.8]];

const shepard = (pts, x, z, soft, at) => { let s = 0, t = 0; for (const p of pts) { const q = (x - p[0]) ** 2 + (z - p[1]) ** 2 + soft, w = 1 / (q * q); t += w; s += w * p[at]; } return s / t; };
const reachOf = (r, x, z) => { const dx = x - r.home[0], dz = z - r.home[1], q = Math.hypot(dx / r.rx, dz / r.rz); return q <= 1 ? 0 : Math.hypot(dx, dz) * (1 - 1 / q); };
const ownerOf = (x, z) => REGIONS.reduce((a, b) => (reachOf(b, x, z) < reachOf(a, x, z) ? b : a)).id;
const carry = (list) => list.map((p) => c(ownerOf(p[0], p[1]), [p])[0]);

const CARRIERS = REGIONS.map((r) => ({ r, shift: shiftOf(r.id), spots: [...PADS.map((p) => ({ ...p, r: p.r + (p.blend ?? 10) })), ...[...ANCHORS, ...DISCOVERIES].map((p) => ({ ...p, r: SPOT_RADIUS }))].filter((p) => p.region === r.id) }));
const EDGE = makeNoise(90);
/** Bölgenin taşınan alanına uzaklık, metre; içerideyse 0. Sınır dalgalıdır, elips izi bırakmaz. */
const away = ({ r, spots }, x, z) => {
  const dx = x - r.x, dz = z - r.z, q = Math.hypot(dx / r.rx, dz / r.rz) / CORE; if (q <= 1) return 0;
  let d = Math.hypot(dx, dz) * (1 - 1 / q); d = Math.max(0, d - EDGE_WOBBLE * smooth(0, 40, d) * (0.5 + EDGE.fbm(x / 70, z / 70, 3)));
  for (const s of spots) if (d > 0) d = Math.min(d, Math.max(0, Math.hypot(x - s.x, z - s.z) - s.r));
  return d;
};
const pull = (d) => (d < REACH ? (1 / d - 1 / REACH) ** 3 : 0);

/** Çizim koordinatında yaşayan bir alanı dünyaya döker: bölge içinde aynen, arada yumuşak karışım. */
export function carriedField(fn) {
  return (x, z) => blend(x, z, fn, fn);
}
function blend(x, z, drawn, open) {
  let sum = 0, total = pull(CONTINENT_AT);
  for (const k of CARRIERS) { const d = away(k, x, z), X = x - k.shift[0], Z = z - k.shift[1]; if (d === 0) return drawn(X, Z); const w = pull(d); if (w > 0) { sum += w * drawn(X, Z); total += w; } }
  return (sum + pull(CONTINENT_AT) * open(x, z)) / total;
}

/** Bölgenin komşularına göre yakınlığı, metre: artıysa yer onundur, sıfır iki bölgenin ortasıdır. */
export function nearerTo(id) {
  const own = CARRIERS.find((k) => k.r.id === id), others = CARRIERS.filter((k) => k !== own);
  return (x, z) => { const d = away(own, x, z); let gap = REACH; for (const k of others) gap = Math.min(gap, away(k, x, z)); return gap - d; };
}

export const freedomAt = (x, z) => { let d = Infinity; for (const k of CARRIERS) d = Math.min(d, away(k, x, z)); return smooth(0, FADE, d); };

/** @param draw çizim karesindeki yükseklik ızgarası @param land kıta işlevi @param sea dünya kıyı uzaklığı */
export function joinRegions(draw, land, sea, seed, rng, macro, fine) {
  const N = makeNoise(seed + 707), M = makeNoise(seed + 808);
  const step = (g) => new Grid(g.n, EXTENT);
  const free = new Grid(macro, EXTENT).each((x, z) => freedomAt(x, z));
  const joined = new Grid(fine, EXTENT).each((x, z) => blend(x, z, (u, v) => draw.at(u, v), (u, v) => land(u, v, sea.at(u, v))));
  const g = step(free).each((x, z) => joined.at(x, z)), before = g.d.slice(), lift = step(free);
  for (const { w, p } of RIDGES) { const { dist, val } = nearest(g, curve(p, 14), w * 3); for (let k = 0; k < dist.length; k++) if (dist[k] < w * 3) lift.d[k] = Math.max(lift.d[k], (val[k] - before[k]) * (Math.exp(-((dist[k] / w) ** 1.6)) - 0.02)); }
  for (const { w, p } of VALLEYS) { const { dist, val } = nearest(g, curve(p, 14), w * 2.4); for (let k = 0; k < dist.length; k++) if (dist[k] < w * 2.4) lift.d[k] += Math.min(0, val[k] - before[k] - lift.d[k]) * smooth(w * 2.4, w * 0.35, dist[k]); }
  const cliffs = [...carry(CLIFF).filter(([x, z]) => !(z > 700 && x < 300)), ...SHORES];
  g.each((x, z, h, k) => {
    const f = free.d[k]; if (f === 0) return h; const wx = x + 14 * N.fbm(x / 90, z / 90, 3), wz = z + 14 * N.fbm(x / 90 + 40, z / 90, 3);
    let y = h + lift.at(wx, wz) * (1 + 0.34 * M.fbm(x / 60, z / 60, 3) + SPUR * (M.ridged(x / SPUR_SPAN, z / SPUR_SPAN, 3) - 0.45)) + 13 * smooth(20, 90, h) * (M.ridged(x / 210, z / 210, 4) - 0.4);
    const cliff = shepard(cliffs, x, z, 1500, 2), s = sea.at(x, z) + 22 * cliff * N.n(x / 105 + 3, z / 105) + 9 * N.fbm(x / 80, z / 80, 3) + 8 * cliff * N.fbm(x / 26, z / 26, 3);
    const allowed = lerp(0.055 * s + 0.0011 * s * s, 1.9 * s, cliff);
    y = s > 0 ? smin(Math.max(y, 3), allowed, 4 + 7 * cliff) : Math.min(y, Math.max(-34 + 5 * N.fbm(x / 70, z / 70, 3), -lerp(0.055 * -s + 0.0007 * s * s, 0.55 * -s + 2, cliff)));
    for (const [ix, iz, r, top] of ISLES) { const d = Math.hypot(x - ix, z - iz) * (1 + 0.3 * N.fbm(x / r + ix, z / r, 3)); if (d < r * 1.7) y = Math.max(y, d < r ? top * (1 - (d / r) ** 1.6) * (0.75 + 0.5 * M.ridged(x / r, z / r, 4)) - 1 : -(d - r) * 0.5 - 1); }
    return lerp(h, y, f);
  });
  // Önce kaba ızgarada geniş vadiler, sonra ince oluklar: tek ölçekli aşınma yamacı tarak gibi dişler.
  const strength = (x, z, h) => (h < 0.5 ? 0 : clamp(0.3 + (h - 40) / 130) * free.at(x, z)), wide = new Grid((macro - 1) / 4 + 1, EXTENT).each((x, z) => g.at(x, z)), smoothSide = wide.d.slice();
  erode(wide, rng, strength); wide.each((x, z, h, k) => h - smoothSide[k]); g.each((x, z, h) => h + wide.cubic(x, z));
  erode(g, rng, (x, z, h) => strength(x, z, h) * lerp(0.12, 0.6, smooth(-0.2, 0.3, N.fbm(x / 120 + 9, z / 120, 3))));
  const shape = new Grid(macro, EXTENT, g.d.slice()); g.each((x, z, h, k) => (h - before[k]) * smooth(0, 0.3, free.d[k]));
  return joined.each((x, z, h) => {
    const f = free.at(x, z); if (f === 0) return h; const y = h + g.cubic(x, z), slope = shape.slope(x, z); if (y < 1) return y;
    const rocky = smooth(0.45, 1, slope) * f, band = 7.5, t = y / band + 0.7 * N.fbm(x / 55, z / 55, 2);
    return y + (smooth(0.25, 0.75, t - Math.floor(t)) - (t - Math.floor(t))) * band * 0.6 * rocky + rocky * M.fbm(x / 9, z / 9, 3);
  });
}

/** Dış kıta için taban ve diklik noktaları, bölgeleriyle birlikte kaymış. */
export const WORLD_BASE = carry(BASE), WORLD_CLIFF = carry(CLIFF);
