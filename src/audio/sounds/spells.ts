/** 12 büyünün atılış ve çarpma sesleri, 6 tepkime. Silah "nasıl", element "ne" duyulur. */
import type { Synth } from '../synth';
import { crackle, flame, glass, ring, rubble, seal, spark, thump, twang, whistle, whoosh, type Book, type Sound } from './parts';

const cast = (loud: number, make: Sound['make'], reach = 12): Sound => ({ make, loud, reach, pri: 7, wet: 0.18, bus: 'fx' });
const hit = (loud: number, make: Sound['make'], reach = 18): Sound => ({ make, loud, reach, pri: 7, wet: 0.26, bus: 'fx' });
const react = (make: Sound['make']): Sound => ({ make, loud: -15, reach: 26, pri: 8, wet: 0.32, bus: 'fx' });
const knock = (s: Synth, at: number, g: number): void => { s.modes({ at, f: 215, r: [1, 2.57, 4.1], d: 0.14, g }); thump(s, at, 62, 0.22, g * 0.8); };

const SWORD: Book = {
  sword_fire_cast: cast(-18, (s) => { whoosh(s, 0, 380, 1900, 0.32, 0.5); flame(s, 0.05, 0.85, 0.6); ring(s, 0.04, 830, 0.5, 0.07); }),
  sword_fire_hit: hit(-17, (s) => { thump(s, 0, 70, 0.35, 0.8); s.noise({ c: 'pink', bp: [2400, 420], d: 0.16, g: 0.6 }); flame(s, 0.03, 0.7, 0.5); }),
  sword_frost_cast: cast(-19, (s) => {
    whoosh(s, 0, 2600, 700, 0.24, 0.45); s.scatter(7, 0.55, (at, k) => { glass(s, at + 0.06, 1250 + 900 * k, 0.4, 0.13, k * 1.2 - 0.6); s.noise({ at: at + 0.06, hp: 3000, a: 0.0008, d: 0.03, g: 0.24 }); });
    s.noise({ at: 0.1, wide: true, hp: 4200, a: 0.12, d: 0.6, g: 0.1 });
  }),
  sword_frost_hit: hit(-18, (s) => { thump(s, 0, 88, 0.2, 0.6); crackle(s, 0, 8, 0.32, 1150, 0.4); s.noise({ c: 'pink', bp: 780, d: 0.1, g: 0.5 }); }),
  sword_wind_cast: cast(-19, (s) => { for (let i = 0; i < 4; i++) s.noise({ at: i * 0.14, c: 'pink', bp: [640 + i * 130, 2300 - i * 180, 0.16], q: 2.4, a: 0.06, d: 0.16, g: 0.55, pan: i % 2 ? 0.65 : -0.65 }); s.noise({ c: 'brown', lp: 480, a: 0.2, d: 0.6, g: 0.4, rolls: 9 }); }),
  sword_wind_hit: hit(-20, (s) => { s.scatter(4, 0.16, (at) => s.noise({ at, bp: [3400, 1000], q: 1.6, a: 0.003, d: 0.07, g: 0.6, pan: s.jitter(0.5) })); thump(s, 0, 95, 0.14, 0.45); whoosh(s, 0.08, 900, 300, 0.4, 0.4); }),
  sword_storm_cast: cast(-17, (s) => { s.noise({ c: 'pink', bp: [300, 6200, 0.1], q: 1.5, a: 0.09, d: 0.03, g: 0.7 }); s.noise({ at: 0.1, hp: 2100, a: 0.0008, d: 0.018, g: 1, drive: 3 }); spark(s, 0.1, 0.4, 0.5); ring(s, 0.1, 1170, 0.6, 0.12); }),
  sword_storm_hit: hit(-15, (s) => { s.noise({ hp: 1500, a: 0.0008, d: 0.03, g: 1, drive: 3 }); spark(s, 0.005, 0.5, 0.55); thump(s, 0, 54, 0.45, 0.85); s.noise({ at: 0.03, c: 'brown', lp: [420, 90], d: 0.8, g: 0.6, rolls: 11 }); }, 26),
};

