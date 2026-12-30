/** Kırık çizgi üreticisi. Sabit boyutlu tamponlara yazar; şimşek yeniden kurulurken bellek ayırmaz. */
import type { Vector3 } from 'three';
import type { Rng } from '../../contracts';

/** Her bölünmede sapma bu oranla küçülür: büyükse yumuşak kıvrım, küçükse düz çizgide ince titreme. */
const ROUGHNESS_DECAY = 0.56;

export interface Limb {
  /** 2^bits parça */ bits: number;
  /** Boya oranla sapma */ rough: number;
  width: [number, number];
  /** Açılma sırası, 0..1 */ along: [number, number];
  level: number;
}

export class PathSet {
  readonly xyz: Float32Array;
  readonly width: Float32Array;
  readonly along: Float32Array;
  readonly first: Uint16Array;
  readonly count: Uint16Array;
  readonly level: Uint8Array;
  paths = 0;
  points = 0;

  constructor(readonly maxPoints = 2600, readonly maxPaths = 220) {
    this.xyz = new Float32Array(maxPoints * 3);
    this.width = new Float32Array(maxPoints);
    this.along = new Float32Array(maxPoints);
    this.first = new Uint16Array(maxPaths);
    this.count = new Uint16Array(maxPaths);
    this.level = new Uint8Array(maxPaths);
  }

  clear(): void { this.paths = this.points = 0; }

  /** a'dan b'ye kırık çizgi. Yer kalmadıysa -1. */
  add(ax: number, ay: number, az: number, bx: number, by: number, bz: number, l: Limb, rng: Rng): number {
    const n = 1 << l.bits;
    if (this.points + n + 1 > this.maxPoints || this.paths === this.maxPaths) return -1;
    const o = this.points, p = this.xyz, id = this.paths++;
    this.first[id] = o; this.count[id] = n + 1; this.level[id] = l.level; this.points += n + 1;
    p[o * 3] = ax; p[o * 3 + 1] = ay; p[o * 3 + 2] = az;
    const e = (o + n) * 3; p[e] = bx; p[e + 1] = by; p[e + 2] = bz;
    let amp = l.rough * Math.hypot(bx - ax, by - ay, bz - az);
    for (let step = n; step > 1; step >>= 1, amp *= ROUGHNESS_DECAY) {
      const half = step >> 1;
      for (let i = half; i < n; i += step) for (let k = 0; k < 3; k++) {
        p[(o + i) * 3 + k] = (p[(o + i - half) * 3 + k]! + p[(o + i + half) * 3 + k]!) / 2 + (rng.next() - 0.5) * 2 * amp;
      }
    }
    for (let i = 0; i <= n; i++) {
      const s = i / n;
      this.width[o + i] = l.width[0] + (l.width[1] - l.width[0]) * s;
      this.along[o + i] = l.along[0] + (l.along[1] - l.along[0]) * s;
    }
    return id;
  }
}

export interface TreeStyle {
  width: number;
  rough: number;
  /** Gövdeden ayrılıp geri kavuşan teller */ strands: number;
  /** Düzey başına dal sayısı */ branches: readonly [number, number, number];
  /** Dalın ana boya oranı */ reach: number;
  /** -1 aşağı, 1 yukarı: dalların eğilimi */ lean: number;
}

const TRUNK_BITS = 6;
const LEVELS = 3;

const sprout = (set: PathSet, parent: number, level: number, s: TreeStyle, length: number, rng: Rng): void => {
  const first = set.first[parent]!, n = set.count[parent]!, p = set.xyz;
  for (let b = 0; b < s.branches[level - 1]!; b++) {
    const at = first + Math.min(n - 2, 1 + Math.floor(rng.range(0.08, 0.86) * (n - 2)));
    const a = Math.max(first, at - 3) * 3, c = Math.min(first + n - 1, at + 3) * 3, o = at * 3;
    let dx = p[c]! - p[a]!, dy = p[c + 1]! - p[a + 1]!, dz = p[c + 2]! - p[a + 2]!;
    const inv = 0.55 / (Math.hypot(dx, dy, dz) || 1), turn = rng.range(0, Math.PI * 2);
    dx = dx * inv + Math.cos(turn); dz = dz * inv + Math.sin(turn); dy = dy * inv + s.lean * rng.range(0, 0.5);
    const len = (length * s.reach * rng.range(0.45, 1.1)) / Math.hypot(dx, dy, dz);
    const w = set.width[at]! * (level === 1 ? 0.42 : 0.55), t0 = set.along[at]!;
    const id = set.add(p[o]!, p[o + 1]!, p[o + 2]!, p[o]! + dx * len, p[o + 1]! + dy * len, p[o + 2]! + dz * len,
      { bits: 6 - level, rough: s.rough * 1.15, width: [w, w * 0.12], along: [t0, Math.min(1, t0 + 0.3)], level }, rng);
    if (id >= 0 && level < LEVELS) sprout(set, id, level + 1, s, len, rng);
  }
};

/** Ana gövde, sarılan teller ve üç düzey dal. */
export const growTree = (set: PathSet, from: Vector3, to: Vector3, s: TreeStyle, rng: Rng): void => {
  const trunk = set.add(from.x, from.y, from.z, to.x, to.y, to.z, { bits: TRUNK_BITS, rough: s.rough, width: [s.width * 0.6, s.width * 1.25], along: [0, 1], level: 0 }, rng);
  if (trunk < 0) return;
  const f = set.first[trunk]!, p = set.xyz;
  for (let i = 0; i < s.strands; i++) {
    const a = f + Math.floor(rng.range(0, 44)), b = Math.min(f + (1 << TRUNK_BITS), a + Math.floor(rng.range(10, 30)));
    const w = s.width * rng.range(0.25, 0.5);
    set.add(p[a * 3]!, p[a * 3 + 1]!, p[a * 3 + 2]!, p[b * 3]!, p[b * 3 + 1]!, p[b * 3 + 2]!,
      { bits: 4, rough: 0.2, width: [w, w], along: [set.along[a]!, set.along[b]!], level: 1 }, rng);
  }
  sprout(set, trunk, 1, s, from.distanceTo(to), rng);
};
