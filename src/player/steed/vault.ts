/** Biniş ve iniş: kalçanın, iki ayağın ve iki elin at uzayındaki yolları. At uzayı: ön -z, sağ +x; sayılar sol yan içindir, sağ yan aynasıdır. */
import { Vector3 } from 'three';
import type { SaddleView } from '../figure';
import { lerp, lerpAngle, smooth } from '../maths';

/** `far`: bacağı atın üstünden aşan yan. Eller: `near` yelede, `far` eyer kaşında. */
export interface VaultView {
  /** Tabanların ve bileklerin dünyadaki hedefi [sol, sağ] ve ağırlıkları. */
  readonly feet: readonly [Vector3, Vector3]; readonly feetShare: [number, number];
  readonly hands: readonly [Vector3, Vector3]; readonly handShare: [number, number];
  /** Öne eğilme, rad. */ lean: number;
  /** 0 ayakta, 1 oturmuş; eyerin eğimi ve dörtnal duruşu bununla gelir. */ seated: number;
}
export type VaultKind = 'mount' | 'hop' | 'drop' | 'down' | 'leap';

type Point = readonly [at: number, x: number, y: number, z: number];
type Ramp = readonly (readonly [at: number, value: number])[];
interface Limb { /** Yolu. */ path: readonly Point[]; /** Kendi klibinden bu yola geçiş. */ hold: Ramp; /** Yoldan üzengiye ya da dizgine geçiş. */ hook: Ramp }
interface Move { seconds: number; /** Eyere göre kalça; ilk nokta kahramanın durduğu yerdir. */ hips: readonly Point[]; /** Attan sapan yön, rad. */ turn: Ramp; lean: Ramp; seated: Ramp; /** Atın sırtının çöküşü, m. */ dip: Ramp; near: Limb; far: Limb; mane: Limb; pommel: Limb }

/** Eyerin at uzayındaki yeri; kalçanın yerden yüksekliği, m. */
export const SEAT = new Vector3(0, 1.45, -0.06), HIP = 0.79;
const ON: Ramp = [[0, 1]], OFF: Ramp = [[0, 0]];
const MANE: readonly Point[] = [[0, -0.05, 1.63, -0.46]];

