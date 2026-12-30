/** Ana ezgi ve bölgelerin onu nasıl söylediği. Ezgi ikinci derecede asılı kalır: gökteki mühür gibi yarımdır. */
import type { RegionId } from '../../contracts';

/** [makam derecesi (0 = karar), vuruş]. Dörtlü sıçrar, bir adım çıkar, altılı düşer. */
export type Step = readonly [degree: number, beats: number];
export const MOTIF: readonly Step[] = [[4, 1.5], [7, 0.5], [8, 2], [3, 1], [5, 0.5], [4, 0.5], [1, 2]];
/** Yalnız finalde duyulur; ezgiyi karara indirir. */
export const COMPLETION: readonly Step[] = [[2, 1], [6, 0.5], [5, 0.5], [8, 1.5], [9, 0.5], [7, 4]];

export type Mode = readonly [number, number, number, number, number, number, number];
export const MODES = {
  ionian: [0, 2, 4, 5, 7, 9, 11], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10], aeolian: [0, 2, 3, 5, 7, 8, 10],
} as const satisfies Record<string, Mode>;

export type Instrument = 'pluck' | 'flute' | 'strings' | 'bell' | 'drum' | 'bass';
export interface Palette {
  root: number; mode: Mode; bpm: number; lead: Instrument; second: Instrument;
  /** Ezginin karar sesine göre oktavı. */ octave: number;
  /** Kökleri derece olarak, ölçü başına bir akor. */ chords: readonly (readonly number[])[];
  /** Bir ölçüdeki kırık akor deseni: [vuruş, akor sesi]. */ figure: readonly (readonly [number, number])[];
  /** Sakinken iki bölüm arası sessizlik, saniye. */ rest: readonly [number, number];
}

export const PALETTES: Record<RegionId, Palette> = {
  goldenfield: { root: 50, mode: MODES.mixolydian, bpm: 88, lead: 'flute', second: 'pluck', octave: 1, chords: [[0, 6, 3, 0], [0, 4, 6, 3], [3, 0, 1, 4]], figure: [[0, 0], [1, 2], [1.5, 1], [2.5, 3], [3, 2]], rest: [16, 34] },
  mirrorcove: { root: 55, mode: MODES.lydian, bpm: 104, lead: 'pluck', second: 'flute', octave: 1, chords: [[0, 1, 0, 4], [5, 1, 4, 0], [0, 2, 1, 1]], figure: [[0, 0], [0.75, 2], [1.5, 3], [2, 1], [2.75, 2], [3.5, 4]], rest: [14, 30] },
  windteeth: { root: 45, mode: MODES.dorian, bpm: 72, lead: 'flute', second: 'bell', octave: 2, chords: [[0, 3, 0, 6], [0, 2, 3, 0]], figure: [[0, 0], [1.5, 2], [3, 3]], rest: [22, 44] },
  rootlibrary: { root: 52, mode: MODES.dorian, bpm: 60, lead: 'pluck', second: 'strings', octave: 0, chords: [[0, 5, 3, 4], [0, 6, 5, 3]], figure: [[0, 0], [2, 3], [3, 2]], rest: [26, 50] },
  froststrait: { root: 47, mode: MODES.aeolian, bpm: 54, lead: 'bell', second: 'strings', octave: 1, chords: [[0, 5, 2, 6], [0, 3, 5, 4]], figure: [[0, 0], [2.5, 4]], rest: [28, 54] },
  ashcrown: { root: 48, mode: MODES.phrygian, bpm: 76, lead: 'strings', second: 'flute', octave: 0, chords: [[0, 1, 0, 6], [0, 5, 1, 0]], figure: [[0, 0], [0.75, 0], [2, 2], [3, 1]], rest: [18, 36] },
  observatory: { root: 50, mode: MODES.ionian, bpm: 66, lead: 'strings', second: 'pluck', octave: 1, chords: [[0, 4, 5, 3], [3, 0, 1, 4]], figure: [[0, 0], [1, 1], [2, 2], [3, 3]], rest: [22, 42] },
};

export const toMidi = (p: Palette, degree: number, octave = 0): number => p.root + 12 * (Math.floor(degree / 7) + octave) + p.mode[((degree % 7) + 7) % 7]!;
