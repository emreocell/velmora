import type { Rng } from '../contracts';

/** Ses modülünün kendi tohumlu üreteci: oyun olmadan (lab, test) da aynı sesi verir. */
export const seeded = (seed: number): Rng => {
  let s = seed >>> 0;
  const next = (): number => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, range: (a, b) => a + (b - a) * next(), fork: (label) => seeded(hash(label, seed)) };
};

export const hash = (text: string, seed = 0): number => {
  let h = seed ^ 0x9e3779b9;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
};

export const pick = <T>(rng: Rng, list: readonly T[]): T => list[Math.floor(rng.next() * list.length)]!;
export const dbToGain = (db: number): number => 10 ** (db / 20);
export const gainToDb = (g: number): number => 20 * Math.log10(Math.max(g, 1e-9));
export const clamp = (x: number, a = 0, b = 1): number => Math.min(b, Math.max(a, x));
export const smooth = (x: number, a: number, b: number): number => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
export const midiToHz = (m: number): number => 440 * 2 ** ((m - 69) / 12);
