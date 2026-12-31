/** Taş ustası: pahlı blok, yivli sütun ve kaburga. Her taş ayrı yontulmuş ve ayrı boyanmıştır; hepsi tek ağda birleşir. */
import { BufferAttribute, BufferGeometry, Color, Euler, Matrix4, Mesh, Quaternion, Vector3 } from 'three';
import type { Rng } from '../../contracts';
import { fbm2, noise2 } from '../../core/noise';
import { paintMaterial } from '../../render';
import { COLUMN, DRUM, LEDGE, LYING, SLAB, type Stand, type StandKind } from './stands';

/** Anıt taşın kırık tepesinin eğimi, boya oranla. */
const SPLIT = 0.3;
/** Pahın ve köşe kırığının payı, m. */
const BEVEL = 0.07, CHIP = 0.05;
const FLUTES = 14, SIDES = FLUTES * 3;
const SUNNY = new Color('#f3dfb4'), VIOLET = new Color('#86789a'), MOSS = new Color('#66743a'), EARTH = new Color('#5f4c40'), OCHRE = new Color('#bd9560');
export interface Tones { readonly stone: readonly string[]; /** Yosunun payı, 0..1. */ readonly moss: number }
const AXES = [0, 1, 2] as const;
const p = new Vector3(), n = new Vector3(), q = new Quaternion(), e = new Euler(), WHOLE = new Quaternion(), p2 = new Vector3(), h2 = new Vector3(), frame = new Matrix4();
const basis = (x: Vector3, y: Vector3, z: Vector3): Matrix4 => frame.makeBasis(x, y, z);

export class Masonry {
  private readonly at: number[] = [];
  private readonly normal: number[] = [];
  private readonly color: number[] = [];
  private readonly index: number[] = [];
  private readonly stone: readonly Color[];
  private readonly tone = new Color();
  private shade = 1;
  private readonly base = new Color();

  constructor(private readonly rng: Rng, private readonly tones: Tones, private readonly ground: (x: number, z: number) => number = () => -Infinity) { this.stone = tones.stone.map((c) => new Color(c)); }

  private dye(): void { this.base.copy(this.stone[Math.floor(this.rng.next() * this.stone.length)]!); this.shade = this.rng.range(0.86, 1.1); }
  /** `worn`: 0 yüzün ortası, 1 kenar ve derz. */
  private vertex(x: number, y: number, z: number, normal: Vector3, worn: number): number {
    const { x: nx, y: ny, z: nz } = normal; this.at.push(x, y, z); this.normal.push(nx, ny, nz);
    const u = x + z * 0.35, v = y + z * 0.2, stain = noise2(u * 1.1, v * 1.1, 5), wash = fbm2(u * 0.3, v * 0.3, 9, 2), low = Math.max(0, 1 - (y - this.ground(x, z)) / 0.7);
    const moss = Math.max(0, wash * 1.3 + ny * 0.5 - 0.12 + low * 0.35 + stain * 0.2) * this.tones.moss;
    this.tone.copy(this.base).multiplyScalar(this.shade * (1 + stain * 0.14 - worn * 0.16)).lerp(SUNNY, Math.max(0, noise2(u * 0.5, v * 0.5, 14)) * 0.42).lerp(VIOLET, Math.max(0, noise2(u * 0.36, v * 0.36, 21)) * 0.42)
      .lerp(OCHRE, Math.max(0, noise2(u * 0.7, v * 1.6, 33) - 0.1) * 0.5).lerp(EARTH, Math.min(0.6, low * 0.5 + worn * 0.1)).lerp(MOSS, Math.min(0.72, moss));
    this.color.push(this.tone.r, this.tone.g, this.tone.b); return this.at.length / 3 - 1;
  }

