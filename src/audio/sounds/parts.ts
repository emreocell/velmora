/** Tariflerin ortak parçaları: element ve silah imzaları. */
import type { Synth } from '../synth';

export interface Sound {
  make(s: Synth): void;
  /** Hedef yükseklik, LUFS (en yüksek 400 ms). */ loud: number;
  /** 0..9; 32 ses dolunca küçüğü susar. */ pri: number;
  /** Sönümün başladığı uzaklık, metre. */ reach: number;
  /** Yankıya giden pay. */ wet: number;
  /** Kayıt olsa da tarif çalar. */ own?: boolean;
  /** `hero` duck'tan etkilenmez, `ui` konumsuz ve yankısızdır. */ bus: 'fx' | 'hero' | 'ui' | 'ambience';
}
export type Book = Record<string, Sound>;

export const GLASS = [1, 2.32, 4.25, 6.63] as const;
export const METAL = [1, 2.76, 5.4, 8.93] as const;
export const BELL = [0.5, 1, 1.19, 1.56, 2, 2.66, 3.01] as const;
export const STONE = [1, 1.63, 2.41] as const;
export const WOOD = [1, 2.57, 4.1] as const;

export const whoosh = (s: Synth, at: number, from: number, to: number, d: number, g: number, q = 1.4): void => {
  s.noise({ c: 'pink', at, bp: [from, to], q, a: d * 0.45, d: d * 0.7, g });
};
export const ring = (s: Synth, at: number, f: number, d: number, g: number): void => s.modes({ at, f, r: METAL, d, g, damp: 0.5 });
export const glass = (s: Synth, at: number, f: number, d: number, g: number, pan = 0): void => s.modes({ at, f, r: GLASS, d, g, pan, damp: 0.7 });
export const thump = (s: Synth, at: number, f: number, d: number, g: number): void => {
  s.tone({ at, f: [f * 2.1, f, 0.07], a: 0.002, d, g, drive: 1.6 });
  s.noise({ at, c: 'brown', lp: f * 5, a: 0.002, d: d * 0.5, g: g * 0.7 });
};
export const flame = (s: Synth, at: number, d: number, g: number): void => {
  s.noise({ at, c: 'brown', wide: true, lp: [900, 260], a: d * 0.15, h: d * 0.15, d: d * 0.7, g, rolls: 14 });
  s.noise({ at, c: 'pink', bp: [520, 1500], q: 0.6, a: d * 0.1, d: d * 0.6, g: g * 0.45, rolls: 18 });
  s.noise({ at, c: 'dust', hp: 900, lp: 6500, a: 0.02, d, g: g * 0.55, speed: 0.8 });
};
/** Buzun içinden geçen çatlak: tık, cam, ince toz. */
export const crackle = (s: Synth, at: number, n: number, span: number, f: number, g: number): void => {
  s.scatter(n, span, (t, k) => {
    const far = 1 - 0.5 * k;
    s.noise({ at: at + t, hp: 2200, a: 0.0008, d: s.vary(0.018, 0.5), g: g * far, pan: s.jitter(0.7) });
    glass(s, at + t, s.vary(f * (1 + 0.5 * k), 0.35), s.vary(0.22, 0.5), g * 0.45 * far, s.jitter(0.7));
  });
};
export const spark = (s: Synth, at: number, d: number, g: number): void => {
  s.noise({ at, c: 'dust', wide: true, hp: 1600, a: 0.001, d, g, speed: 1.9 });
  s.tone({ at, wave: 'sawtooth', f: [118, 96], fm: [7.13, [3.5, 0.6]], hp: 700, lp: 6200, a: 0.002, d: d * 0.8, g: g * 0.3, rolls: 32 });
};
/** Mührün kapanış tınısı: iki beşli ve ince ışık. */
export const seal = (s: Synth, at: number, f: number, d: number, g: number): void => {
  [1, 1.5, 2.25, 3].forEach((r, i) => s.tone({ at: at + i * 0.045, wave: 'triangle', f: f * r, lp: 2600, a: 0.04, d: d * (1 - i * 0.14), g: g / (1 + i * 0.6), vib: [5.2, 7], pan: (i % 2 ? 1 : -1) * 0.12 * i }));
};
export const rubble = (s: Synth, at: number, n: number, span: number, g: number): void => {
  s.scatter(n, span, (t, k) => {
    const f = s.vary(340 + 520 * k, 0.4);
    s.modes({ at: at + t, f, r: STONE, d: 0.09, g: g * (1 - 0.6 * k), pan: s.jitter(0.6) });
    s.noise({ at: at + t, c: 'pink', bp: f * 2.4, d: 0.05, g: g * 0.8 * (1 - 0.6 * k) });
  });
};
export const twang = (s: Synth, at: number, midi: number, g: number): void => {
  s.string(midi, { at, d: 0.55, g, lp: 2600 }); s.noise({ at, c: 'pink', bp: 1500, d: 0.03, g: g * 0.7 });
};
export const whistle = (s: Synth, at: number, from: number, to: number, d: number, g: number): void => {
  s.tone({ at, f: [from, to], a: d * 0.25, d: d * 0.75, g: g * 0.35, vib: [17, 24] }); s.noise({ at, bp: [from, to], q: 9, a: d * 0.2, d: d * 0.8, g });
};
