import type { Move } from '../koruyucu/encounter';
import type { DartSpec } from '../koruyucu/darts';

/** Bilek ve çanın canı; bilekler yumruğu kola bağlar. */
export const WRIST = { hp: 800, reach: 3.2 }, BELL = 720;
/** Yumruk vururken hedefe en yakın ve en uzak iniş; kopuk yumruk uzağa uçar, m. */
export const STRIKE = { near: 3.6, far: 11.5, loose: 19, high: 1.15, from: -0.18, until: 0.72 };
export const SWEEP = { wide: 1.45, time: 0.52, half: 0.32, near: 5, far: 11, past: 3, high: 1.3 };
export const CHARGE = { speed: 15, least: 0.5, most: 1.35, past: 4, hit: 3.6 };
/** Çanın üç vuruşu, vuruş anına göre sn. */
export const TOLLS = [0, 0.55, 1.12];
export const RIPPLE = { from: 2.6, far: 21, speed: 10.5, tall: 1.5, damage: 15 };
/** Kor ışın: süpürme süresi (aşamaya göre), noktanın koşusu m/s, ilk indiği yer ve bıraktığı erimiş yer. */
export const RAY = { time: [1.7, 1.7, 2.7], speed: [6.2, 6.2, 7.6], first: 5.5, reach: 1.7, every: 0.5, wide: 1.5, trail: 0.15, crack: 0.42 };
export const MOLTEN = { radius: 1.7, damage: 6, element: 'fire', life: 4.2, warn: 0.4, height: 1.2 } as const;
export const HAIL = { n: [10, 10, 15], every: 0.12, spread: 2.2 };
/** Taş halkanın yere inip açılması: içi, dışı m, tek yön sn, tuttuğu kalınlık. */
export const GRIND = { near: 4.6, far: 15, time: 0.95, thick: 1.4, height: 1.3, high: 1.5 };
export const SHARD = { damage: 12, first: 4.5, step: 1.9, long: 17, time: 0.055, spread: 0.36 };
export const PILLAR: DartSpec = { speed: 27, damage: 26, element: null, reach: 1.5, gravity: 5, size: 1.05, life: 4, stay: 3 };
export const STONE: DartSpec = { speed: 25, damage: 11, element: null, reach: 0.95, gravity: 3, size: 0.85, life: 4, roll: 3, stay: 0.8 };
/** Dizlerinin üstünden doğrulması. */
export const RISE = 'rise';

export const MOVES: readonly Move[] = [
  { name: 'fist', lead: 1.3, recovery: 1.5, radius: 3, damage: 24, element: null, far: 12.5, air: 'never', lock: 0.8, foresee: 0.2, chain: 'fist2', weight: 1.4 },
  { name: 'fist2', lead: 0.75, recovery: 1.45, radius: 3, damage: 22, element: null, link: true, lock: 0.7, foresee: 0.3, chain: 'clap' },
  { name: 'clap', lead: 1.5, recovery: 2.1, radius: 4.6, damage: 32, element: null, link: true, lock: 0.8, foresee: 0.15 },
  { name: 'sweep', lead: 1.1, recovery: 1.3, radius: 10, damage: 20, element: null, far: 11.5, air: 'never', ring: 'none', chain: 'backhand', weight: 1.2, around: true },
  { name: 'backhand', lead: 0.75, recovery: 1.6, radius: 10, damage: 18, element: null, link: true, ring: 'none' },
  { name: 'throw', lead: 1.85, recovery: 1.3, radius: 2.2, damage: PILLAR.damage, element: null, near: 10, far: 48, ring: 'none', lock: 0.92, foresee: 0.35 },
  { name: 'stomp', lead: 1.15, recovery: 1.7, radius: 4.2, damage: 20, element: null, far: 15, air: 'never', ring: 'self', around: true },
  { name: 'charge', lead: 1.1, recovery: 2, radius: CHARGE.hit, damage: 26, element: null, near: 11, far: 34, air: 'never', lock: 0.85, ring: 'none', weight: 1.3 },
  { name: 'swat', lead: 0.95, recovery: 1.3, radius: 3.4, damage: 24, element: null, far: 19, air: 'only', ring: 'none', foresee: 0.3, weight: 3 },
  { name: 'toll', lead: 1.35, recovery: 2.6, radius: 4.6, damage: RIPPLE.damage, element: null, near: 4, far: 22, air: 'never', ring: 'self', around: true, weight: 0.9 },
  { name: 'beam', lead: 1.6, recovery: 3, radius: RAY.reach, damage: 16, element: 'fire', near: 5, far: 30, phase: 1, ring: 'none', weight: 1.5 },
  { name: 'hail', lead: 1.4, recovery: 2.6, radius: 2, damage: STONE.damage, element: null, near: 8, far: 46, phase: 1, ring: 'none', foresee: 0.25, weight: 1.3 },
  { name: 'grind', lead: 1.45, recovery: 2.6, radius: GRIND.far, damage: 20, element: null, far: 14, phase: 1, air: 'never', ring: 'none', around: true, weight: 1.2 },
  { name: RISE, lead: 2, recovery: 0.6, radius: 1, damage: 0, element: null, link: true, ring: 'none' },
];