  /** Kenarları pahlı, köşeleri kırık taş; `half` yarı ölçüleri. */
  block(centre: Vector3, half: Vector3, turn: Quaternion = WHOLE, bevel = BEVEL, chip = CHIP): void {
    const { rng } = this; this.dye(); const soft = Math.min(bevel, half.x * 0.4, half.y * 0.4, half.z * 0.4), corner: number[][] = [];
    for (let i = 0; i < 8; i++) {
      const s = [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1] as const, dx = rng.range(-chip, chip * 0.3), dy = rng.range(-chip, chip * 0.3), dz = rng.range(-chip, chip * 0.3), out: number[] = [];
      for (const face of AXES) {
        p.set(s[0] * (half.x + dx - (face === 0 ? 0 : soft)), s[1] * (half.y + dy - (face === 1 ? 0 : soft)), s[2] * (half.z + dz - (face === 2 ? 0 : soft))).applyQuaternion(turn).add(centre);
        n.set(s[0] * (face === 0 ? 1 : 0.16), s[1] * (face === 1 ? 1 : 0.16), s[2] * (face === 2 ? 1 : 0.16)).normalize().applyQuaternion(turn); out.push(this.vertex(p.x, p.y, p.z, n, 0.7));
      }
      corner.push(out);
    }
    const { index } = this, c = (i: number, face: number): number => corner[i]![face]!, quad = (a: number, b: number, d: number, f: number): void => { index.push(a, b, d, a, d, f); };
    // Yüzler, sonra on iki kenarın pahı, sonra köşe üçgenleri.
    quad(c(1, 0), c(3, 0), c(7, 0), c(5, 0)); quad(c(0, 0), c(4, 0), c(6, 0), c(2, 0)); quad(c(2, 1), c(6, 1), c(7, 1), c(3, 1)); quad(c(0, 1), c(1, 1), c(5, 1), c(4, 1)); quad(c(4, 2), c(5, 2), c(7, 2), c(6, 2)); quad(c(0, 2), c(2, 2), c(3, 2), c(1, 2));
    for (const [i, j, f, g] of [[0, 1, 1, 2], [2, 3, 2, 1], [4, 5, 2, 1], [6, 7, 1, 2], [0, 2, 2, 0], [1, 3, 0, 2], [4, 6, 0, 2], [5, 7, 2, 0], [0, 4, 0, 1], [1, 5, 1, 0], [2, 6, 1, 0], [3, 7, 0, 1]] as const) quad(c(i, f), c(i, g), c(j, g), c(j, f));
    for (let i = 0; i < 8; i++) { const odd = ((i & 1) + ((i >> 1) & 1) + ((i >> 2) & 1)) % 2 === 1; index.push(c(i, 0), c(i, odd ? 1 : 2), c(i, odd ? 2 : 1)); }
  }

  /** Eksen boyunca dönel gövde. `profile`: eksendeki yer, yarıçap, kenar payı. Üst ucu `broken` kadar eğri kırılır; yivlidir. */
  turned(base: Vector3, turn: Quaternion, profile: readonly (readonly [y: number, r: number, worn: number])[], flute: number, broken = 0): void {
    this.dye(); const first = this.at.length / 3, seed = this.rng.range(0, 90), lean = this.rng.range(0, Math.PI * 2), last = profile.length - 1, row = SIDES + 1;
    profile.forEach(([y, r, worn], k) => {
      const [y0, r0] = profile[Math.max(0, k - 1)]!, [y1, r1] = profile[Math.min(last, k + 1)]!, slope = -(r1 - r0) / Math.max(1e-3, Math.abs(y1 - y0) + Math.abs(r1 - r0));
      for (let i = 0; i <= SIDES; i++) {
        const a = (i / SIDES) * Math.PI * 2, deep = flute * (i % 3 === 0 ? 1 : 0), rough = noise2(Math.cos(a) * 2 + seed, y * 1.3 + Math.sin(a) * 2, 3) * 0.045 * Math.min(1, r), R = Math.max(0, r - deep * r + (r > 0.05 ? rough : 0));
        const drop = k >= last - 2 ? broken * (0.5 + 0.5 * Math.cos(a - lean) * Math.min(1, r / 0.5) + 0.35 * noise2(Math.cos(a) * 2.3 + seed, Math.sin(a) * 2.3, 8)) : 0;
        p.set(Math.cos(a) * R, y - drop, Math.sin(a) * R).applyQuaternion(turn).add(base);
        const bend = flute > 0 ? (i % 3 === 1 ? -0.42 : i % 3 === 2 ? 0.42 : 0) : 0; n.set(Math.cos(a + bend), slope, Math.sin(a + bend)).normalize().applyQuaternion(turn);
        this.vertex(p.x, p.y, p.z, n, Math.max(worn, deep > 0 ? 0.75 : 0));
      }
    });
    for (let k = 0; k < last; k++) for (let i = 0; i < SIDES; i++) { const a = first + k * row + i, b = a + row; this.index.push(a, b, a + 1, a + 1, b, b + 1); }
  }

