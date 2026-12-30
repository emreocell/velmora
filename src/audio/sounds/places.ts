/** Yedi bölgenin yaşayan sesi: sürekli yatak + seyrek olaylar. Ağırlıklar saate bağlıdır. */
import type { RegionId } from '../../contracts';
import type { Space, NoiseColor } from '../bank';
import { smooth } from '../random';
import type { Synth } from '../synth';
import { BELL, crackle, flame, glass, rubble, thump, whistle, whoosh, WOOD } from './parts';

/** 0..1 gündüzlük; gün doğumu ve batımı yumuşak. */
export const daylight = (hour: number): number => smooth(hour, 5, 7.5) * (1 - smooth(hour, 18.5, 20.5));
const dusk = (hour: number): number => smooth(hour, 16, 18.5) * (1 - smooth(hour, 21, 23)) + smooth(hour, 4, 5.5) * (1 - smooth(hour, 7, 9));
const day = daylight;
const night = (hour: number): number => 1 - daylight(hour);
const always = (): number => 1;

export interface BedLayer {
  c: NoiseColor; type: BiquadFilterType; f: number; q?: number; g: number; speed?: number;
  /** Yavaş soluk: [Hz, derinlik] */ swell: readonly [number, number];
  /** Rüzgâr şiddetine duyarlık 0..1 */ wind: number;
  when?(hour: number): number;
}
export interface Happening { every: readonly [number, number]; g: number; when(hour: number): number; make(s: Synth): void }
export interface Place { bed: readonly BedLayer[]; events: readonly Happening[]; space: Space; wet: number }

