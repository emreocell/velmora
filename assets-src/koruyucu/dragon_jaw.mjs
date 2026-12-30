/** Ejderin ağzı: kapalı gagayı ağız çizgisinden keser, damak, dil ve dişle doldurur. */
import { partsOf, step } from './dragon_path.mjs';

const PIVOT = [0, 14.5, -4.5], PITCH = 37 * Math.PI / 180, C = Math.cos(PITCH), S = Math.sin(PITCH);
/** Model uzayından baş uzayına (x yan, y üst, -z burun). */
export const toHead = ([x, y, z]) => { const a = y - PIVOT[1], b = z - PIVOT[2]; return [x, a * C - b * S, a * S + b * C]; };
toHead.back = ([x, y, z]) => [x, PIVOT[1] + y * C + z * S, PIVOT[2] - y * S + z * C];
const seam = (z) => -0.52 + 0.1 * Math.sin((z + 1.2) * 1.5) - 0.3 * step(-3.6, -5, z);
/** Çenenin oynayan boyu: menteşede sıfırdan başlar, kancalı gaga ucuna varmadan biter. */
const HINGE = [-0.75, -1.7], HOOK = -4.98, CHIN = { y: -0.72, z: -0.9 };
/** Çene altındaki sakal ve diken çeneyle iner. */
export const jawOf = (mid) => { const [, y, z] = toHead(mid); return y < CHIN.y && z < CHIN.z && z > -5; };
jawOf.share = (i, { depth }) => step(HINGE[0], HINGE[1], depth.get(i));

/** Başın ana parçasını ağız çizgisinde keser; `splitJaw.edge` alt köşeleri ve kesik kenarı tutar. */
export function splitJaw(g) {
  const { POSITION: P } = g.fields, list = partsOf(P.data, g.index).filter((l) => l.length > 1200 && l.every((i) => Math.hypot(...toHead(P.data.slice(i * 3, i * 3 + 3))) < 6.6)).sort((a, b) => b.length - a.length)[0], head = new Set(list);
  const place = (i) => toHead(P.data.slice(i * 3, i * 3 + 3)), side = new Map(), value = (i) => { if (!side.has(i)) { const [, y, z] = place(i); side.set(i, z < HOOK ? Math.max(0.01, y - seam(z)) : y - seam(z)); } return side.get(i); };
  const edge = { low: [], depth: new Map(), rim: [] }, twin = new Map(), kept = [], count = () => P.data.length / 3;
  const copy = (i) => { const n = count(); for (const f of Object.values(g.fields)) f.data.push(...f.data.slice(i * f.wide, (i + 1) * f.wide)); return n; };
  const lower = (i) => { if (!twin.has(i)) { const n = copy(i); twin.set(i, n); edge.low.push(n); edge.depth.set(n, place(i)[2]); } return twin.get(i); };
  const cuts = new Map(), cut = (a, b) => {
    const key = a < b ? `${a}|${b}` : `${b}|${a}`;
    if (!cuts.has(key)) {
      const t = value(a) / (value(a) - value(b)), n = copy(a);
      for (const f of Object.values(g.fields)) if (f.type !== 'VEC4' || f.normalized) for (let k = 0; k < f.wide; k++) f.data[n * f.wide + k] = f.data[a * f.wide + k] * (1 - t) + f.data[b * f.wide + k] * t;
      side.set(n, 0); edge.rim.push(place(n));
      cuts.set(key, n);
    }
    return cuts.get(key);
  };
  for (let i = 0; i < g.index.length; i += 3) {
    const t = g.index.slice(i, i + 3);
    if (!head.has(t[0])) { kept.push(...t); continue; }
    const low = t.filter((v) => value(v) < 0).length;
    if (!low) { kept.push(...t); continue; }
    if (low === 3) { kept.push(...t.map(lower)); continue; }
    const above = [], below = [];
    for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3]; (value(a) < 0 ? below : above).push(a); if (value(a) < 0 !== value(b) < 0) { const c = cut(a, b); above.push(c); below.push(c); } }
    for (let k = 1; k + 1 < above.length; k++) kept.push(above[0], above[k], above[k + 1]);
    for (let k = 1; k + 1 < below.length; k++) kept.push(lower(below[0]), lower(below[k]), lower(below[k + 1]));
  }
  g.index = kept;
  splitJaw.edge = edge;
  console.log('çene', edge.low.length, 'kenar', edge.rim.length);
}

const ROWS = 14, ACROSS = 8, BACK = -1.25, FRONT = -4.92, TEETH = 12;
const FLESH = [0.42, 0.17, 0.13], IVORY = [0.62, 0.58, 0.5], CORE = [0.12, 0.84], CLAW = [0.77, 0.5];
/** Damak ile dil yatağı kor gibi yanar; iki sıra diş kenara dizilir. */
export function lining(g, { rim }, crown, bone) {
  const { fields } = g, first = () => fields.POSITION.data.length / 3;
  const half = (z) => { let best = 0.25; for (const [x, , q] of rim) if (Math.abs(q - z) < 0.22) best = Math.max(best, Math.abs(x)); return best; };
  const put = (p, n, uv, color, heat, low) => {
    fields.POSITION.data.push(...crown(toHead.back(p))); fields.NORMAL.data.push(0, n * C, -n * S); fields.TEXCOORD_0.data.push(...uv);
    fields.COLOR_0.data.push(...color, ...(fields.COLOR_0.wide === 4 ? [1] : []));
    fields._AUX.data.push(heat, 0, heat ? 1 : 0, 0);
    bone(low);
  };
  for (const low of [false, true]) {
    const base = first(), s = low ? -1 : 1;
    for (let j = 0; j <= ROWS; j++) for (let i = 0; i <= ACROSS; i++) {
      const z = BACK + (FRONT - BACK) * j / ROWS, u = i / ACROSS * 2 - 1, w = half(z), deep = 1 - 0.55 * j / ROWS;
      put([u * w * 0.97, seam(z) + s * (0.02 + 0.42 * deep * (1 - u * u)) + (low ? 0.26 * Math.exp(-((u / 0.34) ** 2)) * deep : 0), z], -s, [CORE[0] + 0.1 * u, CORE[1] + 0.12 * j / ROWS], FLESH, 1, low);
      if (i && j) { const a = base + (j - 1) * (ACROSS + 1) + i, b = a + ACROSS + 1; g.index.push(a - 1, a, b, a - 1, b, b - 1); }
    }
    for (const side of [-1, 1]) for (let k = 0; k < TEETH; k++) {
      const u = (k + (low ? 0.5 : 0)) / TEETH, z = FRONT + 0.1 + (BACK - 0.5 - FRONT) * u, w = half(z) * 0.93, tall = (low ? 0.42 : 0.56) * (1 - 0.45 * u) * (1 + 0.35 * Math.sin(k * 2.7)), r = 0.105 * (1 - 0.3 * u), y = seam(z), at = first();
      for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; put([side * w + Math.cos(a) * r, y + s * 0.08, z + Math.sin(a) * r * 1.3], -s, [CLAW[0], CLAW[1]], IVORY.map((v) => v * 0.8), 0, low); }
      put([side * (w - 0.05), y - s * tall, z + 0.12], -s, [CLAW[0], CLAW[1] + 0.06], IVORY, 0, low);
      for (let i = 0; i < 5; i++) g.index.push(at + i, at + (i + 1) % 5, at + 5);
    }
  }
}