  /** Üst üste oturmuş tamburlar, kare kaide; tepesi kırık ya da başlıklı. */
  column(x: number, y: number, z: number, radius: number, tall: number, crowned: boolean): void {
    const { rng } = this, foot = radius * 1.16, turn = (): Quaternion => q.setFromEuler(e.set(rng.range(-0.012, 0.012), rng.range(-0.05, 0.05), rng.range(-0.012, 0.012)));
    this.block(p2.set(x, y + 0.05, z), h2.set(foot, 0.2, foot), turn()); this.turned(p2.set(x, y + 0.22, z), WHOLE, [[0, radius * 1.1, 0.8], [0.07, radius * 1.16, 0.1], [0.2, radius * 1.13, 0.1], [0.27, radius * 0.98, 0.9]], 0);
    let at = y + 0.46; const top = y + tall - (crowned ? 0.75 : 0);
    while (at < top - 0.2) {
      const high = Math.min(top - at, rng.range(0.85, 1.3)), r = radius * (0.95 - 0.1 * ((at - y) / tall)), end = at + high >= top - 0.2; if (end && !crowned) { this.turned(p2.set(x, at, z), turn(), [[0, r * 0.97, 1], [0.05, r, 0.3], [high - 0.25, r * 0.985, 0], [high - 0.05, r * 0.93, 0.5], [high, r * 0.5, 0.2], [high + 0.05, 0, 0.1]], 0.085, 0.75); return; }
      this.turned(p2.set(x + rng.range(-0.02, 0.02), at, z + rng.range(-0.02, 0.02)), turn(), [[0, r * 0.95, 1], [0.05, r, 0.35], [high / 2, r * 0.995, 0], [high - 0.05, r * 0.99, 0.35], [high, r * 0.94, 1]], 0.085); at += high;
    }
    const r = radius * 0.84; this.turned(p2.set(x, at - 0.02, z), WHOLE, [[0, r, 0.9], [0.06, r * 1.1, 0.1], [0.12, r, 0.8], [0.3, r * 1.04, 0], [0.5, r * 1.3, 0.1], [0.56, r * 1.36, 0.6]], 0.05); this.block(p2.set(x, at + 0.64, z), h2.set(r * 1.42, 0.12, r * 1.42), turn());
  }

  /** Sıra sıra örülmüş duvar; `top` boy boyunca (−1..1) yüksekliği verir. Sıranın üstü tam `top`ta biter. */
  courses(x: number, y: number, z: number, yaw: number, half: number, thick: number, top: (k: number) => number, row = 0.36, long = 0.85): void {
    const { rng } = this, turn = new Quaternion(), c = Math.cos(yaw), s = Math.sin(yaw), highest = Math.max(top(-1), top(-0.5), top(0), top(0.5), top(1)), rows = Math.max(1, Math.round(highest / row)), step = highest / rows;
    for (let j = 0; j < rows; j++) {
      for (let u = -half + (j % 2 ? -long * 0.45 : 0); u < half - 0.05;) {
        const wide = long * rng.range(0.7, 1.3), a = Math.max(-half, u), b = Math.min(half, u + wide), mid = (a + b) / 2; u += wide; if (b - a < 0.14 || (j + 0.6) * step > top(mid / half)) continue;
        const out = rng.range(-0.035, 0.03), high = y + (j + 0.5) * step; turn.setFromEuler(e.set(rng.range(-0.02, 0.02), yaw + rng.range(-0.025, 0.025), rng.range(-0.015, 0.015)));
        this.block(p2.set(x + mid * c + out * s, high - (j === 0 ? 0.1 : 0), z - mid * s + out * c), h2.set((b - a) / 2 - 0.008, step / 2 - 0.006 + (j === 0 ? 0.1 : 0), thick + rng.range(-0.02, 0.03)), turn);
      }
    }
  }

