/** Hız (m/sn), komşuyla karışma aralığı ve basış evreleri. Sıra ön sol, ön sağ, arka sol, arka sağ (klip.py). */
import { MathUtils as M, type AnimationAction } from 'three';
import type { Rng } from '../../contracts';

const FAST = [7 / 15, 5 / 15, 2 / 15, 0] as const;
export const GAITS = {
  yuruyus: { speed: 1.5, from: 0.15, to: 2.85, duty: 0.62, hit: [0.25, 0.75, 0, 0.5], reach: 0 },
  tiris: { speed: 3.83, from: 2.05, to: 5.25, duty: 8 / 22, hit: [0.5, 0, 0, 0.5], reach: 0 },
  eskin: { speed: 5.12, from: 4.1, to: 8.8, duty: 0.36, hit: [0.55, 0.29, 0.27, 0], reach: 0 },
  dortnal: { speed: 9.8, from: 6.3, to: 13.5, duty: 0.245, hit: FAST, reach: 0.03 },
  tamhiz: { speed: 14.29, from: 10.5, to: Infinity, duty: 0.205, hit: FAST, reach: 0.06 },
} as const;
export type Gait = keyof typeof GAITS;
export const NAMES = Object.keys(GAITS) as Gait[];
/** Eşik üstünde hızın büyük bölümünü adım boyu karşılar. Sıçrayış sıklığının üst sınırı Hz. */
const BRISK = 1.35, STRETCH = 0.22, MAX_HZ = 3.65, VARIATION = 0.018;
const CROSS = 0.2, FOLLOW = 18;

export class Stride {
  phase = 0;
  length = 0;
  stretch = 0;
  variation = 0;
  /** Hız yönetimi bittiğinde de geçiş sönene kadar bacaklar hizalı kalır. */
  active = false;
  aligned = false;
  readonly contacts = new Float64Array(4);
  /** Sıfır basış ortası, iki yana yarım döngü. */
  readonly local = new Float64Array(4);
  /** Basış yolunun yarısı, m. */ half = 0;
  reach = 0;
  private index = 0;
  private from = 0;
  private to = 0;

  constructor(private rng: Rng) { this.reset(rng); }

  reset(rng: Rng): void {
    this.rng = rng;
    this.phase = this.from = this.variation = 0;
    this.to = rng.range(-1, 1);
  }

  /** Hız aniden değişse de iki komşu klip tek saatle ilerler. */
  step(dt: number, speed: number, actions: ReadonlyMap<string, AnimationAction>): Gait {
    let target = 0;
    for (let i = 1; i < NAMES.length; i++) {
      target += M.smoothstep(speed, GAITS[NAMES[i]!].from, GAITS[NAMES[i - 1]!].to);
    }
    const change = (target - this.index) * (1 - Math.exp(-FOLLOW * dt));
    this.index = !this.active || Math.abs(target - this.index) < 1e-5 ? target : this.index + M.clamp(change, -dt / CROSS, dt / CROSS);
    this.active = true;
    const i = Math.floor(this.index), a = NAMES[i]!, b = NAMES[i + 1] ?? a, mix = this.index - i;
    const slow = GAITS[a], fast = GAITS[b], low = actions.get(a)!, high = actions.get(b)!;
    const natural = M.lerp(slow.speed, fast.speed, mix);
    const metres = M.lerp(slow.speed * low.getClip().duration, fast.speed * high.getClip().duration, mix);
    this.advance(dt, speed, natural, metres);
    const duty = M.lerp(slow.duty, fast.duty, mix);
    this.half = metres * duty * 0.5 + this.stretch * 0.05;
    this.reach = M.lerp(slow.reach, fast.reach, mix);
    for (let j = 0; j < 4; j++) {
      const gap = fast.hit[j]! - slow.hit[j]!;
      const center = slow.hit[j]! + (gap - Math.round(gap)) * mix + duty * 0.5;
      const phase = this.phase - center;
      this.local[j] = phase - Math.round(phase);
      this.contacts[j] = this.local[j]! + this.half / this.length;
    }
    return mix < 0.5 ? a : b;
  }

  private advance(dt: number, speed: number, natural: number, metres: number): void {
    const ratio = speed / natural;
    const rate = ratio <= BRISK ? ratio : BRISK + (ratio - BRISK) * STRETCH;
    this.variation = M.lerp(this.from, this.to, M.smoothstep(this.phase, 0, 1));
    const hz = Math.min(MAX_HZ, rate * natural / metres) * (1 + this.variation * VARIATION);
    this.length = speed / hz;
    this.stretch = M.smoothstep(this.length / metres, 1, 1.5);
    this.phase += dt * hz;
    if (this.phase >= 1) {
      this.phase -= 1;
      this.from = this.to; this.to = this.rng.range(-1, 1);
    }
  }

  weight(i: number): number { return Math.max(0, 1 - Math.abs(i - this.index)); }
}
