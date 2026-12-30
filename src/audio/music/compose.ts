/** Saf besteci: aynı tohum aynı bölümü verir. Ses çalmaz, yalnız nota yazar. */
import type { RegionId, Rng } from '../../contracts';
import { pick } from '../random';
import { COMPLETION, MOTIF, PALETTES, toMidi, type Instrument, type Palette, type Step } from './theme';

export type Mood = 'calm' | 'flight' | 'combat' | 'guardian' | 'finale';
export interface Note { t: number; d: number; midi: number; v: number; inst: Instrument; pan: number }
export interface Section { notes: Note[]; length: number; rest: number }

const BAR = 4;
const PHRASE = 8;
const HUMAN = 0.012;
const TEMPO: Record<Mood, number> = { calm: 1, flight: 1.16, combat: 1.42, guardian: 1.3, finale: 1 };
const PAD_LOW = 55;

const shift = (line: readonly Step[], k: number): Step[] => line.map(([d, b]) => [d + k, b]);
const invert = (line: readonly Step[], axis: number): Step[] => line.map(([d, b]) => [2 * axis - d, b]);
const stretch = (line: readonly Step[], k: number): Step[] => line.map(([d, b]) => [d, b * k]);
/** İlk dört nota ve uzayan son ses: yarım kalan bir cümle. */
const fragment = (line: readonly Step[]): Step[] => [...line.slice(0, 3), [line[3]![0], 4]];

class Score {
  readonly notes: Note[] = [];
  readonly beat: number;
  constructor(readonly p: Palette, readonly rng: Rng, tempo: number) { this.beat = 60 / (p.bpm * tempo); }

  put(inst: Instrument, at: number, beats: number, midi: number, v: number, pan = 0): void {
    const t = Math.max(0, at * this.beat + this.rng.range(-HUMAN, HUMAN));
    this.notes.push({ t, d: beats * this.beat, midi, v: v * this.rng.range(0.88, 1.06), inst, pan });
  }
  line(inst: Instrument, at: number, steps: readonly Step[], octave: number, v: number, pan = 0): void {
    let b = at; steps.forEach(([deg, beats], i) => { this.put(inst, b, beats * 0.96, toMidi(this.p, deg, octave), v * (i === 2 ? 1.12 : 1), pan); b += beats; });
  }
  /** Akoru dar bir bölgede tutar, sesler az yol alır. */
  pad(at: number, beats: number, chord: number, v: number): void {
    [0, 2, 4].forEach((k, i) => { let m = toMidi(this.p, chord + k); while (m < PAD_LOW) m += 12; while (m >= PAD_LOW + 12) m -= 12; this.put('strings', at, beats, m, v, (i - 1) * 0.5); });
  }
  bass(at: number, beats: number, chord: number, v: number): void { let m = toMidi(this.p, chord); while (m > 47) m -= 12; this.put('bass', at, beats, m, v); }
  figure(at: number, chord: number, v: number, octave: number, inst: Instrument = 'pluck'): void {
    for (const [b, k] of this.p.figure) if (this.rng.next() > 0.1) this.put(inst, at + b, 2, toMidi(this.p, chord + [0, 2, 4, 7, 9][k]!, octave), v * (b === 0 ? 1.1 : 0.85), 0.3 - 0.15 * k);
  }
  drums(at: number, pattern: string, v: number): void {
    const step = BAR / pattern.length;
    [...pattern].forEach((c, i) => { if (c !== '.') this.put('drum', at + i * step, 1, c === 'O' ? 34 : c === 'o' ? 41 : 48, v * (c === 'O' ? 1 : c === 'o' ? 0.7 : 0.45), c === 'x' ? 0.3 : 0); });
  }
}

/** Ezginin altına yakışan iki akor; değişken cümle kayınca akor da kayar. */
const under = (rng: Rng, k = 0): number[] => [k, k + (rng.next() < 0.6 ? 1 : 6)];
const variation = (rng: Rng): { line: Step[]; chords: number[] } => {
  const roll = rng.next();
  if (roll < 0.35) return { line: shift(MOTIF, -1), chords: under(rng, 6) };
  if (roll < 0.6) return { line: shift(MOTIF, 2), chords: under(rng, 2) };
  if (roll < 0.8) return { line: invert(MOTIF, 5), chords: [3, 1] };
  return { line: fragment(MOTIF), chords: under(rng) };
};
const PATTERNS = { combat: ['O..o..o.O.x.o.xx', 'O..o..O...o.o.x.'], guardian: ['O.....o.O..oo...', 'O..O..o.O.x.ooo.'], finale: ['O.......o.......', 'O.....o.O...o...'] } as const;

const calm = (s: Score, complete: boolean): number => {
  const { p, rng } = s; const lead = p.lead; let at = 0;
  const intro = pick(rng, p.chords); for (let i = 0; i < 2; i++) s.figure(at + i * BAR, intro[i]!, 0.42, 1, p.second === 'strings' ? 'pluck' : p.second);
  at += PHRASE;
  const chords = under(rng); s.line(lead, at, MOTIF, p.octave, 0.72, -0.12);
  chords.forEach((c, i) => { s.figure(at + i * BAR, c, 0.34, 0); if (rng.next() < 0.7) s.pad(at + i * BAR, BAR, c, 0.3); });
  at += PHRASE + (rng.next() < 0.5 ? BAR : 0);
  if (complete) { s.line(lead, at, COMPLETION, p.octave, 0.7, -0.12); [6, 0].forEach((c, i) => { s.pad(at + i * BAR, BAR * (1 + i), c, 0.32); s.figure(at + i * BAR, c, 0.34, 0); }); return at + PHRASE + BAR; }
  if (rng.next() < 0.75) {
    const v = variation(rng); s.line(rng.next() < 0.5 ? lead : p.second, at, v.line, p.octave, 0.58, 0.15);
    v.chords.forEach((c, i) => { s.figure(at + i * BAR, c, 0.3, 0); if (rng.next() < 0.5) s.pad(at + i * BAR, BAR, c, 0.26); }); at += PHRASE;
  }
  s.figure(at, 0, 0.26, 1); return at + BAR;
};

