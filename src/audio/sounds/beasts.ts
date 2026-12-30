/** Yaratık ve koruyucular. Ad: `<tür>_<tell|hurt|down>`, koruyucuda `<tür>_<wake|attack|hurt|calm>`. */
import { midiToHz } from '../random';
import type { Sweep, Synth } from '../synth';
import { MODES, MOTIF, type Mode } from '../music/theme';
import { BELL, crackle, flame, glass, rubble, spark, thump, whistle, whoosh, WOOD, type Book, type Sound } from './parts';

interface Throat { at?: number; f: Sweep; vowel: readonly (readonly [Sweep, number])[]; a?: number; h?: number; d: number; g: number; rough?: number; rolls?: number }
/** Gırtlak: pürüzlü testere dişi, koşut ünlü süzgeçlerinden geçer. */
const throat = (s: Synth, o: Throat): void => {
  for (const [bp, k] of o.vowel) s.tone({ at: o.at, wave: 'sawtooth', f: o.f, fm: [0.503, o.rough ?? 0.25], bp, q: 5, a: o.a ?? 0.03, h: o.h, d: o.d, g: o.g * k, rolls: o.rolls });
  s.noise({ at: o.at, c: 'pink', bp: o.vowel[0]![0], q: 1.5, a: o.a ?? 0.03, h: o.h, d: o.d, g: o.g * 0.35, rolls: o.rolls });
};
const bubbles = (s: Synth, at: number, n: number, span: number, g: number): void =>
  s.scatter(n, span, (t) => { const f = s.vary(330, 0.5); s.tone({ at: at + t, f: [f, f * 2.1, 0.06], a: 0.004, d: 0.06, g, pan: s.jitter(0.4) }); });

const small = (loud: number, make: Sound['make'], pri = 5): Sound => ({ make, loud, pri, reach: 9, wet: 0.2, bus: 'fx' });
const big = (loud: number, make: Sound['make']): Sound => ({ make, loud, pri: 8, reach: 45, wet: 0.4, bus: 'fx' });
/** Yenilen koruyucu sakinleşir: ana ezgiyi kendi çalgısıyla mırıldanır. */
const calm = (root: number, mode: Mode, beat: number, note: (s: Synth, at: number, midi: number, d: number) => void): Sound => big(-21, (s) => {
  let at = 0; for (const [deg, beats] of MOTIF) { note(s, at, root + mode[deg % 7]! + 12 * Math.floor(deg / 7), 0.5 + beats * beat); at += beats * beat; }
});

