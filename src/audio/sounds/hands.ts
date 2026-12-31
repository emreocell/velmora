/** Elin ve ayağın sesleri: tebeşir, silah, adım, uçuşa geçiş, arayüz çizgileri. */
import type { Synth } from '../synth';
import { crackle, glass, ring, seal, thump, twang, whistle, whoosh, WOOD, type Book, type Sound } from './parts';

const blade = (loud: number, make: Sound['make'], pri = 5): Sound => ({ make, loud, pri, reach: 7, wet: 0.14, bus: 'fx' });
const step = (loud: number, make: Sound['make']): Sound => ({ make, loud, pri: 2, reach: 3.5, wet: 0.1, bus: 'fx' });
const ui = (loud: number, make: Sound['make']): Sound => ({ make, loud, pri: 8, reach: 1, wet: 0, bus: 'ui' });

/** Tebeşirin taşta tutuklu sürtünmesi; `lift` ile çizgi incelir. */
const chalk = (s: Synth, at: number, d: number, g: number, lift = 1.25): void => {
  const f = s.vary(2700, 0.12);
  s.noise({ at, bp: [f, f * lift], q: 2.6, a: 0.012, h: d * 0.55, d: d * 0.4, g, rolls: 46 });
  s.noise({ at, c: 'pink', bp: [900, 1150], q: 1.2, a: 0.01, h: d * 0.5, d: d * 0.4, g: g * 0.55, rolls: 30 });
  s.noise({ at, c: 'dust', hp: 3200, a: 0.01, d, g: g * 0.5, speed: 1.3 });
};
const heelToe = (s: Synth, f: (at: number, g: number) => void): void => { f(0, 1); f(s.vary(0.075, 0.25), 0.55); };
/** Arayüzün ortak dili: kısa kalem çizgisi ve altındaki tek nota. */
const stroke = (s: Synth, d: number, f: number, to: number, g = 0.3): void => {
  chalk(s, 0, d, g, to / f); s.tone({ at: d * 0.6, wave: 'triangle', f: to, lp: 2400, a: 0.006, d: 0.32, g: 0.2 });
};