const flight = (s: Score): number => {
  const { p, rng } = s; let at = 0;
  for (let i = 0; i < 4; i++) {
    const v = i % 2 === 0 ? { line: [...MOTIF], chords: under(rng) } : variation(rng);
    if (i < 3) s.line(i === 2 ? 'strings' : p.lead === 'strings' ? 'flute' : p.lead, at, v.line, p.octave + (i === 2 ? 0 : p.octave > 1 ? 0 : 1), 0.7, -0.1); else s.line(p.second, at, fragment(MOTIF), p.octave, 0.55, 0.2);
    v.chords.forEach((c, k) => { s.pad(at + k * BAR, BAR * 1.05, c, 0.42); s.bass(at + k * BAR, BAR * 0.9, c, 0.42); s.figure(at + k * BAR, c, 0.4, 1); s.figure(at + k * BAR + 0.5, c, 0.22, 0); });
    at += PHRASE;
  }
  return at;
};

const battle = (s: Score, mood: 'combat' | 'guardian'): number => {
  const { p, rng } = s; const great = mood === 'guardian'; const rounds = great ? 5 : 4; let at = 0;
  for (let i = 0; i < rounds; i++) {
    const chords = i % 2 ? pick(rng, p.chords) : under(rng);
    for (let k = 0; k < 2; k++) {
      const c = chords[k]!, bar = at + k * BAR;
      s.drums(bar, PATTERNS[mood][(i + k) % 2]!, great ? 0.95 : 0.75); s.bass(bar, 1.4, c, 0.6); s.bass(bar + 1.5, 1.2, c, 0.45); s.bass(bar + 3, 0.9, c + 4, 0.45);
      for (let b = 0; b < 8; b++) if (b % 4 !== 3 || rng.next() < 0.6) s.put('pluck', bar + b / 2, 0.9, toMidi(p, c + [0, 4, 2, 4][b % 4]!, 1), b % 4 ? 0.26 : 0.42, b % 2 ? 0.35 : -0.35);
      if (great || i > 1) s.pad(bar, BAR, c, great ? 0.46 : 0.34);
    }
    if (great && i % 2 === 0) s.line('strings', at, i === 4 ? stretch(MOTIF, 1) : MOTIF, -1 + p.octave, 0.72);
    if (i % 2 === 0) s.line(p.lead === 'bell' ? 'flute' : p.lead, at, i === 2 && !great ? fragment(MOTIF) : MOTIF, Math.max(1, p.octave), 0.6, 0.12);
    else if (great) s.line('bell', at, fragment(MOTIF), 1, 0.34, 0.3);
    at += PHRASE;
  }
  return at;
};

/** Yarım ezgi üç ayrı sesle sorulur, sonunda herkes birlikte cevabı bulur. */
const finale = (s: Score): number => {
  let at = 0; const ask = (inst: Instrument, octave: number, v: number, full: boolean): void => {
    s.line(inst, at, MOTIF, octave, v); [0, 1].forEach((c, i) => { s.pad(at + i * BAR, BAR, c, full ? 0.42 : 0.28); s.figure(at + i * BAR, c, 0.32, 1); if (full) s.bass(at + i * BAR, BAR * 0.9, c, 0.45); }); at += PHRASE;
  };
  ask('pluck', 1, 0.6, false); ask('flute', 1, 0.66, false); ask('strings', 1, 0.66, true);
  for (let i = 0; i < 2; i++) s.drums(at + i * BAR, PATTERNS.finale[1], 0.8);
  s.line('bell', at, MOTIF, 1, 0.3); ask('flute', 2, 0.6, true);
  const close = (inst: Instrument, octave: number, v: number): void => s.line(inst, at, COMPLETION, octave, v);
  close('strings', 1, 0.7); close('flute', 1, 0.6); close('bell', 1, 0.28);
  [6, 0].forEach((c, i) => { s.pad(at + i * BAR, BAR * (1 + i), c, 0.46); s.bass(at + i * BAR, BAR * (1 + i), c, 0.5); s.figure(at + i * BAR, c, 0.38, 1); s.drums(at + i * BAR, PATTERNS.finale[0], 0.85); });
  return at + PHRASE + BAR;
};

export const compose = (region: RegionId, mood: Mood, rng: Rng, complete = false): Section => {
  const p = mood === 'finale' ? { ...PALETTES.observatory, figure: PALETTES.goldenfield.figure } : PALETTES[region]; const s = new Score(p, rng, TEMPO[mood] * rng.range(0.98, 1.02));
  const beats = mood === 'calm' ? calm(s, complete) : mood === 'flight' ? flight(s) : mood === 'finale' ? finale(s) : battle(s, mood);
  s.notes.sort((a, b) => a.t - b.t);
  const rest = mood === 'calm' ? rng.range(...p.rest) : mood === 'flight' ? rng.range(3, 8) : mood === 'finale' ? 20 : 0;
  return { notes: s.notes, length: beats * s.beat, rest };
};
