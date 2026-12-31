/** Elle yontulmuş taş levhalar: köşesi yuvarlak, kenarı dalgalı, pahı yumuşak. Döşemeler bundan örülür, sonuç tek ağdır. */
import { BufferAttribute, BufferGeometry, Color, Mesh, Vector2 } from 'three';
import type { Rng } from '../../contracts';
import { fbm2, noise2 } from '../../core/noise';
import { paintMaterial } from '../../render';

/** Levha arası, köşe yuvarlağı, pahın eni ve derinliği, m. */
export const JOINT = 0.022;
const CORNER = 0.13, BEVEL = 0.045, SOFT = 0.17, DEEP = 0.17;
/** Levha üstünün oynadığı yükseklik ve yatıklığı. */
const LIFT = [-0.022, 0.006] as const, TILT = 0.055;
const MOSS = new Color('#6f7a3c'), EARTH = new Color('#6a5442'), SUNNY = new Color('#f1dcae'), VIOLET = new Color('#8d7f9c');

/** `damp`: yerin fazladan yosunu; `ground`: levhanın oturduğu yükseklik, m. */
export interface Bed { seed: number; damp(x: number, z: number): number; ground?(x: number, z: number): number }

export class Slabs {
  private readonly at: number[] = [];
  private readonly normal: number[] = [];
  private readonly color: number[] = [];
  private readonly index: number[] = [];
  private readonly tone = new Color();

  constructor(private readonly rng: Rng, private readonly bed: Bed) {}

  /** Köşeleri yuvarlanmış, kenarı hafif dalgalı levha. `corners` aradaki boşluk düşülmüş anahattır. */
  slab(corners: readonly Vector2[], base: Color): void {
    const { rng } = this, edge = this.outline(corners), n = edge.length, mid = edge.reduce((sum, p) => sum.add(p), new Vector2()).divideScalar(n), from = this.at.length / 3;
    const top = rng.range(LIFT[0], LIFT[1]), tx = rng.range(-TILT, TILT), tz = rng.range(-TILT, TILT), shade = rng.range(0.86, 1.1), damp = fbm2(mid.x * 0.16, mid.y * 0.16, this.bed.seed + 2, 3);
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
    const l = Math.hypot(nx, ny, nz), stain = noise2(x * 0.9, z * 0.9, this.bed.seed); this.at.push(x, y + (this.bed.ground?.(x, z) ?? 0), z); this.normal.push(nx / l, ny / l, nz / l);
    const moss = Math.max(0, damp * 1.6 + 0.16 + stain * 0.3 + this.bed.damp(x, z)) * (0.3 + grime);
    this.tone.copy(base).multiplyScalar(shade * (1 + stain * 0.13)).lerp(SUNNY, Math.max(0, noise2(x * 0.35, z * 0.35, this.bed.seed + 4)) * 0.45).lerp(VIOLET, Math.max(0, noise2(x * 0.27, z * 0.27, this.bed.seed + 6)) * 0.4)
      .lerp(EARTH, grime * 0.55).lerp(MOSS, Math.min(0.75, moss));
    this.color.push(this.tone.r, this.tone.g, this.tone.b);
  }

  mesh(name: string): Mesh {
    const g = new BufferGeometry(); for (const [name, data] of [['position', this.at], ['normal', this.normal], ['color', this.color]] as const) g.setAttribute(name, new BufferAttribute(new Float32Array(data), 3));
    g.setIndex(this.index);
    const mesh = new Mesh(g, paintMaterial({ vertexColors: true, brush: 1, brushScale: 1.5, rim: 0.25, moss: 0.3 })); mesh.name = name; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; return mesh;
  }
}
