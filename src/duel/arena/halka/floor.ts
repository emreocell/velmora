/** Halkanın döşemesi: ortada yıldız madalyon, çevresinde halka halka elle yontulmuş levhalar. Tek ağdır. */
import { Color, type Mesh, Vector2 } from 'three';
import type { Rng } from '../../../contracts';
import { createRng } from '../../../core/rng';
import { JOINT, Slabs } from '../slabs';
import { INLAY } from './inlay';
import { FLOOR } from './ground';

const SEED = 73;
const STONE = { long: 1.35, rows: [0.78, 1.08, 0.66, 0.94, 1.16, 0.72] }, MISSING = 0.035;
const STAR = { waist: 1.15, tip: INLAY.rings[0]!.r - INLAY.rings[0]!.wide / 2 };
const PALE = ['#cdbd9f', '#d8c8a8', '#c3b4a0', '#b9ad9d', '#cbb48c', '#c9bfae'].map((c) => new Color(c)), DUSK = ['#8f869a', '#9b8f98', '#857f8f'].map((c) => new Color(c)), OCHRE = ['#c09a5e', '#b58f62', '#a9946a'].map((c) => new Color(c));
const QUARTER = Math.PI / 4;

const polar = (r: number, a: number): Vector2 => new Vector2(Math.cos(a) * r, Math.sin(a) * r);
const pick = <T>(rng: Rng, from: readonly T[]): T => from[Math.floor(rng.next() * from.length)]!;
/** Çoğu soluk kireçtaşı; arada akşam moru ve okra. */
const anyTone = (rng: Rng): Color => { const k = rng.next(); return k < 0.68 ? pick(rng, PALE) : k < 0.86 ? pick(rng, DUSK) : pick(rng, OCHRE); };

/** Sekiz uçlu yıldız ve arasını dolduran koyu taşlar. */
function medallion(out: Slabs, rng: Rng): void {
  for (let i = 0; i < 8; i++) {
    const a = i * QUARTER, mid = a + QUARTER / 2, light = i % 2 ? OCHRE[0]! : PALE[1]!, draw = (points: readonly Vector2[]): Vector2[] => { const c = points.reduce((s, p) => s.add(p), new Vector2()).divideScalar(points.length); return points.map((p) => p.clone().addScaledVector(c.clone().sub(p).normalize(), JOINT * 1.6)); };
    const waistA = polar(STAR.waist, a - QUARTER / 2), waistB = polar(STAR.waist, mid), tip = polar(STAR.tip, a), next = polar(STAR.tip, a + QUARTER);
    out.slab(draw([new Vector2(), waistA, tip, waistB]), light);
    out.slab(draw([waistB, tip, polar(STAR.tip, a + QUARTER * 0.27), polar(STAR.tip, mid), polar(STAR.tip, a + QUARTER * 0.73), next]), pick(rng, DUSK));
  }
}

/** İki yarıçap arasındaki sıralar. `rays` ise sekiz yönde kakma ışınına yer bırakılır. */
function band(out: Slabs, rng: Rng, from: number, to: number, rays: boolean, tone: (rng: Rng) => Color): void {
  const rows: number[] = []; for (let sum = 0, i = Math.floor(rng.next() * 6); sum < to - from; i++) { const w = STONE.rows[i % STONE.rows.length]!; rows.push(w); sum += w; }
  const fit = (to - from) / rows.reduce((a, b) => a + b, 0); let inner = from;
  for (const row of rows) {
    const outer = inner + row * fit, middle = (inner + outer) / 2, n = Math.max(8, Math.round((middle * Math.PI * 2) / STONE.long / 8) * 8), per = n / 8, turn = rays ? 0 : rng.next();
    const seams = Array.from({ length: n }, (_, i) => ((i + turn + (rays && i % per === 0 ? 0 : rng.range(-0.24, 0.24))) / n) * Math.PI * 2);
    for (let i = 0; i < n; i++) {
      const last = i === n - 1, a = seams[i]!, b = last ? seams[0]! + Math.PI * 2 : seams[i + 1]!, wideA = rays && i % per === 0 ? INLAY.ray / 2 + JOINT : JOINT, wideB = rays && (i + 1) % per === 0 ? INLAY.ray / 2 + JOINT : JOINT;
      if (rng.next() < MISSING && inner > 11) continue;
      const lo = inner + JOINT, hi = outer - JOINT, bow = (hi / Math.cos((b - a) / 2) - hi) * 0.5;
      out.slab([polar(lo, a + wideA / lo), polar(hi + bow, a + wideA / hi), polar(hi + bow, b - wideB / hi), polar(lo, b - wideB / lo)], tone(rng));
    }
    inner = outer;
  }
}

export function floor(): Mesh {
  const rng = createRng(SEED), out = new Slabs(rng, { seed: SEED, damp: (x, z) => Math.max(0, Math.hypot(x, z) - 11) * 0.045 }), [heart, middle, rim] = INLAY.rings, after = (r: { r: number; wide: number }): number => r.r + r.wide / 2, before = (r: { r: number; wide: number }): number => r.r - r.wide / 2;
  medallion(out, rng); band(out, rng, after(heart), before(middle), true, anyTone); band(out, rng, after(middle), before(rim), false, anyTone);
  band(out, rng, after(rim), FLOOR.stone + 0.25, false, (r) => pick(r, r.next() < 0.75 ? DUSK : PALE));
  return out.mesh('döşeme');
}