export const BEASTS: Book = {
  ink_hound_tell: small(-21, (s) => { throat(s, { f: [72, 96], vowel: [[430, 1], [1050, 0.45], [2300, 0.15]], a: 0.12, h: 0.25, d: 0.3, g: 0.8, rough: 0.6, rolls: 24 }); bubbles(s, 0.05, 6, 0.5, 0.13); }),
  ink_hound_hurt: small(-20, (s) => { throat(s, { f: [290, 150], vowel: [[820, 1], [1500, 0.6]], a: 0.008, d: 0.24, g: 0.8, rough: 0.35 }); bubbles(s, 0.04, 4, 0.16, 0.18); s.noise({ c: 'pink', bp: 640, d: 0.07, g: 0.6 }); }),
  ink_hound_down: small(-21, (s) => { throat(s, { f: [210, 62], vowel: [[[700, 300], 1], [1200, 0.4]], d: 0.7, g: 0.7, rough: 0.5, rolls: 16 }); bubbles(s, 0.2, 13, 0.9, 0.2); s.noise({ at: 0.35, c: 'brown', lp: [600, 130], a: 0.08, d: 0.6, g: 0.6 }); }),
  ink_hound_drip: small(-28, (s) => { bubbles(s, 0, 3, 0.25, 0.3); s.tone({ at: 0.22, f: [170, 90], a: 0.02, d: 0.3, g: 0.3 }); }, 3),

  shell_back_tell: small(-20, (s) => { s.scatter(5, 0.55, (at, k) => { s.modes({ at, f: 190 + 30 * k, r: WOOD, d: 0.09, g: 0.5 }); thump(s, at, 85, 0.08, 0.35); }); throat(s, { at: 0.1, f: [48, 58], vowel: [[240, 1], [620, 0.4]], a: 0.2, d: 0.6, g: 0.6, rolls: 12 }); }),
  shell_back_hurt: small(-19, (s) => { s.modes({ f: 260, r: [1, 1.63, 2.41], d: 0.16, g: 0.7 }); s.noise({ c: 'pink', bp: 1200, d: 0.05, g: 0.6 }); throat(s, { at: 0.04, f: [92, 66], vowel: [[330, 1], [800, 0.4]], d: 0.3, g: 0.6 }); }),
  shell_back_down: small(-19, (s) => { throat(s, { f: [85, 38], vowel: [[[380, 190], 1], [700, 0.35]], d: 0.9, g: 0.7, rolls: 10 }); thump(s, 0.75, 52, 0.45, 1); s.scatter(6, 0.5, (at) => s.modes({ at: at + 0.78, f: s.vary(240, 0.3), r: WOOD, d: 0.08, g: 0.3 })); }),

  whisper_tell: small(-24, (s) => { [[620, 1150], [380, 1900], [820, 1320]].forEach(([a, b], i) => { for (const f of [a!, b!, 2900]) s.noise({ at: i * 0.17, bp: f, q: 8, a: 0.05, d: 0.18, g: 0.5, pan: (i - 1) * 0.5 }); }); s.tone({ at: 0.1, f: [1174, 1318], a: 0.3, d: 0.35, g: 0.08, vib: [6, 30] }); }),
  whisper_hurt: small(-22, (s) => { glass(s, 0, 1480, 0.35, 0.24); s.noise({ bp: [2600, 900], q: 4, a: 0.005, d: 0.2, g: 0.7 }); }),
  whisper_down: small(-22, (s) => { [1568, 1318.5, 1174.7, 880, 659.3].forEach((f, i) => glass(s, i * 0.075, f, 0.7, 0.16, (i - 2) * 0.3)); s.noise({ at: 0.1, wide: true, bp: [2300, 480], q: 3, a: 0.1, d: 0.9, g: 0.5 }); }),

  bell_warden_tell: small(-19, (s) => { rubble(s, 0, 7, 0.55, 0.3); s.modes({ at: 0.25, f: 174.6, r: BELL, d: 1.6, g: 0.22, a: 0.09 }); }, 6),
  bell_warden_hurt: small(-18, (s) => { s.modes({ f: 233, r: BELL, d: 1.1, g: 0.28 }); s.noise({ c: 'pink', bp: 1700, d: 0.04, g: 0.7 }); rubble(s, 0.02, 3, 0.15, 0.3); }),
  bell_warden_down: small(-18, (s) => { [207.7, 174.6, 130.8].forEach((f, i) => s.modes({ at: i * 0.32, f, r: BELL, d: 1.9, g: 0.24 })); rubble(s, 0.3, 16, 1.2, 0.4); thump(s, 0.95, 48, 0.6, 0.9); }, 6),

  ice_fish_tell: small(-22, (s) => { s.scatter(8, 0.4, (at, k) => s.tone({ at, f: [900 + 700 * k, 1900 + 500 * k, 0.03], a: 0.002, d: 0.035, g: 0.3 })); s.noise({ c: 'brown', lp: [240, 700], a: 0.35, d: 0.12, g: 0.7 }); crackle(s, 0.36, 4, 0.12, 900, 0.2); }),
  ice_fish_hurt: small(-21, (s) => { s.tone({ f: [2100, 780, 0.12], fm: [1.41, 0.4], a: 0.003, d: 0.17, g: 0.4 }); s.noise({ bp: [1700, 600], a: 0.006, d: 0.18, g: 0.5 }); }),
  ice_fish_down: small(-21, (s) => { s.tone({ f: [1600, 420, 0.4], fm: [1.41, 0.3], a: 0.006, d: 0.45, g: 0.3, vib: [19, 90] }); s.noise({ at: 0.32, bp: [1300, 360], q: 0.7, a: 0.02, d: 0.6, g: 0.8 }); bubbles(s, 0.5, 8, 0.7, 0.2); }),

  ember_crow_tell: small(-21, (s) => { for (let i = 0; i < 2; i++) throat(s, { at: i * 0.24, f: [510, 390], vowel: [[1250, 1], [2400, 0.6]], a: 0.015, h: 0.05, d: 0.13, g: 0.6, rough: 0.7 }); s.noise({ c: 'dust', hp: 1500, a: 0.1, d: 0.5, g: 0.3 }); }),
  ember_crow_hurt: small(-20, (s) => { throat(s, { f: [720, 420], vowel: [[1600, 1], [2700, 0.5]], a: 0.006, d: 0.18, g: 0.7, rough: 0.8 }); s.noise({ c: 'dust', hp: 1200, d: 0.3, g: 0.6, speed: 1.5 }); }),
  ember_crow_down: small(-21, (s) => { throat(s, { f: [560, 170], vowel: [[[1500, 620], 1], [2300, 0.35]], d: 0.55, g: 0.6, rough: 0.7 }); flame(s, 0.2, 1, 0.5); s.scatter(5, 0.5, (at) => whoosh(s, at, 500, 260, 0.12, 0.3)); }),

  stone_sentinel_wake: big(-15, (s) => { s.noise({ c: 'brown', wide: true, lp: [120, 420, 1.6], a: 1.1, h: 0.5, d: 1.2, g: 0.9, rolls: 9 }); rubble(s, 0.1, 24, 2.2, 0.45); throat(s, { at: 1.1, f: [41, 33], vowel: [[170, 1], [430, 0.5], [900, 0.2]], a: 0.3, h: 0.5, d: 1.1, g: 0.9, rough: 0.4 }); thump(s, 1.9, 38, 0.8, 0.9); }),
  stone_sentinel_attack: big(-13, (s) => { s.noise({ c: 'brown', wide: true, bp: [130, 420, 0.4], a: 0.38, d: 0.08, g: 0.9 }); thump(s, 0.45, 40, 0.9, 1); s.noise({ at: 0.45, c: 'pink', lp: [2200, 200], a: 0.001, d: 0.35, g: 0.8 }); rubble(s, 0.47, 12, 0.9, 0.35); }),
  stone_sentinel_hurt: big(-16, (s) => { s.modes({ f: 148, r: [1, 1.63, 2.41], d: 0.3, g: 0.7 }); s.noise({ c: 'pink', bp: 900, d: 0.12, g: 0.8 }); rubble(s, 0.03, 9, 0.6, 0.45); throat(s, { at: 0.08, f: [58, 40], vowel: [[210, 1], [520, 0.4]], d: 0.6, g: 0.6 }); }),
  stone_sentinel_calm: calm(38, MODES.mixolydian, 0.42, (s, at, m, d) => { s.modes({ at, f: midiToHz(m), r: [1, 2, 3.01], a: 0.05, d: d * 1.4, g: 0.36 }); s.noise({ at, c: 'brown', lp: 300, a: 0.03, d: 0.25, g: 0.3 }); }),

  cliff_crane_wake: big(-16, (s) => { for (let i = 0; i < 3; i++) throat(s, { at: i * 0.42, f: [430 + i * 40, 610 + i * 60, 0.3], vowel: [[1050, 1], [1900, 0.7], [3100, 0.3]], a: 0.04, h: 0.12, d: 0.42, g: 0.6, rough: 0.12, rolls: 30 }); whoosh(s, 0.7, 180, 620, 1.1, 0.9, 1); }),
  cliff_crane_attack: big(-16, (s) => { whoosh(s, 0, 240, 1700, 0.5, 1, 1.1); throat(s, { at: 0.12, f: [820, 480], vowel: [[1500, 1], [2700, 0.6]], a: 0.02, d: 0.45, g: 0.5, rough: 0.2 }); s.noise({ at: 0.4, c: 'brown', wide: true, lp: [700, 140], a: 0.05, d: 0.7, g: 0.7 }); }),
  cliff_crane_hurt: big(-17, (s) => { throat(s, { f: [940, 520], vowel: [[1300, 1], [2300, 0.6]], a: 0.008, d: 0.4, g: 0.7, rough: 0.35 }); s.scatter(4, 0.4, (at) => whoosh(s, at, 420, 240, 0.14, 0.5)); }),
  cliff_crane_calm: calm(57, MODES.dorian, 0.4, (s, at, m, d) => whistle(s, at, midiToHz(m), midiToHz(m) * 1.003, d, 0.5)),

  root_mother_wake: big(-16, (s) => { s.scatter(17, 1.9, (at, k) => s.modes({ at, f: s.vary(110 + 60 * k, 0.4), r: WOOD, d: 0.2, g: 0.4, pan: s.jitter(0.7) })); throat(s, { at: 0.4, f: [55, 73, 1.2], vowel: [[[260, 420], 1], [[700, 1100], 0.5], [2400, 0.1]], a: 0.6, h: 0.5, d: 1.1, g: 0.8, rough: 0.1, rolls: 7 }); s.noise({ c: 'brown', wide: true, lp: 200, a: 0.8, d: 1.8, g: 0.8, rolls: 5 }); }),
  root_mother_attack: big(-15, (s) => { s.scatter(8, 0.32, (at) => s.modes({ at, f: s.vary(210, 0.4), r: WOOD, d: 0.06, g: 0.4 })); whoosh(s, 0.16, 260, 1500, 0.28, 0.8); thump(s, 0.42, 56, 0.5, 1); s.modes({ at: 0.42, f: 128, r: WOOD, d: 0.3, g: 0.6 }); }),
  root_mother_hurt: big(-17, (s) => { s.modes({ f: 165, r: WOOD, d: 0.2, g: 0.7 }); s.scatter(6, 0.2, (at) => s.noise({ at, c: 'pink', bp: s.vary(1500, 0.4), d: 0.03, g: 0.6 })); throat(s, { at: 0.05, f: [130, 82], vowel: [[480, 1], [1050, 0.6]], d: 0.7, g: 0.6 }); }),
  root_mother_calm: calm(40, MODES.dorian, 0.5, (s, at, m, d) => { s.string(m, { at, d: d + 0.9, g: 0.55, lp: 1700 }); s.modes({ at, f: midiToHz(m + 12), r: WOOD, d: 0.3, g: 0.12 }); }),

  frost_stag_wake: big(-17, (s) => { throat(s, { f: [116, 233, 0.9], vowel: [[520, 1], [980, 0.6], [2100, 0.2]], a: 0.3, h: 0.7, d: 1, g: 0.7, rough: 0.05 }); [587.3, 880, 1318.5].forEach((f, i) => glass(s, 0.5 + i * 0.22, f, 1.7, 0.13, i - 1)); s.noise({ wide: true, hp: 3500, a: 0.9, d: 1.2, g: 0.1 }); }),
  frost_stag_attack: big(-14, (s) => { s.scatter(3, 0.42, (at) => thump(s, at, 72, 0.13, 0.6)); thump(s, 0.5, 47, 0.7, 1); crackle(s, 0.5, 15, 0.9, 760, 0.45); s.noise({ at: 0.5, lp: [5200, 420], a: 0.001, d: 0.3, g: 0.6 }); }),
  frost_stag_hurt: big(-17, (s) => { crackle(s, 0, 7, 0.25, 1050, 0.4); throat(s, { at: 0.03, f: [260, 150], vowel: [[640, 1], [1250, 0.6]], d: 0.5, g: 0.6, rough: 0.1 }); }),
  frost_stag_calm: calm(59, MODES.aeolian, 0.5, (s, at, m, d) => glass(s, at, midiToHz(m), d * 1.7, 0.4)),

  last_guardian_wake: big(-11, (s) => { s.tone({ f: [31, 44, 1.6], a: 0.8, h: 0.9, d: 1.6, g: 0.8, drive: 2 }); throat(s, { at: 0.3, f: [36, 62, 1.1], vowel: [[[180, 330], 1], [[480, 800], 0.8], [1500, 0.35], [2700, 0.12]], a: 0.5, h: 1.1, d: 1.6, g: 1, rough: 0.55, rolls: 18 }); s.noise({ at: 0.4, c: 'brown', wide: true, lp: [260, 1100, 1.2], a: 0.8, h: 0.6, d: 1.7, g: 1, rolls: 10 }); spark(s, 1.1, 1.2, 0.2); }),
  last_guardian_attack: big(-11, (s) => { s.noise({ c: 'pink', bp: [240, 900, 0.45], a: 0.42, d: 0.08, g: 0.6 }); throat(s, { at: 0.42, f: [84, 47], vowel: [[420, 1], [980, 0.7], [2200, 0.35]], a: 0.02, h: 0.4, d: 0.9, g: 0.9, rough: 0.7, rolls: 26 }); flame(s, 0.42, 1.6, 0.9); thump(s, 0.42, 42, 0.8, 0.9); }),
  last_guardian_hurt: big(-14, (s) => { throat(s, { f: [118, 58], vowel: [[560, 1], [1200, 0.6]], a: 0.01, h: 0.12, d: 0.8, g: 0.9, rough: 0.6, rolls: 20 }); thump(s, 0, 55, 0.4, 0.8); s.noise({ c: 'brown', lp: [700, 150], d: 0.8, g: 0.6 }); }),
  last_guardian_calm: calm(36, MODES.phrygian, 0.55, (s, at, m, d) => { for (const [f, k] of [[330, 1], [760, 0.4]] as const) s.tone({ at, wave: 'sawtooth', f: midiToHz(m), bp: f, q: 2.5, a: 0.14, h: d * 0.3, d: d * 0.8, g: 0.6 * k, vib: [4.6, 12] }); }),
};
