/** Halkanın döşemesi: ortada yıldız madalyon, çevresinde halka halka elle yontulmuş levhalar. Tek ağdır. */
import { BufferAttribute, BufferGeometry, Color, Mesh, Vector2 } from 'three';
import type { Rng } from '../../contracts';
import { fbm2, noise2 } from '../../core/noise';
import { createRng } from '../../core/rng';
import { paintMaterial } from '../../render';
import { INLAY } from './inlay';
import { FLOOR } from './ground';

const SEED = 73;
/** Levha arası, köşe yuvarlağı, pahın eni ve derinliği, m. */
const JOINT = 0.022, CORNER = 0.13, BEVEL = 0.045, SOFT = 0.17, DEEP = 0.17;
/** Levha üstünün oynadığı yükseklik ve yatıklığı. */
const LIFT = [-0.022, 0.006] as const, TILT = 0.055;
const STONE = { long: 1.35, rows: [0.78, 1.08, 0.66, 0.94, 1.16, 0.72] }, MISSING = 0.035;
const STAR = { waist: 1.15, tip: INLAY.rings[0]!.r - INLAY.rings[0]!.wide / 2 };
const PALE = ['#cdbd9f', '#d8c8a8', '#c3b4a0', '#b9ad9d', '#cbb48c', '#c9bfae'].map((c) => new Color(c)), DUSK = ['#8f869a', '#9b8f98', '#857f8f'].map((c) => new Color(c)), OCHRE = ['#c09a5e', '#b58f62', '#a9946a'].map((c) => new Color(c));
const MOSS = new Color('#6f7a3c'), EARTH = new Color('#6a5442'), SUNNY = new Color('#f1dcae'), VIOLET = new Color('#8d7f9c');
const QUARTER = Math.PI / 4;

const polar = (r: number, a: number): Vector2 => new Vector2(Math.cos(a) * r, Math.sin(a) * r);
const pick = <T>(rng: Rng, from: readonly T[]): T => from[Math.floor(rng.next() * from.length)]!;
/** Çoğu soluk kireçtaşı; arada akşam moru ve okra. */
const anyTone = (rng: Rng): Color => { const k = rng.next(); return k < 0.68 ? pick(rng, PALE) : k < 0.86 ? pick(rng, DUSK) : pick(rng, OCHRE); };

class Slabs {
  private readonly at: number[] = [];
  private readonly normal: number[] = [];
  private readonly color: number[] = [];
  private readonly index: number[] = [];
  private readonly tone = new Color();

  constructor(private readonly rng: Rng) {}

  /** Köşeleri yuvarlanmış, kenarı hafif dalgalı levha. `corners` aradaki boşluk düşülmüş anahattır. */
  slab(corners: readonly Vector2[], base: Color): void {
    const { rng } = this, edge = this.outline(corners), n = edge.length, mid = edge.reduce((sum, p) => sum.add(p), new Vector2()).divideScalar(n), from = this.at.length / 3;
    const top = rng.range(LIFT[0], LIFT[1]), tx = rng.range(-TILT, TILT), tz = rng.range(-TILT, TILT), shade = rng.range(0.86, 1.1), damp = fbm2(mid.x * 0.16, mid.y * 0.16, SEED + 2, 3);
    const layer = (inset: number, y: number, out: number, up: number, grime: number): void => edge.forEach((p) => {
      const dx = p.x - mid.x, dz = p.y - mid.y, l = Math.hypot(dx, dz) || 1, k = Math.max(0.12, 1 - inset / l);
      this.vertex(mid.x + dx * k, y, mid.y + dz * k, (dx / l) * out + tx, up, (dz / l) * out + tz, base, shade, damp, grime);
    });
    layer(0, -DEEP, 1, 0.15, 1); layer(0, top - BEVEL * 0.8, 1, 0.55, 0.8); layer(BEVEL, top - 0.004, 0.3, 1, 0.42); layer(SOFT, top, 0.05, 1, 0.08);
    this.vertex(mid.x, top + 0.003, mid.y, tx, 1, tz, base, shade * 1.03, damp, 0);
    for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) { const a = from + k * n + i, b = from + k * n + ((i + 1) % n); this.index.push(a, a + n, b, b, a + n, b + n); }
    for (let i = 0; i < n; i++) this.index.push(from + 3 * n + i, from + 4 * n, from + 3 * n + ((i + 1) % n));
  }

  private outline(corners: readonly Vector2[]): Vector2[] {
    const out: Vector2[] = [], n = corners.length;
    corners.forEach((c, i) => {
      const a = corners[(i + n - 1) % n]!, b = corners[(i + 1) % n]!, cut = CORNER * this.rng.range(0.5, 1.3), toA = a.clone().sub(c), toB = b.clone().sub(c), before = c.clone().addScaledVector(toA, Math.min(0.32, cut / toA.length())), after = c.clone().addScaledVector(toB, Math.min(0.32, cut / toB.length()));
      out.push(before, before.clone().add(after).multiplyScalar(0.25).addScaledVector(c, 0.5), after);
      const half = c.clone().add(b).multiplyScalar(0.5), side = new Vector2(-toB.y, toB.x).normalize(); out.push(half.addScaledVector(side, this.rng.range(0, 0.03)));
    });
    return out;
  }

  private vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, base: Color, shade: number, damp: number, grime: number): void {
    const l = Math.hypot(nx, ny, nz), stain = noise2(x * 0.9, z * 0.9, SEED), r = Math.hypot(x, z); this.at.push(x, y, z); this.normal.push(nx / l, ny / l, nz / l);
    const moss = Math.max(0, damp * 1.6 + 0.16 + stain * 0.3 + Math.max(0, r - 11) * 0.045) * (0.3 + grime);
    this.tone.copy(base).multiplyScalar(shade * (1 + stain * 0.13)).lerp(SUNNY, Math.max(0, noise2(x * 0.35, z * 0.35, SEED + 4)) * 0.45).lerp(VIOLET, Math.max(0, noise2(x * 0.27, z * 0.27, SEED + 6)) * 0.4)
      .lerp(EARTH, grime * 0.55).lerp(MOSS, Math.min(0.75, moss));
    this.color.push(this.tone.r, this.tone.g, this.tone.b);
  }

  build(): BufferGeometry {
    const g = new BufferGeometry(); for (const [name, data] of [['position', this.at], ['normal', this.normal], ['color', this.color]] as const) g.setAttribute(name, new BufferAttribute(new Float32Array(data), 3));
    g.setIndex(this.index); return g;
  }
}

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
  const rng = createRng(SEED), out = new Slabs(rng), [heart, middle, rim] = INLAY.rings, after = (r: { r: number; wide: number }): number => r.r + r.wide / 2, before = (r: { r: number; wide: number }): number => r.r - r.wide / 2;
  medallion(out, rng); band(out, rng, after(heart), before(middle), true, anyTone); band(out, rng, after(middle), before(rim), false, anyTone);
  band(out, rng, after(rim), FLOOR.stone + 0.25, false, (r) => pick(r, r.next() < 0.75 ? DUSK : PALE));
  const mesh = new Mesh(out.build(), paintMaterial({ vertexColors: true, brush: 1, brushScale: 1.5, rim: 0.25, moss: 0.3 })); mesh.name = 'döşeme'; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; return mesh;
}
