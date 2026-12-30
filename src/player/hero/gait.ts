/** Adım: yürüyüş, hafif koşu, tam hız ile yana ve geri adımlar aynı ayakla dönen tek takımdır; payları hız ve yön belirler, tempo basan ayak kaymasın diye adım boyundan çıkar. */
import { clamp, ease, lerp } from '../maths';

/** Bu kliplerde ayak yere değerken geriye kayma hızı (m/s). */
export const STRIDE_SPEED = { walk: 1.3, jog: 3.4, run: 6.8, step: 2.4 } as const;
export const GAIT = ['walk', 'jog', 'run', 'step_r', 'step_l', 'step_b'] as const;
const SPEED = [STRIDE_SPEED.walk, STRIDE_SPEED.jog, STRIDE_SPEED.run, STRIDE_SPEED.step, STRIDE_SPEED.step, STRIDE_SPEED.step];
/** Klibin götürdüğü yön: sağa ve geriye. */
const SIDE = [0, 0, 0, 1, -1, 0], BACK = [-1, -1, -1, 0, 0, 1];
/** Hızla uyum: yavaşta adım kısalır ve seyrekleşir, hızlıda en çok bu kadar uzar. */
const SHORTEN = 0.5, SHORTEST = 0.2, LONGEST = 1.12;
const RATE = 13, MOVING = 0.2, LEAST = 0.4;

export class Gait {
  readonly shares: number[] = [1, 0, 0, 0, 0, 0];
  readonly rates: number[] = [1, 1, 1, 1, 1, 1];
  /** Adımın uzunluk payı ve gittiği yön, kahramanın uzayında. */ stride = 1; side = 0; back = -1;
  private readonly reach: number[];
  /** `lengths`: kliplerin süresi, sn. */
  constructor(private readonly lengths: readonly number[]) { this.reach = lengths.map((t, i) => t * SPEED[i]!); }

  /** Hız kahramanın kendi ekseninde; `footwork` 0..1 yana ve geri adımların payı, `reversed` düz adımı tersten oynatır. */
  update(dt: number, side: number, back: number, footwork: number, reversed: boolean): void {
    const { shares, rates, reach, lengths } = this, v = Math.hypot(side, back);
    if (v > MOVING) { this.side = side / v; this.back = back / v; }
    const jog = clamp((v - SPEED[0]!) / (SPEED[1]! - SPEED[0]!), 0, 1), run = clamp((v - SPEED[1]!) / (SPEED[2]! - SPEED[1]!), 0, 1), ahead = (1 - jog) * reach[0]! + (jog - run) * reach[1]! + run * reach[2]!;
    const a = Math.max(0, -this.back) / ahead, b = Math.abs(this.side) / reach[3]!, c = Math.max(0, this.back) / reach[5]!, sum = a + b + c, front = 1 - footwork + (footwork * a) / sum, across = (footwork * b) / sum;
    want[0] = front * (1 - jog); want[1] = front * (jog - run); want[2] = front * run; want[3] = this.side > 0 ? across : 0; want[4] = this.side > 0 ? 0 : across; want[5] = (footwork * c) / sum;
    const k = dt > 0 ? ease(RATE, dt) : 1; let x = 0, z = 0, time = 0;
    for (let i = 0; i < want.length; i++) { const w = shares[i] = lerp(shares[i]!, want[i]!, k); x += w * reach[i]! * SIDE[i]!; z += w * reach[i]! * BACK[i]!; time += w * lengths[i]!; }
    const far = Math.max(LEAST, Math.hypot(x, z)); this.stride = clamp(Math.pow(Math.max((v * time) / far, 1e-3), SHORTEN), SHORTEST, LONGEST);
    const tempo = (v / (far * this.stride)) * (reversed ? -1 : 1); for (let i = 0; i < rates.length; i++) rates[i] = tempo * lengths[i]!;
  }
}
const want = [0, 0, 0, 0, 0, 0];
