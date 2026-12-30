/** Atın sesleri: ıslık, kişneme, nal, soluk, koşum takımı; yaya basılan kum ve toprak. */
import type { Sweep, Synth } from '../synth';
import { METAL, STONE, WOOD, type Book, type Sound } from './parts';

/** Nal müziğin, rüzgârın ve savaşın altında kalmaz: `hero` yolu kısılmaz. */
const hoof = (loud: number, make: Sound['make']): Sound => ({ make, loud, pri: 4, reach: 12, wet: 0.12, bus: 'hero' });
const step = (loud: number, make: Sound['make']): Sound => ({ make, loud, pri: 2, reach: 3.5, wet: 0.1, bus: 'fx' });
const voice = (loud: number, reach: number, wet: number, make: Sound['make'], pri = 5): Sound => ({ make, loud, pri, reach, wet, bus: 'hero' });

/** Yarım tonluk gövdenin yere inişi: göğse vuran dip, küçük hoparlörde de duyulan orta, kısa toprak. */
const weight = (s: Synth, f: number, d: number, g: number): void => {
  s.tone({ f: [f * 2.2, f, 0.05], a: 0.002, d, g, drive: 2.2 });
  s.tone({ wave: 'triangle', f: [f * 5.4, f * 3.1, 0.04], a: 0.001, d: d * 0.45, g: g * 0.55 });
  s.noise({ c: 'pink', bp: s.vary(430, 0.15), q: 1.2, a: 0.001, d: d * 0.3, g: g * 0.6 });
  s.noise({ c: 'brown', lp: [f * 9, f * 4], a: 0.001, d: d * 0.6, g: g * 0.75 });
};
/** Nalın sert kenarı. */
const shoe = (s: Synth, f: number, r: readonly number[], d: number, g: number): void => {
  s.modes({ f: s.vary(f, 0.09), r, d, g, damp: 0.6 }); s.noise({ c: 'pink', bp: f * 2.1, q: 1.1, a: 0.0008, d: 0.022, g: g * 1.1 });
};
/** Basınca kayan taneler: kum, kar, çakıl. */
const grains = (s: Synth, from: number, to: number, d: number, g: number, rolls: number): void => {
  s.noise({ at: 0.008, bp: [from, to], q: 0.9, a: d * 0.22, d: d * 0.8, g, rolls });
};

/** Parmak ıslığı: saf ses, altında ince soluk. */
const note = (s: Synth, at: number, f: Sweep, a: number, h: number, d: number, g: number): void => {
  s.tone({ at, f, a, h, d, g, vib: [5.6, 13] }); s.tone({ at, wave: 'triangle', f, a: a * 1.3, h, d: d * 0.7, g: g * 0.12 });
  s.noise({ at, bp: f, q: 11, a, h, d, g: g * 0.55 });
};
/** Kişnemenin titreyen gırtlağı: tepeden aşağı dalgalanarak iner. */
const throat = (s: Synth, at: number, f: Sweep, a: number, h: number, d: number, g: number, bright: number): void => {
  for (const [bp, k] of [[780, 1], [1650, 0.7 * bright], [2700, 0.3 * bright]] as const) s.tone({ at, wave: 'sawtooth', f, fm: [0.5, 0.12], vib: [10.5, 95], trem: [10.5, 0.45], bp, q: 3.2, a, h, d, g: g * k });
  s.noise({ at, c: 'pink', bp: [1500, 700], q: 0.9, a, h, d, g: g * 0.3 * bright, rolls: 22 });
};
const neigh = (s: Synth, bright: number): void => {
  throat(s, 0, [430, 860, 0.22], 0.05, 0.12, 0.16, 0.5, bright);
  throat(s, 0.24, [900, 560, 0.75], 0.04, 0.42, 0.34, 0.65, bright);
  throat(s, 0.92, [540, 300, 0.4], 0.05, 0.08, 0.34, 0.4, bright);
};
/** Dudağı titreten burun soluğu. */
const flutter = (s: Synth, at: number, d: number, g: number): void => {
  s.noise({ at, c: 'pink', bp: [620, 380], q: 0.7, a: 0.03, h: d * 0.3, d: d * 0.7, g, trem: [27, 0.75] });
  s.noise({ at, c: 'white', bp: [2400, 1500], q: 0.6, a: 0.02, d: d * 0.8, g: g * 0.22 });
};

