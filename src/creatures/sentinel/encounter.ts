import type { Clip } from './view';

/** Eski klip sergisinin vuruş anları; dövüşün kendi hamleleri `moves.ts` içindedir. */
export const attacks = {
  slam: { impact: 2.05, duration: 4, distance: 6, radius: 3.3 },
  sweep: { impact: 1.8, duration: 3.45, distance: 3.4, radius: 4.4 },
  throw: { impact: 2.6, duration: 3.8, distance: 12, radius: 2.8 },
} as const;
export type Attack = keyof typeof attacks;
/** Eski yürüyüş klibinin ayağı kaydırmayan hızı, m/sn. */
export const WALK_SPEED = 1.72;

const OLD: Readonly<Record<string, Clip>> = { fist: 'slam', fist2: 'slam', clap: 'slam', stomp: 'slam', sweep: 'sweep', backhand: 'sweep', throw: 'throw', hail: 'throw', rise: 'awaken', stagger: 'kneel', calm: 'calm' };
/** Yeni hamlenin eski sergideki karşılığı. */
export const exhibited = (clip: string, asleep: boolean): Clip => (asleep ? 'sleep' : OLD[clip] ?? 'idle');
