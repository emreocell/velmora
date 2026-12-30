import type { DartSpec } from '../koruyucu/darts';
import type { Move } from '../koruyucu/encounter';
import type { RayKind } from './rays';

/** Bir boynuz mührünün canı; göğsün açıldığı an sn. */
export const SEAL_HP = 120, NOVA_OPEN = 0.45;
/** Fırtına 0, taç 1, açık göğüs 2. */
export const MOVES: Move[] = [
  { name: 'claw', lead: 1.15, recovery: 1.25, radius: 3.6, damage: 23, element: null, far: 18, air: 'never', lock: 0.8, foresee: 0.18, chain: 'claw2', weight: 1.4 },
  { name: 'claw2', lead: 0.78, recovery: 1.25, radius: 3.6, damage: 21, element: null, link: true, lock: 0.72, foresee: 0.25, chain: 'stomp' },
  { name: 'stomp', lead: 1.5, recovery: 1.9, radius: 5.2, damage: 32, element: 'fire', link: true, lock: 0.8, foresee: 0.1 },
  { name: 'tail', lead: 1.1, recovery: 1.25, radius: 14, damage: 20, element: null, far: 12, air: 'never', ring: 'self', around: true, weight: 1.1 },
  { name: 'breath', lead: 1.3, recovery: 2.25, radius: 4, damage: 17, element: 'fire', near: 7, far: 22, ring: 'none', weight: 1.1, lock: 0.9 },
  { name: 'swoop', lead: 2.1, recovery: 1.25, radius: 4.6, damage: 26, element: 'fire', near: 10, far: 40, ring: 'none', lock: 0.7, foresee: 0.3 },
  { name: 'thunder', lead: 1.35, recovery: 2, radius: 3, damage: 17, element: 'storm', near: 6, far: 45, ring: 'none', around: true },
  { name: 'ring', lead: 1.2, recovery: 2.1, radius: 9.5, damage: 22, element: 'fire', far: 45, air: 'only', ring: 'none', around: true, weight: 2.4 },
  { name: 'comets', lead: 1.1, recovery: 1.95, radius: 2.4, damage: 13, element: 'fire', near: 10, far: 45, ring: 'none', foresee: 0.2, weight: 0.9 },
  { name: 'arrows', lead: 1.35, recovery: 2.1, radius: 2, damage: 13, element: 'storm', near: 4, far: 45, phase: 1, ring: 'none', around: true, weight: 1.3 },
  { name: 'meteor', lead: 1.5, recovery: 1.8, radius: 2.4, damage: 14, element: null, near: 6, far: 45, phase: 1, ring: 'none', weight: 1 },
  { name: 'nova', lead: 1.7, recovery: 2.4, radius: 24, damage: 25, element: 'storm', far: 24, air: 'never', phase: 2, ring: 'none', around: true, weight: 1.7 },
];

/** Gökten inen dizi: ilk işaretin anı, aralık, işaretten vuruşa süre; `spread` m dağılım. */
export interface Volley { kind: RayKind; tone: number; count: readonly [number, number, number]; from: number; gap: number; warn: number; spread: number; high: number; slant: number }
export const VOLLEYS: Readonly<Record<string, Volley>> = {
  thunder: { kind: 'bolt', tone: 0, count: [6, 7, 9], from: -0.8, gap: 0.24, warn: 0.85, spread: 6.5, high: 46, slant: 7 },
  arrows: { kind: 'arrow', tone: 1, count: [12, 13, 18], from: -0.7, gap: 0.12, warn: 0.95, spread: 8, high: 44, slant: 15 },
};
export const COMET: DartSpec = { speed: 25, damage: 13, element: 'fire', reach: 1, life: 2.6, gravity: 6, size: 1, stay: 0 };
export const COMETS = { at: [0, 0.52, 1], fan: 0.24, each: [1, 2, 3], burn: { radius: 1.7, damage: 7, element: 'fire', life: 3.4, warn: 0.15 } } as const;
export const ROCK: DartSpec = { speed: 29, damage: 14, element: null, reach: 1.1, life: 2.6, wait: 0.9, steer: 3, size: 1.5, roll: 3 };
export const ROCKS = [5, 6, 9] as const;
/** Soluk: süre, süpürme yarı açısı, yere değdiği uzaklık (baş, son), ateş aralığı sn. */
export const BREATH = { time: 1.5, half: 0.62, near: 9, far: 15, every: 0.13, burn: { radius: 1.8, damage: 7, element: 'fire', life: 4.2, warn: 0.25 } } as const;
/** Alçak geçiş: başladığı an, yükseklikler, hedefin ötesi ve yarı en, m. */
export const SWOOP = { from: -0.72, high: 11, low: 1.4, past: 19, away: 17, half: 4.2, every: 0.055, burn: { radius: 2, damage: 8, element: 'fire', life: 3.6, warn: 0.2 } } as const;
/** Uçanın çevresinde kapanan halka. */
export const NOOSE = { from: -0.55, wide: 9.5, shut: 1.7, time: 1.5, thick: 1.5 };
export const NOVA = { from: 5, speed: 17, far: 31, gap: 0.62, thick: 1.1 };
/** Pençe: kolun hedefin gerisinde kaldığı pay, gövdenin durduğu uzaklık, atılma süresi, en yüksek hız; iki pençenin ortadan payı. */
export const PAW = { back: 2.7, stand: 10.6, time: 0.32, fast: 27, hold: 0.8, reach: 13.6, apart: 3.6 };
export const TAIL = { from: -0.12, time: 0.72, reach: 14.5 };