export const STEED: Book = {
  whistle_call: voice(-21, 40, 0.45, (s) => { note(s, 0, [1090, 1175, 0.06], 0.03, 0.1, 0.07, 0.5); note(s, 0.24, [1175, 1568, 0.1], 0.035, 0.34, 0.2, 0.62); }, 7),
  whistle_short: voice(-29, 10, 0.2, (s) => { note(s, 0, [1130, 930, 0.2], 0.03, 0.05, 0.13, 0.25); s.noise({ c: 'pink', bp: [1500, 900], q: 1, a: 0.04, d: 0.26, g: 0.3 }); }),
  neigh: voice(-21, 24, 0.35, (s) => neigh(s, 1), 6),
  neigh_far: voice(-27, 60, 0.85, (s) => neigh(s, 0.35), 6),
  snort: voice(-29, 6, 0.12, (s) => { flutter(s, 0, 0.34, 0.6); if (s.rng.next() > 0.5) flutter(s, 0.38, 0.22, 0.35); }, 3),
  tack: voice(-35, 5, 0.08, (s) => {
    s.scatter(3, 0.12, (at) => s.modes({ at, f: s.vary(1850, 0.25), r: METAL, d: 0.07, g: 0.1, damp: 0.7, pan: s.jitter(0.4) }));
    s.noise({ at: 0.02, c: 'pink', bp: [520, 760], q: 5, a: 0.05, d: 0.12, g: 0.35, rolls: 60 });
  }, 1),

  hoof_grass: hoof(-20, (s) => { weight(s, 66, 0.2, 0.95); s.noise({ bp: [1900, 1100], q: 0.7, a: 0.012, d: 0.075, g: 0.2, rolls: 40 }); }),
  hoof_soil: hoof(-19.5, (s) => { weight(s, 74, 0.17, 0.95); shoe(s, 240, STONE, 0.05, 0.2); grains(s, 2300, 1400, 0.1, 0.17, 70); }),
  hoof_stone: hoof(-20, (s) => { weight(s, 88, 0.12, 0.75); shoe(s, 610, STONE, 0.075, 0.42); shoe(s, 1240, METAL, 0.04, 0.1); }),
  hoof_wood: hoof(-19.5, (s) => { weight(s, 82, 0.2, 0.7); s.modes({ f: s.vary(168, 0.07), r: WOOD, d: 0.2, g: 0.6 }); s.noise({ c: 'pink', bp: 820, d: 0.03, g: 0.35 }); }),
  hoof_snow: hoof(-21, (s) => { weight(s, 58, 0.17, 0.85); grains(s, 1100, 1900, 0.16, 0.42, 75); s.noise({ c: 'dust', hp: 1300, a: 0.02, d: 0.13, g: 0.3, speed: 2.2 }); }),
  hoof_sand: hoof(-21, (s) => { weight(s, 56, 0.2, 0.95); grains(s, 1500, 620, 0.2, 0.34, 34); }),
  hoof_water: hoof(-20, (s) => {
    weight(s, 70, 0.16, 0.6); s.noise({ bp: [1000, 480], q: 0.7, a: 0.008, d: 0.24, g: 0.6 }); s.noise({ at: 0.05, bp: [2600, 3400], q: 0.8, a: 0.04, d: 0.24, g: 0.18, rolls: 45 });
    s.scatter(4, 0.2, (at) => { const f = s.vary(520, 0.4); s.tone({ at: at + 0.04, f: [f, f * 1.8, 0.05], a: 0.004, d: 0.05, g: 0.16, pan: s.jitter(0.4) }); });
  }),

  step_soil: step(-31, (s) => { for (const [at, g] of [[0, 1], [s.vary(0.075, 0.25), 0.55]] as const) { s.noise({ at, c: 'brown', lp: 330, a: 0.003, d: 0.06, g: 0.7 * g }); s.noise({ at, bp: [2100, 1500], q: 0.8, a: 0.006, d: 0.055, g: 0.24 * g, rolls: 70 }); } }),
  step_sand: step(-32, (s) => { for (const [at, g] of [[0, 1], [s.vary(0.09, 0.25), 0.6]] as const) { s.noise({ at, bp: [1500, 760], q: 0.8, a: 0.03, d: 0.13, g: 0.5 * g, rolls: 34 }); s.noise({ at, c: 'brown', lp: 190, a: 0.01, d: 0.08, g: 0.5 * g }); } }),
};
