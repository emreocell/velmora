/** Yıldırım ailesi ve üç Büyük Mühür: oyunun en büyük sesleri. */
import type { Synth } from '../synth';
import { crackle, glass, ring, rubble, seal, spark, thump, twang, whistle, whoosh, type Book } from './parts';

const FLICKERS = [0, 0.086, 0.197] as const;

/** Çatırtı 5 ms, yırtılma 0,7 sn, gövde 58→36 Hz, yuvarlanan kuyruk 5 sn. */
export const bolt = (s: Synth, power: number, tail: number): void => {
  s.noise({ hp: 1500, lp: 8500, a: 0.0008, h: 0.004, d: 0.02, g: 2.4 * power, drive: 4 });
  s.tone({ f: [4200, 160, 0.009], a: 0.0008, d: 0.016, g: 1.4 * power });
  FLICKERS.forEach((at, i) => {
    const g = power * (1 - i * 0.24);
    if (i) s.noise({ at, hp: 1300, a: 0.0008, d: 0.022, g, drive: 3 });
    s.noise({ at, wide: true, bp: [s.vary(5200, 0.25), 850], q: 0.6, a: 0.001, d: 0.3, g: 2.6 * g, rolls: 60 });
    s.noise({ at, c: 'dust', wide: true, hp: 1100, a: 0.001, d: 0.5, g: 2 * g, speed: 2.4 });
  });
  s.noise({ at: 0.02, wide: true, bp: [2900, 420], q: 0.5, a: 0.01, d: 0.95, g: 2 * power, rolls: 34 });
  s.tone({ at: 0.006, f: [92, 47, 0.16], a: 0.008, h: 0.12, d: 0.8, g: 0.62 * power, drive: 2.4 });
  s.tone({ at: 0.09, f: [58, 36, 1.1], a: 0.02, h: 0.25, d: 1.5, g: 0.42 * power, rolls: 9 });
  s.noise({ at: 0.006, c: 'brown', lp: [420, 90], a: 0.008, h: 0.08, d: 0.8, g: 0.5 * power, drive: 1.8 });
  s.noise({ at: 0.18, c: 'brown', wide: true, lp: [900, 95], a: 0.12, h: tail * 0.06, d: tail * 0.94, g: 0.75 * power, rolls: 5.5 });
  s.noise({ at: 0.42, c: 'pink', wide: true, lp: [1900, 190], hp: 90, a: 0.2, d: tail * 0.6, g: 0.5 * power, rolls: 7 });
  s.noise({ at: tail * 0.34, c: 'brown', wide: true, lp: [260, 70], a: 0.5, h: 0.4, d: tail * 0.5, g: 0.42 * power, rolls: 3 });
};