  /** Eğri boyunca dizilen kama taşlar: kemer ve kubbe kaburgası. */
  rib(path: readonly Vector3[], wide: number, thick: number, side: Vector3): void {
    const turn = new Quaternion(), along = new Vector3(), up = new Vector3(), across = new Vector3();
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1]!, b = path[i]!; along.subVectors(b, a); const len = along.length(); along.divideScalar(len); up.crossVectors(along, side).normalize(); across.crossVectors(along, up);
      turn.setFromRotationMatrix(basis(along, up, across)); this.block(p2.addVectors(a, b).multiplyScalar(0.5), h2.set(len / 2 + 0.015, thick * this.rng.range(0.92, 1.05), wide * this.rng.range(0.94, 1.04)), turn, 0.05, 0.035); this.block(p2.addVectors(a, b).multiplyScalar(0.5).addScaledVector(up, -thick * 0.9), h2.set(len / 2 + 0.02, thick * 0.32, wide * 0.55), turn, 0.05, 0.02);
    }
  }

  /** Dikilmiş ya da devrilmiş anıt taş: tek parça, köşeleri aşınmış. */
  megalith(x: number, y: number, z: number, yaw: number, half: Vector3, lean: number): void {
    this.dye(); const turn = new Quaternion().setFromEuler(e.set(lean, yaw, lean * 0.6)), seed = this.rng.range(0, 90), bow = this.rng.range(-0.16, 0.16), high = this.rng.range(0, Math.PI * 2), first = this.at.length / 3, rows = 14, sides = 28, tall = half.y * 2;
    for (let j = 0; j <= rows; j++) {
      const k = j / rows, cap = Math.min(1, (1 - k) * 7) ** 0.6, belly = 1 - 0.3 * k * k + 0.1 * Math.sin(k * 4.4 + seed);
      for (let i = 0; i <= sides; i++) {
        const a = (i / sides) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), square = 1 / (Math.abs(c) ** 5 + Math.abs(s) ** 5) ** 0.2, rough = 1 + 0.26 * noise2(c * 1.4 + seed, s * 1.4 + k * 2.6, 6) + 0.09 * noise2(c * 4 + seed, s * 4 + k * 7, 7), r = square * belly * rough * cap;
        // Tepesi bir yana kırık, gövdesi hafif eğridir.
        const y1 = (k ** 0.9) * tall * (1 - SPLIT * k * k * (0.5 - 0.5 * Math.cos(a - high))) + 0.22 * noise2(c * 1.6 + seed, s * 1.6, 4) * k; p.set((c * r + bow * Math.sin(k * Math.PI)) * half.x, y1 - 0.3, s * r * half.z).applyQuaternion(turn).add(p2.set(x, y, z));
        n.set((c * Math.abs(c) ** 2.4) / half.x, k > 0.86 ? 1.5 * (k - 0.86) / 0.14 / half.x : 0.06, (s * Math.abs(s) ** 2.4) / half.z).normalize().applyQuaternion(turn); this.vertex(p.x, p.y, p.z, n, Math.max(0, noise2(c * 3 + seed, k * 6 + s * 3, 11)));
      }
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < sides; i++) { const a = first + j * (sides + 1) + i, b = a + sides + 1; this.index.push(a, b, a + 1, a + 1, b, b + 1); }
  }

  /** Dökülmüş taşlar. */
  rubble(x: number, z: number, reach: number, count: number, size: readonly [number, number]): void {
    const { rng } = this; for (let i = 0; i < count; i++) {
      const a = rng.range(0, Math.PI * 2), r = reach * Math.sqrt(rng.next()), s = rng.range(size[0], size[1]), u = x + Math.cos(a) * r, v = z + Math.sin(a) * r; q.setFromEuler(e.set(rng.range(-0.5, 0.5), rng.range(0, 6), rng.range(-0.5, 0.5)));
      this.block(p2.set(u, this.ground(u, v) + s * 0.35, v), h2.set(s, s * rng.range(0.5, 0.8), s * rng.range(0.6, 1)), new Quaternion().copy(q), s * 0.22, s * 0.16);
    }
  }

  /** Listedeki siperler; modeli olanlar (`wall`, `arch`) yerleşimden gelir. */
  stands(list: readonly Stand[]): void {
    const build: Partial<Record<StandKind, (s: Stand, y: number) => void>> = {
      column: ({ x, z }, y) => this.column(x, y, z, COLUMN.radius * 0.88, COLUMN.tall * this.rng.range(0.94, 1.06), false),
      ledge: ({ x, z, yaw }, y) => { const lost = this.rng.range(-0.6, 0.6); this.courses(x, y, z, yaw, LEDGE.half, LEDGE.thick, (k) => LEDGE.tall - (Math.abs(k - lost) < 0.16 ? 0.3 : 0)); },
      drum: ({ x, z, yaw }, y) => {
        const c = Math.cos(yaw), s = Math.sin(yaw), along = new Quaternion().setFromEuler(new Euler(0, yaw, -Math.PI / 2)); let at = -DRUM.half;
        while (at < DRUM.half - 0.1) { const high = Math.min(DRUM.half - at, this.rng.range(1, 1.5)), r = DRUM.radius, gap = at > -DRUM.half ? 0.05 : 0; this.turned(p2.set(x + (at + gap) * c, y + DRUM.radius * 0.82, z - (at + gap) * s), along, [[0, 0, 0.2], [0.01, r * 0.9, 0.5], [0.06, r, 0.3], [high / 2, r, 0], [high - gap - 0.06, r, 0.3], [high - gap - 0.01, r * 0.9, 0.5], [high - gap, 0, 0.2]], 0.085); at += high; }
      },
      slab: ({ x, z, yaw }, y) => this.megalith(x, y, z, yaw, new Vector3(SLAB.half * 1.05, SLAB.tall / 2 + 0.35, SLAB.thick * 1.25), this.rng.range(-0.08, 0.08)),
      lying: ({ x, z, yaw }, y) => { const lie = new Quaternion().setFromEuler(new Euler(0, yaw, -Math.PI / 2)); this.laid(x, y, z, lie); },
    };
    for (const s of list) build[s.kind]?.(s, this.ground(s.x, s.z));
  }
  private laid(x: number, y: number, z: number, lie: Quaternion): void {
    const from = this.at.length; this.megalith(0, 0, 0, 0, new Vector3(LYING.tall * 0.62, LYING.half + 0.15, LYING.thick), 0);
    for (let i = from; i < this.at.length; i += 3) { p.set(this.at[i]!, this.at[i + 1]! - LYING.half, this.at[i + 2]!).applyQuaternion(lie); this.at[i] = p.x + x; this.at[i + 1] = p.y + y + LYING.tall * 0.42; this.at[i + 2] = p.z + z; n.set(this.normal[i]!, this.normal[i + 1]!, this.normal[i + 2]!).applyQuaternion(lie); this.normal[i] = n.x; this.normal[i + 1] = n.y; this.normal[i + 2] = n.z; }
  }

  mesh(name: string): Mesh {
    const g = new BufferGeometry(); for (const [key, data] of [['position', this.at], ['normal', this.normal], ['color', this.color]] as const) g.setAttribute(key, new BufferAttribute(new Float32Array(data), 3));
    g.setIndex(this.index); const mesh = new Mesh(g, paintMaterial({ vertexColors: true, brush: 1, brushScale: 1.3, rim: 0.3, moss: this.tones.moss * 0.7 })); mesh.name = name; mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; return mesh;
  }
}
