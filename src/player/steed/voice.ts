/** Çağrının ve atın sesi: ıslık, uzaktan yanıt, yoldaki soluk ve koşum takımı. */
import { Vector3 } from 'three';
import type { GameContext } from '../../contracts';
import { lerp } from '../maths';
import { WHISTLE } from './tuning';

/** Islık çalan kahraman; `Rider` elini ağzına götürür. */
export const lips = { /** Kalan süre, sn. */ left: 0, /** Yay sol eldeyse ıslık sağ elledir. */ right: false };

/** Yolda duyulanların aralığı, sn. */
const EVERY = { snort: [6, 15], tack: [0.9, 2.6], neigh: [38, 80] } as const;
type Habit = keyof typeof EVERY;
const HABITS = Object.keys(EVERY) as Habit[];
/** Koşum takımı bu hızdan sonra şıngırdar, m/s. */
const JINGLE = 2.5;
const muzzle = new Vector3();

export class Voice {
  private readonly wait: Record<Habit, number> = { snort: 3, tack: 1, neigh: 30 };

  constructor(private readonly ctx: GameContext, private readonly rng: () => number) {}

  /** Çağırır; at gelemiyorsa ıslık sönük kalır. */
  whistle(at: Vector3, heard: boolean): void {
    lips.left = heard ? WHISTLE.pose : WHISTLE.short;
    this.ctx.audio.play(heard ? 'whistle_call' : 'whistle_short', { at, delay: WHISTLE.lift });
  }
  /** At ıslığı uzaktan yanıtlar. */
  answer(at: Vector3): void { this.ctx.audio.play('neigh_far', { at, rate: lerp(0.95, 1.05, this.rng()) }); }

  fixed(dt: number): void { lips.left = Math.max(0, lips.left - dt); }
  /** Kare başına, at buradayken; `yaw` başın yönü. */
  live(dt: number, at: Vector3, yaw: number, speed: number): void {
    for (const habit of HABITS) {
      if ((this.wait[habit] -= dt) > 0) continue;
      const [least, most] = EVERY[habit];
      this.wait[habit] = lerp(least, most, this.rng()) / (habit === 'snort' && speed > 12 ? 2 : 1);
      if (habit === 'tack' && speed < JINGLE) continue;
      muzzle.set(at.x - Math.sin(yaw) * 1.4, at.y + 1.6, at.z - Math.cos(yaw) * 1.4);
      this.ctx.audio.play(habit, { at: muzzle, gain: habit === 'neigh' ? 0.6 : 1, rate: lerp(0.94, 1.06, this.rng()) });
    }
  }
}