const hero = { bus: 'hero', pri: 9 } as const;
export const STORM: Book = {
  storm_gather: { ...hero, loud: -23, reach: 90, wet: 0.35, make: (s) => {
    s.noise({ c: 'brown', wide: true, lp: [110, 420, 2.2], a: 1.5, h: 0.5, d: 0.9, g: 0.95, rolls: 2.6 });
    s.noise({ c: 'pink', wide: true, bp: [240, 900, 2.4], q: 1.2, a: 1.9, d: 0.7, g: 0.3, rolls: 3 });
    s.tone({ f: [41, 58, 2.6], a: 1.2, h: 0.8, d: 0.8, g: 0.42, trem: [3.2, 0.5] });
    [146.8, 220.6, 311].forEach((f, i) => s.tone({ at: 0.35 + i * 0.4, wave: 'triangle', f: [f, f * 1.06, 2], a: 1.1, d: 1, g: 0.075, vib: [4, 14], pan: i - 1 }));
    s.scatter(9, 2.1, (at, k) => s.noise({ at: at + 0.5, c: 'dust', hp: 1800, a: 0.004, d: 0.11, g: 0.12 + 0.3 * k, pan: s.jitter(0.9), speed: 1.6 }));
  } },
  storm_hush: { ...hero, loud: -34, reach: 90, wet: 0.1, make: (s) => {
    s.noise({ c: 'pink', wide: true, bp: [2400, 130, 0.5], q: 0.8, a: 0.3, d: 0.25, g: 0.42 });
    s.tone({ at: 0.1, f: 6320, a: 0.45, h: 0.25, d: 0.3, g: 0.035 });
    s.tone({ at: 0.05, f: [70, 27, 0.8], a: 0.2, d: 0.75, g: 0.17 });
  } },
  bolt_strike: { ...hero, loud: -8, reach: 75, wet: 0.35, make: (s) => { bolt(s, 1, 5.2); rubble(s, 0.42, 11, 1.7, 0.16); } },
  thunder_far: { bus: 'ambience', pri: 5, loud: -25, reach: 400, wet: 0.45, make: (s) => {
    s.noise({ c: 'brown', wide: true, lp: [330, 95, 2], a: 0.16, h: 0.7, d: 4.4, g: 1, rolls: 4.4 });
    s.noise({ at: 0.9, c: 'brown', wide: true, lp: [170, 60], a: 0.7, d: 4.6, g: 1, rolls: 2.4 });
    s.tone({ at: 0.1, f: [49, 34, 2], a: 0.2, d: 2.4, g: 0.35, rolls: 4 });
  } },
  rain_start: { bus: 'ambience', pri: 4, loud: -27, reach: 60, wet: 0.15, make: (s) => {
    s.scatter(22, 2, (at, k) => { const f = s.vary(1300 + 900 * k, 0.5); s.tone({ at, f: [f * 1.5, f, 0.02], a: 0.001, d: 0.035, g: 0.1 + 0.12 * k, pan: s.jitter(0.9) }); });
    s.noise({ at: 0.5, c: 'pink', wide: true, hp: 700, lp: 7000, a: 2, h: 0.6, d: 1.6, g: 0.34 });
    s.noise({ at: 0.4, c: 'dust', wide: true, hp: 1900, lp: 8000, a: 1.5, d: 2.2, g: 0.35, speed: 2.8 });
  } },

  grand_sword: { ...hero, loud: -12, reach: 40, wet: 0.35, make: (s) => {
    for (let i = 0; i < 7; i++) { const at = i * 0.13; whoosh(s, at, 900 + i * 260, 3600 + i * 420, 0.17, 0.3, 2.2); ring(s, at + 0.05, 720 * 2 ** ([0, 2, 5, 7, 9, 12, 14][i]! / 12), 0.9, 0.09); }
    s.noise({ at: 0.75, c: 'pink', bp: [300, 4200, 0.36], q: 1.5, a: 0.34, d: 0.04, g: 0.35 });
    s.noise({ at: 1.18, hp: 1400, a: 0.0008, d: 0.05, g: 1, drive: 3 }); thump(s, 1.18, 46, 1.1, 0.95);
    for (let i = 0; i < 7; i++) ring(s, 1.18 + i * 0.011, 610 + i * 137, 1.5, 0.12);
    s.noise({ at: 1.2, c: 'brown', wide: true, lp: [900, 80], a: 0.01, d: 1.9, g: 0.7, rolls: 7 });
  } },
  grand_staff: { ...hero, loud: -10, reach: 90, wet: 0.45, make: (s) => {
    seal(s, 0, 73.4, 2.1, 0.3); seal(s, 0.35, 146.8, 1.8, 0.2);
    s.noise({ c: 'brown', wide: true, lp: [90, 700, 1.4], a: 1.3, d: 0.3, g: 0.75, rolls: 3 });
    s.scatter(6, 1.5, (t, k) => {
      const at = 1.35 + t; s.tone({ at: at - 0.28, f: [1900 - 500 * k, 260, 0.28], a: 0.2, d: 0.09, g: 0.11, pan: s.jitter(0.8) });
      thump(s, at, 40 + 9 * k, 0.8, 0.8); s.noise({ at, wide: true, bp: [2300, 260], q: 0.5, a: 0.001, d: 0.4, g: 0.55, rolls: 25 }); glass(s, at, s.vary(980, 0.3), 0.7, 0.1, s.jitter(0.7));
    });
    s.noise({ at: 1.5, c: 'brown', wide: true, lp: [520, 70], a: 0.3, h: 0.8, d: 2.4, g: 0.95, rolls: 5 }); rubble(s, 1.7, 14, 2, 0.17);
  } },
  grand_bow: { ...hero, loud: -11, reach: 80, wet: 0.45, make: (s) => {
    twang(s, 0, 38, 0.7); whistle(s, 0.02, 700, 3400, 0.75, 0.3);
    [293.7, 440, 587.3, 880].forEach((f, i) => { s.tone({ at: 0.45 + i * 0.17, f, a: 0.12, d: 1.1, g: 0.12, vib: [5, 9], pan: i % 2 ? 0.4 : -0.4 }); s.noise({ at: 0.45 + i * 0.17, c: 'pink', wide: true, bp: [f * 1.5, f * 3], q: 1.6, a: 0.1, d: 0.4, g: 0.2 }); });
    whistle(s, 1.25, 4600, 420, 0.48, 0.42);
    s.noise({ at: 1.7, hp: 1700, a: 0.0008, d: 0.03, g: 1.1, drive: 3 }); thump(s, 1.7, 43, 1.3, 1); spark(s, 1.71, 0.6, 0.35); crackle(s, 1.76, 9, 0.7, 1500, 0.2);
    s.noise({ at: 1.72, c: 'brown', wide: true, lp: [1100, 75], a: 0.02, h: 0.2, d: 2.3, g: 0.95, rolls: 6 });
  } },
};