const STAFF: Book = {
  staff_fire_cast: cast(-19, (s) => { knock(s, 0, 0.35); seal(s, 0.04, 220, 0.9, 0.17); s.noise({ at: 0.08, c: 'brown', lp: [280, 1300], a: 0.45, d: 0.3, g: 0.6, rolls: 8 }); s.tone({ at: 0.1, wave: 'triangle', f: [440, 660, 0.5], a: 0.3, d: 0.35, g: 0.13, vib: [7, 18] }); }),
  staff_fire_hit: hit(-12, (s) => { thump(s, 0, 44, 0.9, 1); s.noise({ wide: true, lp: [5200, 300, 0.5], a: 0.002, d: 0.6, g: 0.6 }); flame(s, 0.06, 1.7, 0.8); s.noise({ at: 0.1, c: 'brown', wide: true, lp: [380, 70], a: 0.05, d: 1.8, g: 0.7, rolls: 6 }); rubble(s, 0.25, 6, 0.7, 0.12); }, 40),
  staff_frost_cast: cast(-20, (s) => { knock(s, 0, 0.32); seal(s, 0.04, 329.6, 1.1, 0.14); s.scatter(9, 0.8, (at, k) => glass(s, at + 0.12, 1600 * 2 ** (Math.floor(k * 5) * 2 / 12), 0.55, 0.06, s.jitter(0.8))); s.noise({ at: 0.1, wide: true, hp: 3600, a: 0.5, d: 0.5, g: 0.09 }); }),
  staff_frost_hit: hit(-17, (s) => { thump(s, 0, 66, 0.4, 0.6); crackle(s, 0, 16, 1.1, 900, 0.32); [523.3, 784, 1174.7, 1568].forEach((f, i) => glass(s, 0.12 + i * 0.14, f, 1.3, 0.1, i % 2 ? 0.5 : -0.5)); s.noise({ at: 0.05, wide: true, hp: 3000, a: 0.2, d: 1.3, g: 0.12 }); }, 30),
  staff_wind_cast: cast(-20, (s) => { knock(s, 0, 0.32); seal(s, 0.04, 246.9, 0.8, 0.13); s.noise({ at: 0.06, c: 'pink', bp: [260, 1500], q: 3, a: 0.5, d: 0.4, g: 0.7, trem: [6, 0.5] }); }),
  staff_wind_hit: hit(-17, (s) => { s.noise({ c: 'pink', wide: true, bp: [340, 760, 1], q: 1.3, a: 0.25, h: 0.5, d: 1.3, g: 0.85, trem: [4.4, 0.6] }); s.noise({ c: 'brown', wide: true, lp: 330, a: 0.15, h: 0.6, d: 1.2, g: 0.8, trem: [4.4, 0.4] }); s.noise({ bp: [900, 1900, 1], q: 9, a: 0.4, d: 1.2, g: 0.3, trem: [4.4, 0.7] }); }, 32),
  staff_storm_cast: cast(-18, (s) => { knock(s, 0, 0.6); s.noise({ c: 'brown', lp: 210, d: 0.7, g: 0.6 }); seal(s, 0.1, 146.8, 1.3, 0.2); s.scatter(8, 0.8, (at) => s.noise({ at: at + 0.12, c: 'dust', hp: 2400, a: 0.002, d: 0.06, g: 0.35, pan: s.jitter(0.8) })); s.tone({ at: 0.1, wave: 'sawtooth', f: [49, 73, 0.9], lp: 420, a: 0.5, d: 0.5, g: 0.16, trem: [13, 0.6] }); }, 20),
  /** Vuruşun kendisi `bolt_strike`; bu, yerin verdiği cevap: taş, eriyen cam, buhar. */
  staff_storm_hit: hit(-17, (s) => { rubble(s, 0.05, 15, 1.4, 0.4); s.noise({ at: 0.05, c: 'brown', lp: [300, 80], a: 0.01, d: 1.2, g: 0.7, rolls: 9 }); s.noise({ at: 0.35, wide: true, hp: 2700, lp: 9000, a: 0.25, d: 2.1, g: 0.17, rolls: 6 }); s.scatter(8, 2, (at) => glass(s, at + 0.6, s.vary(1500, 0.5), 0.5, 0.07, s.jitter(0.6))); }, 45),
};

