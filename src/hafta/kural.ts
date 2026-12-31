import type { Kind } from '../birlikte/protocol';

/** 2016'dan beri İstanbul UTC+3. Yıl dönümünde sıra sıfırlanmaz. */
const MONDAY = Date.UTC(2026, 0, 4, 21), WEEK = 7 * 86400000;
export const weekOf = (ms: number): number => Math.floor((ms - MONDAY) / WEEK);
export const closes = (week: number): number => MONDAY + (week + 1) * WEEK;

export const PORTRAIT = {
  'stone-sentinel': 'nobetci', 'cliff-crane': 'turna', 'root-mother': 'kok',
  'frost-stag': 'geyik', 'last-guardian-storm': 'ejder',
} as const satisfies Record<Kind, string>;
const ORDER = Object.keys(PORTRAIT) as Kind[];
const RULES = ['bow', 'ground', 'rush', 'thirst', 'blend', 'poise', 'seal', 'spring'] as const;
export type Rule = typeof RULES[number];
export interface Challenge { week: number; kind: Kind; rule: Rule }
const cyclic = <T>(a: readonly T[], i: number): T => a[(i % a.length + a.length) % a.length]!;

/** 5 ve 8 aralarında asal. Kırk haftada her eşleşme bir kez gelir. */
export function challenge(week: number): Challenge {
  return { week, kind: cyclic(ORDER, week), rule: cyclic(RULES, week) };
}