const cricket = (s: Synth): void => {
  const f = s.vary(4300, 0.09), pan = s.jitter(0.95), n = 3 + Math.floor(s.rng.next() * 5);
  for (let i = 0; i < n; i++) s.tone({ at: i * 0.165, f, a: 0.012, h: 0.035, d: 0.03, g: 0.13, trem: [57, 0.9], pan });
};
/** Üç dört heceli, her seferinde başka cümle kuran küçük kuş. */
const bird = (s: Synth): void => {
  const f = s.vary(2700, 0.3), pan = s.jitter(0.9); let at = 0;
  for (let i = 0; i < 3 + Math.floor(s.rng.next() * 4); i++) { const up = s.vary(1.15, 0.25); s.tone({ at, f: [f * up, f * s.vary(1.05, 0.25)], a: 0.012, d: 0.09, g: 0.14, pan, vib: [31, 60] }); at += s.vary(0.13, 0.35); }
};
const gull = (s: Synth): void => {
  const pan = s.jitter(0.9), f = s.vary(1050, 0.1);
  for (let i = 0; i < 2 + Math.floor(s.rng.next() * 3); i++) s.tone({ at: i * 0.36, wave: 'sawtooth', f: [f * 1.25, f * 0.78, 0.3], bp: 2100, q: 1.6, lp: 4200, a: 0.045, h: 0.06, d: 0.2, g: 0.24 - i * 0.03, pan, vib: [24, 25] });
};
const surf = (s: Synth): void => {
  const pan = s.jitter(0.5);
  s.noise({ c: 'pink', wide: true, lp: [420, 2600, 1.7], a: 1.7, h: 0.2, d: 2.6, g: 0.5, pan }); s.noise({ at: 1.7, wide: true, hp: 2600, lp: 9000, a: 0.3, d: 2.9, g: 0.09, pan, rolls: 5 });
};
const farBell = (s: Synth): void => { const f = s.rng.next() < 0.5 ? 220 : 293.7; for (let i = 0; i < 2; i++) s.modes({ at: i * s.vary(1.3, 0.2), f, r: BELL, a: 0.012, d: 3.4, g: 0.1, pan: s.jitter(0.7) }); };
const howl = (s: Synth): void => { const f = s.vary(310, 0.3); s.noise({ c: 'pink', bp: [f, f * s.vary(1.5, 0.2)], q: 11, a: 1.6, h: 0.6, d: 2, g: 1.1, pan: s.jitter(0.7) }); };
const drip = (s: Synth): void => { const f = s.vary(1250, 0.35), pan = s.jitter(0.8); s.tone({ f: [f * 0.7, f * 1.35, 0.025], a: 0.001, d: 0.09, g: 0.3, pan }); s.tone({ at: 0.19, f: [f * 0.8, f * 1.5, 0.025], a: 0.001, d: 0.06, g: 0.09, pan: -pan }); };
const SPORES = [659.3, 740, 880, 987.8, 1174.7] as const;
const spores = (s: Synth): void => { for (let i = 0; i < 3; i++) glass(s, i * s.vary(0.3, 0.5), SPORES[Math.floor(s.rng.next() * SPORES.length)]!, 1.9, 0.07, s.jitter(0.9)); };
const page = (s: Synth): void => s.noise({ bp: [1300, 3600], q: 0.8, a: 0.12, d: 0.13, g: 0.2, pan: s.jitter(0.8), rolls: 28 });
const iceGroan = (s: Synth): void => {
  const pan = s.jitter(0.7); s.tone({ f: [s.vary(1500, 0.3), 170, 0.34], a: 0.002, d: 0.6, g: 0.18, pan }); s.tone({ at: 0.05, f: [88, 61], a: 0.2, d: 1.8, g: 0.3, pan, rolls: 5 }); crackle(s, 0.02, 4, 0.5, 880, 0.12);
};
const ember = (s: Synth): void => s.scatter(4, 0.7, (at) => { s.noise({ at, hp: 1100, a: 0.0008, d: s.vary(0.014, 0.5), g: s.vary(0.4, 0.6), pan: s.jitter(0.8) }); s.modes({ at, f: s.vary(720, 0.5), r: WOOD, d: 0.03, g: 0.12 }); });
const anvil = (s: Synth): void => { const pan = s.jitter(0.6); for (let i = 0; i < 3; i++) s.modes({ at: i * 0.62, f: 1240, r: [1, 2.76, 5.4], d: 0.7, g: 0.07, pan }); };
/** Soğuyan taşın gece iç çekişi. */
const vent = (s: Synth): void => {
  const pan = s.jitter(0.8), f = s.vary(196, 0.2); s.noise({ c: 'pink', hp: 900, lp: 3800, a: 0.9, d: 1.6, g: 0.16, pan, rolls: 9 }); s.tone({ at: 0.2, f: [f, f * 0.84], a: 0.8, d: 1.5, g: 0.13, vib: [2.5, 18], pan });
};
const mill = (s: Synth): void => { s.modes({ f: 118, r: WOOD, a: 0.01, d: 0.28, g: 0.24, pan: 0.5 }); s.tone({ at: 0.3, wave: 'sawtooth', f: [240, 310], bp: 900, q: 6, a: 0.2, d: 0.35, g: 0.1, pan: 0.5, rolls: 22 }); };
const owl = (s: Synth): void => { const pan = s.jitter(0.9); [0, 0.42, 0.6].forEach((at) => s.tone({ at, f: [392, 370], a: 0.06, h: 0.06, d: 0.16, g: 0.2, pan })); };