const BOW: Book = {
  bow_fire_cast: cast(-19, (s) => { twang(s, 0, 47, 0.7); whistle(s, 0.02, 1500, 900, 0.4, 0.2); flame(s, 0.03, 0.5, 0.36); }),
  bow_fire_hit: hit(-14, (s) => { s.modes({ f: 260, r: [1, 2.57], d: 0.09, g: 0.5 }); s.noise({ at: 0.05, c: 'dust', hp: 2600, a: 0.7, d: 0.2, g: 0.32, speed: 1.4 }); s.tone({ at: 0.1, f: [300, 1300, 0.85], a: 0.75, d: 0.1, g: 0.08 }); thump(s, 1, 52, 0.6, 1); s.noise({ at: 1, lp: [4200, 260], a: 0.002, d: 0.4, g: 0.7 }); flame(s, 1.03, 0.9, 0.6); }, 26),
  bow_frost_cast: cast(-21, (s) => { twang(s, 0, 52, 0.55); s.tone({ at: 0.02, f: [2637, 2349, 0.4], a: 0.03, d: 0.5, g: 0.1 }); glass(s, 0.03, 1760, 0.8, 0.11); s.noise({ at: 0.02, hp: 5200, a: 0.05, d: 0.4, g: 0.1 }); }),
  bow_frost_hit: hit(-18, (s) => { s.noise({ hp: 2600, a: 0.0008, d: 0.03, g: 0.8 }); crackle(s, 0.01, 11, 0.2, 1500, 0.32); s.tone({ at: 0.2, f: 1174.7, a: 0.03, d: 1.3, g: 0.15 }); glass(s, 0.2, 587.3, 1.6, 0.2); s.tone({ at: 0.03, f: [150, 58, 0.16], d: 0.4, g: 0.6 }); }),
  bow_wind_cast: cast(-19, (s) => { twang(s, 0, 45, 0.65); whistle(s, 0.01, 620, 1250, 1.1, 0.34); s.noise({ at: 0.02, c: 'pink', wide: true, bp: [1300, 330], q: 0.9, a: 0.07, d: 1, g: 0.5 }); }),
  bow_wind_hit: hit(-20, (s) => { s.noise({ c: 'pink', bp: [4200, 500, 0.22], q: 1.1, a: 0.02, d: 0.28, g: 0.8 }); thump(s, 0.02, 105, 0.13, 0.55); whistle(s, 0.08, 1900, 850, 0.5, 0.18); }),
  bow_storm_cast: cast(-15, (s) => { s.string(40, { d: 0.4, g: 0.6 }); s.noise({ hp: 1800, a: 0.0008, d: 0.014, g: 1.1, drive: 4 }); s.tone({ f: [5200, 300, 0.2], a: 0.001, d: 0.24, g: 0.3 }); spark(s, 0.004, 0.55, 0.5); s.noise({ at: 0.03, c: 'pink', wide: true, lp: [2600, 160], d: 1.1, g: 0.4, rolls: 13 }); }, 30),
  bow_storm_hit: hit(-14, (s) => { s.noise({ hp: 1200, a: 0.0008, d: 0.025, g: 1.1, drive: 3 }); thump(s, 0, 50, 0.6, 0.9); spark(s, 0, 0.7, 0.45); s.noise({ at: 0.05, c: 'brown', wide: true, lp: [500, 80], d: 1.3, g: 0.7, rolls: 9 }); }, 34),
};