export const HANDS: Book = {
  seal_chalk: { ...blade(-27, (s) => { let at = 0; for (let i = 0; i < 4; i++) { const d = s.vary(0.19, 0.3); chalk(s, at, d, 0.5, i % 2 ? 0.82 : 1.25); at += d + s.vary(0.05, 0.4); } }, 6), reach: 10 },
  seal_close: { ...blade(-21, (s) => { chalk(s, 0, 0.16, 0.35); seal(s, 0.12, 293.7, 1.3, 0.24); glass(s, 0.14, 1174.7, 1, 0.09); }, 7), reach: 14, wet: 0.35 },

  sword_swing: blade(-24, (s) => { whoosh(s, 0, 520, 2300, 0.2, 0.75, 1.9); s.noise({ at: 0.05, bp: [3800, 5200], q: 5, a: 0.04, d: 0.08, g: 0.16 }); }),
  sword_hit: blade(-19, (s) => { ring(s, 0, s.vary(940, 0.12), 0.45, 0.16); s.noise({ bp: 2600, a: 0.0008, d: 0.035, g: 0.6 }); thump(s, 0, 105, 0.13, 0.65); }, 6),
  sword_block: blade(-19, (s) => { ring(s, 0, 1310, 0.8, 0.24); ring(s, 0.006, 1720, 0.6, 0.14); s.noise({ hp: 2800, a: 0.0008, d: 0.03, g: 0.5 }); }, 6),
  bow_draw: blade(-30, (s) => { s.scatter(9, 0.5, (at, k) => s.modes({ at, f: 330 + 190 * k, r: WOOD, d: 0.035, g: 0.16 + 0.1 * k })); s.noise({ c: 'pink', bp: [500, 1050], q: 3, a: 0.4, d: 0.16, g: 0.24, rolls: 24 }); }),
  bow_loose: blade(-21, (s) => { twang(s, 0, 48, 0.8); whistle(s, 0.015, 1350, 820, 0.28, 0.22); }),
  bow_hit: blade(-20, (s) => { s.modes({ f: 285, r: WOOD, d: 0.1, g: 0.6 }); s.noise({ c: 'pink', bp: 1500, d: 0.03, g: 0.6 }); s.tone({ at: 0.01, wave: 'triangle', f: [128, 108], d: 0.22, g: 0.28, trem: [29, 0.7] }); }, 6),
  staff_shot: blade(-22, (s) => { s.tone({ wave: 'triangle', f: [523, 880, 0.12], a: 0.008, d: 0.24, g: 0.3, vib: [11, 25] }); s.modes({ f: 240, r: WOOD, d: 0.08, g: 0.28 }); s.noise({ bp: [1300, 4200], a: 0.03, d: 0.2, g: 0.2 }); }),
  staff_hit: blade(-20, (s) => { glass(s, 0, 660, 0.35, 0.26); thump(s, 0, 92, 0.18, 0.6); s.noise({ hp: 1900, d: 0.06, g: 0.25 }); }, 6),
  weapon_swap: blade(-27, (s) => { s.noise({ c: 'pink', bp: [900, 2100], a: 0.05, d: 0.09, g: 0.5 }); s.modes({ at: 0.13, f: 420, r: WOOD, d: 0.07, g: 0.35 }); ring(s, 0.135, 1500, 0.22, 0.05); }),

  step_grass: step(-33, (s) => heelToe(s, (at, g) => { s.noise({ at, bp: [2500, 1500], q: 0.8, a: 0.018, d: 0.085, g: 0.42 * g, rolls: 40 }); s.noise({ at, c: 'brown', lp: 210, a: 0.004, d: 0.06, g: 0.6 * g }); })),
  step_stone: step(-31, (s) => heelToe(s, (at, g) => { s.modes({ at, f: s.vary(720, 0.2), r: [1, 1.63, 2.41], d: 0.035, g: 0.3 * g }); s.noise({ at, c: 'pink', bp: 1900, d: 0.03, g: 0.6 * g }); s.noise({ at: at + 0.02, bp: 3300, a: 0.008, d: 0.045, g: 0.13 * g }); })),
  step_wood: step(-30, (s) => heelToe(s, (at, g) => { s.modes({ at, f: s.vary(178, 0.12), r: WOOD, d: 0.12, g: 0.6 * g }); s.noise({ at, c: 'pink', bp: 950, d: 0.03, g: 0.4 * g }); })),
  step_snow: step(-32, (s) => heelToe(s, (at, g) => { s.noise({ at, bp: [1200, 2100], q: 1.6, a: 0.03, d: 0.13, g: 0.65 * g, rolls: 75 }); s.noise({ at, c: 'dust', hp: 1400, a: 0.02, d: 0.13, g: 0.5 * g, speed: 2.4 }); s.noise({ at, c: 'brown', lp: 260, d: 0.07, g: 0.4 * g }); })),
  step_water: step(-30, (s) => { s.noise({ bp: [1300, 620], q: 1, a: 0.008, d: 0.17, g: 0.5 }); s.scatter(5, 0.2, (at) => { const f = s.vary(640, 0.45); s.tone({ at: at + 0.03, f: [f, f * 1.7, 0.05], a: 0.004, d: 0.05, g: 0.2, pan: s.jitter(0.4) }); }); }),
  jump: step(-30, (s) => { whoosh(s, 0, 420, 1150, 0.2, 0.55); s.noise({ c: 'brown', lp: 260, d: 0.07, g: 0.6 }); }),
  land: { ...step(-25, (s) => { thump(s, 0, 74, 0.17, 0.8); s.noise({ at: 0.01, c: 'pink', bp: [1500, 520], a: 0.006, d: 0.16, g: 0.45 }); }), pri: 4 },
  dash: blade(-23, (s) => { s.noise({ c: 'pink', wide: true, bp: [360, 2500, 0.13], q: 1.3, a: 0.07, d: 0.26, g: 0.9 }); s.tone({ f: [220, 90, 0.2], a: 0.03, d: 0.18, g: 0.2 }); }),
  fly_start: blade(-22, (s) => { s.noise({ c: 'pink', wide: true, bp: [220, 1700], q: 1.1, a: 0.32, d: 0.55, g: 0.8 }); seal(s, 0.1, 293.7, 0.9, 0.12); s.modes({ f: 240, r: WOOD, d: 0.08, g: 0.2 }); }),
  fly_stop: blade(-25, (s) => { s.noise({ c: 'pink', wide: true, bp: [1100, 240], a: 0.08, d: 0.5, g: 0.8 }); s.tone({ at: 0.03, wave: 'triangle', f: [440, 293.7, 0.25], lp: 1500, a: 0.05, d: 0.4, g: 0.11 }); }),
  player_hurt: blade(-20, (s) => { thump(s, 0, 80, 0.22, 0.9); s.noise({ c: 'pink', bp: [1400, 380], d: 0.13, g: 0.7 }); s.tone({ at: 0.02, wave: 'triangle', f: [311, 233, 0.3], lp: 1100, a: 0.01, d: 0.4, g: 0.16 }); }, 8),
  heal: blade(-24, (s) => { [440, 554.4, 659.3, 880].forEach((f, i) => s.tone({ at: i * 0.09, f, a: 0.05, d: 0.85, g: 0.17, vib: [5, 8] })); s.noise({ wide: true, hp: 5000, a: 0.3, d: 0.5, g: 0.05 }); }, 7),
  mana_empty: ui(-28, (s) => { s.noise({ c: 'pink', bp: [700, 260], a: 0.02, d: 0.2, g: 0.45 }); s.modes({ at: 0.03, f: 165, r: WOOD, d: 0.12, g: 0.35 }); }),

  ui_move: ui(-35, (s) => chalk(s, 0, 0.055, 0.45)),
  ui_select: ui(-29, (s) => stroke(s, 0.1, 440, 587.3)),
  ui_back: ui(-31, (s) => stroke(s, 0.1, 587.3, 440)),
  ui_open: ui(-28, (s) => { stroke(s, 0.22, 392, 587.3); s.noise({ at: 0.02, c: 'pink', bp: [500, 1500], q: 0.7, a: 0.08, d: 0.2, g: 0.3 }); }),
  ui_close: ui(-30, (s) => { stroke(s, 0.16, 587.3, 392); s.noise({ at: 0.02, c: 'pink', bp: [1500, 420], q: 0.7, a: 0.03, d: 0.18, g: 0.3 }); }),
  ui_quest: ui(-25, (s) => { chalk(s, 0, 0.3, 0.25); [57, 64, 69].forEach((m, i) => s.string(m, { at: 0.2 + i * 0.13, d: 1.5, g: 0.45, lp: 3000, pan: (i - 1) * 0.35 })); }),
  ui_done: ui(-23, (s) => { [57, 62, 64, 69, 74].forEach((m, i) => s.string(m, { at: i * 0.1, d: 1.9, g: 0.42, lp: 3400, pan: (i - 2) * 0.22 })); seal(s, 0.42, 293.7, 1.5, 0.13); }),
  ui_collect: ui(-26, (s) => { s.string(74, { d: 0.7, g: 0.4 }); s.string(81, { at: 0.07, d: 0.9, g: 0.4 }); s.noise({ hp: 4500, a: 0.02, d: 0.16, g: 0.07 }); }),
  /** Haber: başka sekmeden de çağırır. */ ui_call: ui(-21, (s) => { [69, 76].forEach((m, i) => s.string(m, { at: i * 0.16, d: 1.1, g: 0.5, lp: 4200, pan: (i - 0.5) * 0.3 })); s.modes({ f: 880, r: WOOD, d: 0.05, g: 0.16 }); }),
  /** Biri yazdı: kısık tık. */ ui_say: ui(-30, (s) => { s.modes({ f: 760, r: WOOD, d: 0.05, g: 0.4 }); s.modes({ at: 0.075, f: 1010, r: WOOD, d: 0.05, g: 0.3 }); }),
  ui_photo: ui(-27, (s) => { s.modes({ f: 900, r: WOOD, d: 0.03, g: 0.4 }); s.modes({ at: 0.07, f: 620, r: WOOD, d: 0.045, g: 0.4 }); chalk(s, 0.1, 0.12, 0.2); }),
  ice_step_crack: blade(-23, (s) => crackle(s, 0, 7, 0.35, 760, 0.35)),
};