export const MOVES: Record<VaultKind, Move> = {
  mount: {
    seconds: 1.05,
    hips: [[0, 0, 0, 0], [0.16, -0.56, -0.67, 0.02], [0.34, -0.52, -0.6, 0.02], [0.52, -0.42, -0.08, 0], [0.66, -0.24, 0.24, -0.06], [0.78, -0.07, 0.2, -0.05], [0.92, 0, -0.03, 0], [1, 0, 0, 0]],
    turn: [[0, -0.9], [0.2, -1.2], [0.46, -0.95], [0.68, -0.35], [0.86, 0]], lean: [[0, 0], [0.2, 0.12], [0.5, 0.42], [0.68, 0.5], [0.88, 0.12], [1, 0]], seated: [[0.76, 0], [1, 1]],
    dip: [[0.24, 0], [0.42, -0.02], [0.8, -0.012], [0.93, -0.05], [1, -0.03]],
    near: { path: [[0, -0.42, 0.86, -0.18]], hold: [[0.12, 0], [0.27, 1]], hook: ON },
    far: { path: [[0.34, -0.52, 0.04, 0.16], [0.46, -0.52, 0.42, 0.42], [0.57, -0.42, 1.24, 0.76], [0.67, -0.06, 1.8, 0.72], [0.77, 0.38, 1.5, 0.42], [0.9, 0.44, 0.96, -0.08]], hold: [[0.3, 0], [0.42, 1]], hook: [[0.8, 0], [0.95, 1]] },
    mane: { path: MANE, hold: [[0.04, 0], [0.18, 1]], hook: [[0.8, 0], [0.96, 1]] },
    pommel: { path: [[0.1, -0.12, 1.55, 0.16], [0.48, -0.08, 1.58, 0.12], [0.62, 0.02, 1.56, -0.28]], hold: [[0.1, 0], [0.26, 1]], hook: [[0.78, 0], [0.94, 1]] },
  },
  hop: {
    seconds: 0.6,
    hips: [[0, 0, 0, 0], [0.26, -0.6, -0.72, 0.12], [0.52, -0.42, 0.02, 0.06], [0.7, -0.14, 0.32, -0.02], [0.9, 0, 0, 0], [1, 0, 0, 0]],
    turn: [[0, -0.25], [0.45, -0.5], [0.85, 0]], lean: [[0, 0.1], [0.5, 0.45], [0.72, 0.5], [1, 0.08]], seated: [[0.74, 0], [1, 1]],
    dip: [[0.4, 0], [0.8, 0], [0.92, -0.06], [1, -0.035]],
    near: { path: [[0.3, -0.5, 0.1, 0.1], [0.6, -0.46, 0.7, 0.1], [0.85, -0.42, 0.86, -0.18]], hold: [[0.44, 0], [0.6, 1]], hook: [[0.72, 0], [0.92, 1]] },
    far: { path: [[0.3, -0.55, 0.1, 0.34], [0.46, -0.45, 1.05, 0.78], [0.62, -0.06, 1.88, 0.72], [0.76, 0.38, 1.5, 0.42], [0.9, 0.44, 0.96, -0.04]], hold: [[0.26, 0], [0.4, 1]], hook: [[0.78, 0], [0.95, 1]] },
    mane: { path: MANE, hold: [[0.08, 0], [0.26, 1]], hook: [[0.78, 0], [0.96, 1]] },
    pommel: { path: [[0.1, -0.1, 1.56, 0.06], [0.6, 0.02, 1.56, -0.28]], hold: [[0.12, 0], [0.3, 1]], hook: [[0.76, 0], [0.94, 1]] },
  },
  drop: {
    seconds: 0.45,
    hips: [[0, 0, 0, 0], [0.55, 0, 0.42, 0.02], [0.82, 0, -0.06, 0], [1, 0, 0, 0]],
    turn: OFF, lean: [[0, 0.1], [0.6, 0.3], [0.85, 0.5], [1, 0.1]], seated: [[0.7, 0], [1, 1]],
    dip: [[0.66, 0], [0.84, -0.11], [1, -0.06]],
    near: { path: [[0, -0.5, 1, 0]], hold: [[0.1, 0], [0.6, 1]], hook: [[0.4, 0], [0.85, 1]] },
    far: { path: [[0, 0.5, 1, 0]], hold: [[0.1, 0], [0.6, 1]], hook: [[0.4, 0], [0.85, 1]] },
    mane: { path: MANE, hold: [[0.35, 0], [0.7, 1]], hook: [[0.65, 0], [0.95, 1]] },
    pommel: { path: [[0, 0.05, 1.63, -0.4]], hold: [[0.35, 0], [0.7, 1]], hook: [[0.65, 0], [0.95, 1]] },
  },
  down: {
    seconds: 0.82,
    hips: [[0, 0, 0, 0], [0.16, -0.04, 0.17, -0.03], [0.34, -0.28, 0.18, -0.02], [0.52, -0.5, -0.24, 0.02], [0.68, -0.58, -0.7, 0.05], [0.8, -0.6, -0.86, 0.06], [1, -0.62, -0.66, 0.06]],
    turn: [[0, 0], [0.2, -0.2], [0.42, -0.85], [0.7, -1.15], [1, -1]], lean: [[0, 0.05], [0.24, 0.48], [0.5, 0.25], [0.8, 0.4], [1, 0]], seated: [[0, 1], [0.16, 0]],
    dip: [[0, 0], [0.3, -0.02], [0.5, -0.03], [0.64, 0.015], [1, 0]],
    near: { path: [[0.4, -0.42, 0.86, -0.18], [0.54, -0.58, 0.36, -0.12], [0.67, -0.64, 0.03, -0.1]], hold: [[0.84, 1], [1, 0]], hook: [[0.38, 1], [0.48, 0]] },
    far: { path: [[0, 0.44, 0.96, -0.08], [0.12, 0.42, 1.4, 0.38], [0.24, 0.02, 1.83, 0.7], [0.36, -0.42, 1.36, 0.72], [0.52, -0.58, 0.55, 0.42], [0.67, -0.66, 0.03, 0.2]], hold: [[0.84, 1], [1, 0]], hook: [[0, 1], [0.1, 0]] },
    mane: { path: MANE, hold: [[0.56, 1], [0.76, 0]], hook: [[0, 1], [0.12, 0]] },
    pommel: { path: [[0.1, 0.02, 1.56, -0.26], [0.4, -0.08, 1.58, 0.04]], hold: [[0.58, 1], [0.78, 0]], hook: [[0, 1], [0.1, 0]] },
  },
  leap: {
    seconds: 0.4,
    hips: [[0, 0, 0, 0], [0.3, -0.12, 0.3, -0.02], [0.65, -0.72, 0.36, 0], [1, -1.4, 0.12, 0]],
    turn: [[0, 0], [0.4, 0.2], [1, 0.35]], lean: [[0, 0.2], [0.35, 0.5], [1, 0.2]], seated: [[0, 1], [0.2, 0]],
    dip: [[0, 0], [0.2, -0.05], [0.5, 0.02], [1, 0]],
    near: { path: [[0, -0.42, 0.86, -0.18], [0.4, -0.7, 0.9, 0.1]], hold: [[0.55, 1], [0.95, 0]], hook: [[0.16, 1], [0.34, 0]] },
    far: { path: [[0, 0.44, 0.96, -0.08], [0.2, 0.36, 1.55, 0.42], [0.38, -0.12, 1.9, 0.7], [0.6, -0.8, 1.4, 0.7]], hold: [[0.6, 1], [0.95, 0]], hook: [[0, 1], [0.14, 0]] },
    mane: { path: MANE, hold: [[0.35, 1], [0.6, 0]], hook: [[0, 1], [0.12, 0]] },
    pommel: { path: [[0, 0.02, 1.56, -0.26]], hold: [[0.3, 1], [0.55, 0]], hook: [[0, 1], [0.1, 0]] },
  },
};