const REACTIONS: Book = {
  react_fire_wind: react((s) => { flame(s, 0, 2.2, 0.8); s.noise({ c: 'pink', wide: true, bp: [300, 820, 1.2], q: 2, a: 0.4, h: 0.4, d: 1.3, g: 0.8, trem: [5.2, 0.7] }); s.noise({ c: 'brown', lp: 240, a: 0.3, h: 0.5, d: 1.3, g: 0.8, trem: [5.2, 0.5] }); thump(s, 0, 48, 0.6, 0.7); }),
  react_frost_storm: react((s) => { for (let i = 0; i < 5; i++) { const at = i * 0.15, pan = (i % 2 ? 1 : -1) * 0.7; s.noise({ at, hp: 2300, a: 0.0008, d: 0.022, g: 0.8, pan, drive: 2 }); glass(s, at, 880 * 2 ** ([0, 3, 7, 10, 14][i]! / 12), 0.9, 0.2, pan); s.noise({ at, c: 'dust', hp: 2000, d: 0.16, g: 0.5, pan, speed: 2 }); } thump(s, 0, 60, 0.4, 0.7); }),
  react_fire_frost: react((s) => { thump(s, 0, 50, 0.6, 0.9); s.noise({ wide: true, hp: 1300, lp: [9000, 2400], a: 0.006, h: 0.12, d: 1.9, g: 0.5 }); s.noise({ c: 'pink', wide: true, bp: [1400, 380], a: 0.02, d: 1.2, g: 0.5, rolls: 8 }); crackle(s, 0.02, 6, 0.3, 1300, 0.16); }),
  react_wind_storm: react((s) => { s.noise({ c: 'brown', wide: true, lp: [180, 460, 0.9], a: 0.7, h: 0.3, d: 1.5, g: 1, trem: [3.1, 0.6] }); s.noise({ c: 'pink', wide: true, bp: [420, 1100, 1], q: 2.4, a: 0.6, d: 1.4, g: 0.6, trem: [3.1, 0.7] }); s.scatter(5, 1.5, (at) => { spark(s, at + 0.2, 0.16, 0.38); s.noise({ at: at + 0.2, hp: 1900, a: 0.0008, d: 0.015, g: 0.6 }); }); s.tone({ f: [44, 60, 1], a: 0.6, d: 1.4, g: 0.5 }); }),
  react_frost_wind: react((s) => { s.noise({ wide: true, bp: [1500, 3300, 1.1], q: 1.2, a: 0.5, h: 0.4, d: 1.3, g: 0.55, rolls: 7 }); s.noise({ c: 'pink', wide: true, bp: [620, 1250, 0.9], q: 7, a: 0.4, h: 0.3, d: 1.3, g: 0.7, rolls: 4 }); s.scatter(14, 1.7, (at) => glass(s, at + 0.1, s.vary(2500, 0.4), 0.3, 0.05, s.jitter(0.9))); s.noise({ c: 'brown', lp: 260, a: 0.4, d: 1.7, g: 0.6 }); }),
  react_fire_storm: react((s) => { s.noise({ hp: 1500, a: 0.0008, d: 0.025, g: 1, drive: 3 }); spark(s, 0, 0.6, 0.45); thump(s, 0, 47, 0.7, 0.9); s.tone({ at: 0.15, wave: 'triangle', f: [784, 196, 1.3], lp: 1800, a: 0.1, d: 1.5, g: 0.16, vib: [6, 40] }); flame(s, 0.1, 1.5, 0.55); s.scatter(6, 1.2, (at) => glass(s, at + 0.7, s.vary(1050, 0.4), 0.7, 0.1, s.jitter(0.6))); }),
};

export const SPELLS: Book = { ...SWORD, ...STAFF, ...BOW, ...REACTIONS };