export const PLACES: Record<RegionId, Place> = {
  goldenfield: { space: 'open', wet: 0.14, bed: [
    { c: 'pink', type: 'bandpass', f: 3300, q: 0.5, g: 0.13, swell: [0.13, 0.7], wind: 0.8 },
    { c: 'pink', type: 'bandpass', f: 1700, q: 0.9, g: 0.05, swell: [0.31, 0.8], wind: 0.9 },
    { c: 'brown', type: 'lowpass', f: 380, g: 0.05, swell: [0.07, 0.5], wind: 0.9 },
    { c: 'dust', type: 'highpass', f: 4200, g: 0.02, speed: 3, swell: [0.21, 0.6], wind: 0.6 },
  ], events: [
    { every: [0.5, 2.6], g: 0.6, when: (h) => Math.max(night(h), dusk(h) * 0.7, 0.12), make: cricket },
    { every: [2.5, 8], g: 0.75, when: (h) => Math.max(day(h), dusk(h) * 0.7), make: bird },
    { every: [6, 11], g: 0.5, when: day, make: mill },
    { every: [18, 40], g: 0.7, when: night, make: owl },
  ] },
  mirrorcove: { space: 'open', wet: 0.16, bed: [
    { c: 'pink', type: 'lowpass', f: 900, g: 0.09, swell: [0.11, 0.6], wind: 0.4 },
    { c: 'white', type: 'highpass', f: 4300, g: 0.012, swell: [0.09, 0.8], wind: 0.3 },
    { c: 'pink', type: 'bandpass', f: 1500, q: 0.6, g: 0.04, swell: [0.31, 0.3], wind: 0 },
  ], events: [
    { every: [4.5, 8], g: 0.42, when: always, make: surf },
    { every: [4, 13], g: 0.5, when: day, make: gull },
    { every: [5, 12], g: 0.5, when: always, make: (s) => s.scatter(3, 0.9, (at) => s.modes({ at, f: s.vary(150, 0.2), r: WOOD, d: 0.12, g: 0.25, pan: s.jitter(0.7) })) },
    { every: [1.5, 5], g: 0.35, when: night, make: cricket },
  ] },
  windteeth: { space: 'canyon', wet: 0.4, bed: [
    { c: 'pink', type: 'bandpass', f: 420, q: 2.2, g: 0.18, swell: [0.09, 0.8], wind: 1 },
    { c: 'brown', type: 'lowpass', f: 240, g: 0.08, swell: [0.06, 0.5], wind: 0.8 },
    { c: 'pink', type: 'bandpass', f: 1180, q: 5, g: 0.09, swell: [0.17, 0.95], wind: 1, when: (h) => 0.35 + 0.65 * night(h) },
    { c: 'pink', type: 'bandpass', f: 2600, q: 0.6, g: 0.035, swell: [0.23, 0.7], wind: 0.9, when: day },
  ], events: [
    { every: [9, 22], g: 0.4, when: night, make: owl },
    { every: [7, 18], g: 0.75, when: always, make: farBell },
    { every: [3, 7], g: 0.5, when: (h) => 0.35 + 0.65 * night(h), make: howl },
    { every: [15, 34], g: 0.4, when: always, make: (s) => rubble(s, 0, 7, 1.3, 0.3) },
    { every: [14, 30], g: 0.5, when: day, make: (s) => s.tone({ f: [2300, 1500, 0.7], a: 0.06, d: 0.8, g: 0.17, vib: [9, 60], pan: s.jitter(0.9) }) },
  ] },
  rootlibrary: { space: 'hall', wet: 0.6, bed: [
    { c: 'brown', type: 'lowpass', f: 190, g: 0.055, swell: [0.05, 0.4], wind: 0.1 },
    { c: 'pink', type: 'bandpass', f: 620, q: 1.2, g: 0.035, swell: [0.08, 0.7], wind: 0.2 },
  ], events: [
    { every: [1.6, 6], g: 0.42, when: always, make: drip },
    { every: [3, 9], g: 0.6, when: (h) => 0.45 + 0.55 * night(h), make: spores },
    { every: [9, 24], g: 0.5, when: always, make: page },
    { every: [12, 30], g: 0.5, when: always, make: (s) => { s.tone({ wave: 'sawtooth', f: [62, 81], bp: 340, q: 4, a: 0.7, d: 0.9, g: 0.5, rolls: 13 }); s.modes({ at: 0.9, f: 130, r: WOOD, d: 0.25, g: 0.2 }); } },
  ] },
  froststrait: { space: 'canyon', wet: 0.38, bed: [
    { c: 'pink', type: 'bandpass', f: 760, q: 1.4, g: 0.1, swell: [0.08, 0.8], wind: 1 },
    { c: 'white', type: 'highpass', f: 5200, g: 0.024, swell: [0.14, 0.9], wind: 1 },
    { c: 'brown', type: 'lowpass', f: 150, g: 0.06, swell: [0.04, 0.4], wind: 0.3 },
  ], events: [
    { every: [5, 15], g: 0.75, when: always, make: iceGroan },
    { every: [5, 12], g: 0.38, when: always, make: howl },
    { every: [4, 11], g: 0.5, when: night, make: (s) => { const f = s.vary(1480, 0.2); s.tone({ f: [f, f * 1.12], a: 1.4, d: 1.8, g: 0.07, vib: [3, 25], pan: s.jitter(0.9) }); s.tone({ at: 0.3, f: f * 1.5, a: 1.2, d: 1.5, g: 0.04, vib: [2.3, 30], pan: s.jitter(0.9) }); } },
    { every: [10, 24], g: 0.4, when: always, make: (s) => { s.modes({ f: 96, r: WOOD, a: 0.02, d: 0.6, g: 0.4 }); s.tone({ at: 0.2, wave: 'sawtooth', f: [150, 205], bp: 700, q: 6, a: 0.5, d: 0.6, g: 0.25, rolls: 15 }); } },
  ] },
  ashcrown: { space: 'canyon', wet: 0.3, bed: [
    { c: 'brown', type: 'lowpass', f: 160, g: 0.11, swell: [0.05, 0.5], wind: 0.4 },
    { c: 'dust', type: 'bandpass', f: 1900, q: 0.5, g: 0.07, speed: 0.4, swell: [0.12, 0.6], wind: 0 },
    { c: 'pink', type: 'bandpass', f: 520, q: 1.8, g: 0.08, swell: [0.1, 0.7], wind: 1, when: (h) => 0.3 + 0.7 * day(h) },
    { c: 'pink', type: 'bandpass', f: 2400, q: 0.6, g: 0.03, swell: [0.19, 0.7], wind: 0.8, when: day },
  ], events: [
    { every: [4, 10], g: 0.6, when: night, make: vent },
    { every: [0.6, 2.6], g: 0.5, when: always, make: ember },
    { every: [9, 22], g: 0.6, when: always, make: (s) => { thump(s, 0, 41, 1.1, 0.2); s.noise({ c: 'brown', wide: true, lp: [260, 80], a: 0.4, d: 2.6, g: 0.3, rolls: 4 }); } },
    { every: [8, 20], g: 0.4, when: always, make: (s) => flame(s, 0, 1.6, 0.5) },
    { every: [14, 32], g: 0.5, when: day, make: anvil },
  ] },
  observatory: { space: 'open', wet: 0.3, bed: [
    { c: 'pink', type: 'bandpass', f: 540, q: 1, g: 0.09, swell: [0.07, 0.7], wind: 0.9 },
    { c: 'pink', type: 'bandpass', f: 2100, q: 0.7, g: 0.045, swell: [0.17, 0.8], wind: 0.9 },
    { c: 'brown', type: 'lowpass', f: 260, g: 0.05, swell: [0.05, 0.4], wind: 0.7 },
  ], events: [
    { every: [6, 16], g: 0.5, when: always, make: (s) => s.tone({ f: s.vary(1760, 0.02), a: 1.2, d: 2.4, g: 0.05, vib: [4, 9], pan: s.jitter(0.8) }) },
    { every: [4, 12], g: 0.55, when: day, make: bird },
    { every: [1.5, 5], g: 0.45, when: night, make: cricket },
    { every: [12, 26], g: 0.45, when: always, make: (s) => { whistle(s, 0, 480, 590, 1.6, 0.6); whoosh(s, 0.4, 300, 700, 1.2, 0.3); } },
  ] },
};