const ramp = (keys: Ramp, t: number): number => {
  let i = 0; while (i < keys.length && keys[i]![0] <= t) i++;
  if (i === 0) return keys[0]![1]; if (i === keys.length) return keys[i - 1]![1];
  const [a, u] = keys[i - 1]!, [b, v] = keys[i]!; return lerp(u, v, smooth(a, b, t));
};
/** Noktalardan yumuşak geçen yol; uçlarda durur. */
const along = (keys: readonly Point[], t: number, out: Vector3): Vector3 => {
  let i = 0; while (i < keys.length && keys[i]![0] <= t) i++;
  if (i === 0 || i === keys.length) { const p = keys[Math.max(0, i - 1)]!; return out.set(p[1], p[2], p[3]); }
  const a = keys[i - 1]!, b = keys[i]!, before = keys[i - 2], after = keys[i + 1], span = b[0] - a[0], s = (t - a[0]) / span, s2 = s * s, s3 = s2 * s;
  const axis = (n: 1 | 2 | 3): number => {
    const m0 = before ? ((b[n] - before[n]) / (b[0] - before[0])) * span : 0, m1 = after ? ((after[n] - a[n]) / (after[0] - a[0])) * span : 0;
    return (2 * s3 - 3 * s2 + 1) * a[n] + (s3 - 2 * s2 + s) * m0 + (3 * s2 - 2 * s3) * b[n] + (s3 - s2) * m1;
  };
  return out.set(axis(1), axis(2), axis(3));
};

export class Vault {
  readonly view: VaultView = { feet: [new Vector3(), new Vector3()], feetShare: [0, 0], hands: [new Vector3(), new Vector3()], handShare: [0, 0], lean: 0, seated: 0 };
  kind: VaultKind | null = null;
  /** Sol yan -1, sağ yan 1. */ side: 1 | -1 = -1;
  private time = 0;
  /** Başlarken kalçanın eyere göre yeri ve attan sapan yönü. */ private readonly from = new Vector3();
  private fromTurn = 0;

  begin(kind: VaultKind, side: 1 | -1, from: Vector3, turn: number): void { this.kind = kind; this.side = side; this.time = 0; this.from.copy(from); this.fromTurn = turn; }
  end(): void { this.kind = null; }
  /** Bittiyse doğru döner. */
  step(dt: number): boolean { this.time += dt; return this.part >= 1; }
  get part(): number { return this.kind ? Math.min(1, this.time / MOVES[this.kind].seconds) : 0; }
  get dip(): number { return this.kind ? ramp(MOVES[this.kind].dip, this.part) : 0; }

  /** Kalçanın eyere göre yeri. */
  hips(out: Vector3): Vector3 {
    const { hips } = MOVES[this.kind!], t = this.part, first = hips[1]![0];
    along(hips, t, out); out.x *= -this.side;
    // İlk parça kahramanın gerçekten durduğu yerden başlar.
    return t < first ? out.addScaledVector(this.from, 1 - smooth(0, first, t)) : out;
  }
  /** Attan sapan yön, rad. */
  turn(): number {
    const { turn, hips } = MOVES[this.kind!], t = this.part;
    return lerpAngle(this.fromTurn, ramp(turn, t) * -this.side, smooth(0, hips[1]![0] * 1.3, t));
  }

  /** `s` eyerin, üzenginin ve dizginin dünya yerleriyle gelir; kalça, ayak ve el hedefleriyle döner. `place` at uzayını dünyaya taşır. */
  pose(s: SaddleView, place: (p: Vector3) => Vector3): void {
    const { view: v, side, part: t } = this, move = MOVES[this.kind!], near = side < 0 ? 0 : 1, far = 1 - near;
    const limb = (from: Limb, i: number, end: readonly [Vector3, Vector3], goals: readonly [Vector3, Vector3], shares: [number, number]): void => {
      const goal = along(from.path, t, goals[i]!); goal.x *= -side;
      place(goal).lerp(end[i]!, ramp(from.hook, t)); shares[i] = ramp(from.hold, t);
    };
    limb(move.near, near, s.stirrups, v.feet, v.feetShare); limb(move.far, far, s.stirrups, v.feet, v.feetShare);
    limb(move.mane, near, s.reins, v.hands, v.handShare); limb(move.pommel, far, s.reins, v.hands, v.handShare);
    v.lean = ramp(move.lean, t); v.seated = ramp(move.seated, t);
  }
}
