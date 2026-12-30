/** İp köprüler: yürünen tahta, uçlarda çanlı direkler, altta çanlar, iplerde kurdeleler. */
import type { Vec } from '../parts';
import { spanAt } from '../plan';
import type { Place, PlaceMore, Span } from '../types';

const PLANKS = { part: 'bolge/windteeth/kopru', length: 8.44, width: 2.2 } as const;
const SAG = 0.055, TAUT = 0.014;
/** Çanın ve kurdelenin asıldığı yer kendi ölçüsünde en üsttedir. */
const BELL_TOP = 1.48, RIBBON_TOP = 1.49, UNDER = 0.34, ROPE_UP = 0.86, ROPE_SIDE = 1.02;
const EVERY = 7.2;
export const DYES = ['#ffffff', '#ff9a5a', '#7fb4ff', '#ffe08a', '#e07a6a'] as const;

const facing = (a: Vec, b: Vec): number => (-Math.atan2(b[2] - a[2], b[0] - a[0]) * 180) / Math.PI;
/** `taut` gergin iptir: başının altından yol geçen köprü sarkmaz. */
export const ropeSpan = (a: Vec, b: Vec, taut = false): Span => ({ ...PLANKS, a, b, sag: (taut ? TAUT : SAG) * Math.hypot(b[0] - a[0], b[2] - a[2]) });

/** Köprüye asılanlar; `phase` köprüleri birbirinden ayırır. */
export function ropeDress(span: Span, phase: number): Place[] {
  const { a, b } = span, turn = facing(a, b), length = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.floor(length / EVERY), side: [number, number] = [-(b[2] - a[2]) / length, (b[0] - a[0]) / length], out: Place[] = [];
  const hang = (part: string, t: number, off: number, down: number, more: PlaceMore): void => { const [x, y, z] = spanAt(span, t); out.push([part, x + side[0] * off, z + side[1] * off, turn, { ...more, y: y - down, held: true }]); };
  for (const [x, , z] of [a, b]) out.push(['aski', x, z, turn, { s: [1.4, 1.35, 1.32] }]);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, k = i + phase, big = k % 4 === 1, s = big ? 1.25 : 0.62 + 0.16 * (k % 3);
    if (k % 2) hang('can-1', t, (k % 4 === 1 ? 1 : -1) * 0.5, UNDER + BELL_TOP * s, { s });
    for (const way of [-1, 1]) hang('serit', t + (way * 0.22 + 0.2) / n, way * ROPE_SIDE, RIBBON_TOP * 1.5 - ROPE_UP, { s: [1.7, 1.5, 1.7], tint: DYES[(k * 2 + way + 5) % DYES.length]! });
  }
  return out;
}
