/** Yüklü saldırı, dalış, uçuş ve savaş anları. Asıl sesleri kayıttır; tarifler kayıt okunamazsa çalar, `made` olanlar hep. */
import { type Book, glass, METAL, ring, rubble, seal, type Sound, thump, whoosh, WOOD } from './parts';
import type { Synth } from '../synth';

const hero = (loud: number, make: (s: Synth) => void, pri = 7): Sound => ({ make, loud, pri, reach: 26, wet: 0.35, bus: 'hero' });
/** Kaydı tiz ya da gürültülü kalanlar: tarifleri çalar. */
const made = (loud: number, make: (s: Synth) => void, pri = 7): Sound => ({ ...hero(loud, make, pri), own: true });
const beast = (loud: number, make: (s: Synth) => void): Sound => ({ make, loud, pri: 9, reach: 90, wet: 0.7, bus: 'fx' });
const rise = (s: Synth): void => { whoosh(s, 0, 180, 1500, 1.2, 0.5); glass(s, 0.9, 880, 0.6, 0.16); };
const slam = (s: Synth): void => { thump(s, 0, 42, 0.9, 1); rubble(s, 0.03, 14, 0.9, 0.4); };
/** Kumaş: kısa, kesik kesik hava. */
const cloth = (s: Synth, at: number, d: number, g: number): void => s.noise({ at, c: 'pink', bp: [900, 320], q: 0.6, a: 0.02, d, g, rolls: 24 });
/** Süzgeci açılan ya da kapanan yumuşak hava. */
const air = (s: Synth, at: number, from: number, to: number, a: number, d: number, g: number): void => s.noise({ at, c: 'brown', wide: true, lp: [from, to], a, d, g });
const strike = (s: Synth): void => {
  thump(s, 0, 52, 0.4, 0.5); s.tone({ f: [230, 116, 0.09], a: 0.003, d: 0.2, g: 0.5 });
  s.noise({ c: 'pink', wide: true, lp: [2000, 280], a: 0.005, d: 0.36, g: 1.3 }); s.noise({ at: 0.06, c: 'pink', bp: [680, 320], q: 0.6, a: 0.03, d: 0.5, g: 0.6, rolls: 13 });
};
const rage = (s: Synth): void => { whoosh(s, 0, 90, 700, 1.4, 0.8); thump(s, 1.1, 36, 1.4, 1); rubble(s, 1.1, 20, 1.4, 0.4); };

export const MOVES: Book = {
  sword_charge: hero(-21, rise), staff_charge: hero(-21, rise), bow_charge: hero(-22, rise),
  charge_ready: hero(-19, (s) => ring(s, 0, 1320, 0.5, 0.3)), charge_full: hero(-17, (s) => { ring(s, 0, 1320, 0.6, 0.3); ring(s, 0.09, 1760, 0.8, 0.3); }),
  sword_release: hero(-14, (s) => { whoosh(s, 0, 160, 1900, 0.5, 1); slam(s); }, 8),
  staff_release: hero(-14, (s) => { glass(s, 0, 520, 1.4, 0.3); slam(s); }, 8),
  bow_release: hero(-15, (s) => { whoosh(s, 0, 2200, 200, 0.9, 1); thump(s, 0, 70, 0.3, 0.8); }, 8),
  plunge_start: made(-25, (s) => { cloth(s, 0, 0.2, 0.55); air(s, 0.04, 520, 190, 0.07, 0.3, 0.9); }),
  plunge_fall: made(-22, (s) => { s.noise({ c: 'pink', wide: true, lp: [1500, 240], a: 0.5, d: 0.35, g: 0.9 }); s.tone({ f: [96, 52], a: 0.5, d: 0.3, g: 0.1 }); cloth(s, 0.1, 0.5, 0.2); }),
  plunge_land: made(-14.5, strike, 9),
  plunge_tail_sword: made(-24, (s) => { s.modes({ at: 0.02, f: 174.6, r: METAL, damp: 1.3, a: 0.004, d: 0.8, g: 0.3 }); s.noise({ c: 'pink', bp: [1100, 380], a: 0.004, d: 0.14, g: 0.3 }); }),
  plunge_tail_staff: made(-24, (s) => { seal(s, 0.03, 146.8, 0.9, 0.3); air(s, 0, 600, 200, 0.05, 0.4, 0.4); }),
  plunge_tail_bow: made(-24, (s) => { s.string(38, { d: 0.6, g: 0.5, lp: 1300 }); s.modes({ f: 128, r: WOOD, damp: 1.1, d: 0.2, g: 0.4 }); }),
  poise_break: hero(-13, (s) => { ring(s, 0, 220, 1.6, 0.5); slam(s); }, 9), perfect_dodge: hero(-18, (s) => whoosh(s, 0, 1600, 300, 0.6, 0.8), 8),
  fly_boost: made(-22, (s) => { s.noise({ c: 'pink', wide: true, lp: [260, 1100], a: 0.22, d: 0.9, g: 0.9 }); s.tone({ f: [84, 52, 0.3], a: 0.06, d: 0.3, g: 0.12 }); cloth(s, 0.03, 0.22, 0.3); }),
  fly_flap: made(-28, (s) => { s.noise({ c: 'pink', wide: true, lp: [760, 200], a: 0.08, d: 0.24, g: 0.9 }); cloth(s, 0.03, 0.16, 0.3); }, 4),
  stone_sentinel_phase: beast(-13, rage), cliff_crane_phase: beast(-13, rage), root_mother_phase: beast(-13, rage),
  frost_stag_phase: beast(-13, rage), last_guardian_phase: beast(-12, rage),
};
