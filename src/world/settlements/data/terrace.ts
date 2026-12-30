/** Yamaca kurulan parçalar: set üstünde ev, kat kat merdiven, rıhtım duvarı. Hepsi mutlak yükseklikle konur. */
import type { Place, PlaceMore, Tones } from '../types';

const TERAS = { wide: 6.2, deep: 5.2, high: 2.19 }, FLIGHT = { rise: 3.07, run: 5.4, wide: 3 };
/** Üst üste binen yüzler titremesin diye bırakılan pay. */
const LAP = 0.04;
/** Setin yamaca ve toprağa gömülen payı. */
const ROOT = 0.6;

type Spot = readonly [x: number, z: number];
/** Yerel (u, v) noktasını yönü `facing` olan parçadan dünyaya taşır. */
export const from = ([x, z]: Spot, facing: number, u: number, v: number): [number, number] => { const a = (facing * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return [x + u * c + v * s, z - u * s + v * c]; };
/** Yerel ölçülü bir listeyi `y` düzleminin üstüne koyar. */
export const onto = (at: Spot, facing: number, y: number, items: readonly Place[]): Place[] => items.map(([part, u, v, turn = 0, more]): Place => [part, ...from(at, facing, u, v), facing + (turn as number), { ...more, y: y + (more?.up ?? 0) + (more?.y ?? 0), held: true }]);

/** Taş set: üstü tam `top`, altı `base` zemininden biraz aşağıda; yüksekse kat kat örülür. */
export function block(at: Spot, facing: number, base: number, top: number, wide: number, deep: number, tint?: string): Place[] {
  const tall = top - base + ROOT, n = Math.max(1, Math.round(tall / 3.6)), more: PlaceMore = { held: true, ...(tint ? { tint } : {}) };
  return Array.from({ length: n }, (_, i): Place => ['bolge/mirrorcove/teras', ...at, facing, { ...more, y: base - ROOT + (tall * i) / n, s: [wide / TERAS.wide + i * 0.002, tall / n / TERAS.high, deep / TERAS.deep + i * 0.002] }]);
}

/** Ayna Koyu evinin beş görünüşü: çatı, çiçek ve panjur rengi, ölçek payı, duruş sapması. Yan yana aynısı konmaz. */
const DRESS: readonly { tones: Tones; size: number; turn: number }[] = [
  { tones: ['#ffffff'], size: 1, turn: 0 },
  { tones: ['#f0c9a8', '#f2f0ea', '#4f8f5a'], size: 0.96, turn: 2.4 },
  { tones: ['#d9b3a6', '#e85a8a', '#e9b04a'], size: 1.04, turn: -1.6 },
  { tones: ['#ffe2bd', '#e88a4a', '#c4553c'], size: 0.98, turn: -3 },
  { tones: ['#e6c8c0', null, '#8a7fc0'], size: 1.03, turn: 1.4 },
];
export const dressed = (house: number, s: number): { tones: Tones; s: number; turn: number } => { const { tones, size, turn } = DRESS[(house - 1) % DRESS.length]!; return { tones, s: s * size, turn }; };

/** Yamacın dibinde set, üstünde evi, önünde korkuluğu ve sarkan çiçeği. */
export interface Perch { at: Spot; base: number; lift: number; /** `DRESS` numarası. */ house: number; s?: number; facing?: number; wide?: number; extra?: readonly Place[] }
export function perch({ at: foot, base, lift, house, s = 1, facing = 90, wide = 9.3, extra = [] }: Perch): Place[] {
  const top = base + lift, deep = 10.8, rail = wide / 2 / 3.8, { tones, s: size, turn } = dressed(house, s), at = from(foot, facing, 0, 0.5);
  return [
    ...block(at, facing, base, top, wide, deep),
    ...onto(at, facing, top - LAP, [
      ['koy3/koy-ev', 0, 0.25, turn, { s: size, tones }],
      ['korkuluk', -wide / 4, deep / 2 - 0.22, 0, { s: [rail, 1, 1] }], ['korkuluk', wide / 4, deep / 2 - 0.22, 0, { s: [rail, 1, 1] }],
      ['salkim', wide * 0.31, deep / 2 + 0.06, 0, { up: -2.1, s: 1.1 }],
      ...extra,
    ]),
  ];
}

/** `foot` noktasından yukarı çıkan kollar; `facing` inişin baktığı yön. Her kolun altı örülüdür. */
export function climb(foot: Spot, facing: number, low: number, high: number, flights: number, wide = 4.4): Place[] {
  const rise = (high - low) / flights, s: [number, number, number] = [wide / FLIGHT.wide, rise / FLIGHT.rise, 1];
  return Array.from({ length: flights }, (_, i): Place[] => {
    const at = from(foot, facing, 0, -FLIGHT.run * (i + 0.5)), y = low + rise * i;
    return [...(i ? block(at, facing, low, y, wide, FLIGHT.run + 0.1) : []), ['merdiven', ...at, facing, { y: y - LAP, held: true, s }]];
  }).flat();
}

/** Suya inen rıhtım duvarı: noktalar deniz solda kalacak biçimde sıralanır. */
export function quayWall(points: readonly Spot[], bottom: number, top: number, deep: number): Place[] {
  return points.slice(1).flatMap((b, i) => {
    const a = points[i]!, dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz), n = Math.max(1, Math.round(length / 7)), facing = (-Math.atan2(dz, dx) * 180) / Math.PI;
    return Array.from({ length: n }, (_, k): Place => ['teras', ...from([a[0] + (dx * (k + 0.5)) / n, a[1] + (dz * (k + 0.5)) / n], facing, 0, -deep / 2), facing, { held: true, y: bottom, s: [length / n / TERAS.wide + 0.02, (top - bottom - (k % 2) * 0.015) / TERAS.high, deep / TERAS.deep] }]);
  });
}
