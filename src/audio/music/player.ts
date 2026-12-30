/** Besteciden gelen bölümleri sıraya koyar; ruh hâli değişince eskisini söndürüp yenisini başlatır. */
import type { RegionId, Rng } from '../../contracts';
import type { Bank } from '../bank';
import { midiToHz } from '../random';
import { Synth } from '../synth';
import { compose, type Mood, type Note, type Section } from './compose';

const FLUTE = [1, 0.34, 0.16, 0.05, 0.03] as const;
const BOW = [1, 0.62, 0.42, 0.3, 0.21, 0.15, 0.1, 0.07, 0.04] as const;
const BELL_RATIOS = [1, 2.004, 3.01, 5.42] as const;
const DETUNE = 1.0035;

export const playNote = (s: Synth, n: Note): void => {
  const f = midiToHz(n.midi), { d, v, pan } = n;
  switch (n.inst) {
    case 'pluck': s.string(n.midi, { d: Math.max(1.3, d * 1.6), g: v * 0.72, lp: 1500 + 3600 * v, pan }); break;
    case 'flute':
      s.tone({ wave: s.bank.wave('flute', FLUTE), f, a: 0.07, h: d * 0.62, d: d * 0.36 + 0.16, g: v * 0.24, vib: [4.9, 13], pan });
      s.noise({ c: 'pink', bp: f * 2, q: 2.2, a: 0.035, h: d * 0.5, d: d * 0.4 + 0.1, g: v * 0.085, pan }); break;
    case 'strings':
      for (const k of [1, DETUNE]) s.tone({ wave: s.bank.wave('bow', BOW), f: k === 1 ? f : f * k, lp: 700 + 1500 * v, a: Math.min(0.42, d * 0.32), h: d * 0.45, d: d * 0.4 + 0.5, g: v * 0.12, vib: [4.3 * k, 6], pan: pan + (k - 1) * 90 - 0.15 }); break;
    case 'bass': s.tone({ wave: s.bank.wave('bow', BOW), f, lp: 340, a: 0.05, h: d * 0.4, d: d * 0.5 + 0.2, g: v * 0.42 }); break;
    case 'bell': BELL_RATIOS.forEach((r, i) => s.tone({ f: f * r, a: 0.004, d: (d + 1.6) / r ** 0.55, g: v * 0.17 / (1 + i * 1.5), pan })); break;
    case 'drum': {
      const hz = midiToHz(n.midi); s.tone({ f: [hz * 1.9, hz, 0.06], a: 0.003, d: 0.42, g: v * 0.75 }); s.noise({ c: 'brown', lp: hz * 9, a: 0.002, d: 0.1, g: v * 0.5, pan }); s.noise({ c: 'pink', bp: 1500, a: 0.001, d: 0.025, g: v * 0.13, pan });
    }
  }
};

const RANK: Record<Mood, number> = { calm: 0, flight: 1, combat: 2, guardian: 3, finale: 4 };
/** Yeni ruh hâlinin ne kadar sonra gireceği ve eskisinin sönüşü, saniye. */
const ENTRY: Record<Mood, readonly [wait: number, fade: number]> = { calm: [9, 3.5], flight: [0.9, 1.4], combat: [0.35, 0.6], guardian: [0.5, 0.7], finale: [2.2, 1.6] };
/** Savaşta müzik efektlerin altında kalır. */
const LEVEL: Record<Mood, number> = { calm: 1, flight: 0.9, combat: 0.62, guardian: 0.72, finale: 1.05 };
const FIRST_REST = 5;

export class Musician {
  private section: Section | null = null;
  private startAt = 0; private index = 0; private count = 0;
  private bus: GainNode | null = null;
  mood: Mood = 'calm'; private region: RegionId = 'goldenfield';
  /** Gök tamamlandı: ezgi artık karara iner. */ complete = false;
  constructor(private readonly ctx: BaseAudioContext, private readonly bank: Bank, private readonly out: AudioNode, private readonly rng: Rng, now: number) { this.startAt = now + FIRST_REST; }

  set(region: RegionId, mood: Mood, now: number): void {
    if (region === this.region && mood === this.mood) return;
    const up = RANK[mood] > RANK[this.mood], sameMood = mood === this.mood; const fighting = RANK[mood] >= RANK.combat;
    this.region = region; this.mood = mood;
    if (sameMood && fighting) return;
    const [wait, fade] = ENTRY[mood];
    this.cut(now, up || sameMood ? fade : ENTRY.calm[1]); this.startAt = now + (sameMood ? ENTRY.calm[0] / 2 : wait);
  }
  /** Kayıt çalarken besteci susar. */
  hush(now: number): void { this.cut(now, 0.6); this.startAt = now + FIRST_REST; }
  /** Hemen yeni bölüme geçer (lab ve ölçüm). */
  begin(at: number): void { this.cut(at, 0.05); this.startAt = at; }

  pump(until: number): void {
    for (;;) {
      if (!this.section) {
        if (this.startAt > until) return;
        this.section = compose(this.region, this.mood, this.rng.fork(`${this.region}${this.mood}${this.count++}`), this.complete); this.index = 0;
        this.bus = this.ctx.createGain(); this.bus.gain.value = LEVEL[this.mood]; this.bus.connect(this.out);
      }
      const { notes, length, rest } = this.section;
      while (this.index < notes.length && this.startAt + notes[this.index]!.t < until) this.play(notes[this.index++]!);
      if (this.startAt + length > until) return;
      this.startAt += length + rest; this.section = null;
      if (this.mood === 'finale') { this.complete = true; this.mood = 'calm'; }
    }
  }
  private play(n: Note): void {
    const s = new Synth(this.ctx, this.bank, Math.max(this.ctx.currentTime, this.startAt + n.t), this.bus!, this.rng, 1, 0); playNote(s, n);
  }
  private cut(now: number, fade: number): void {
    if (this.bus) { this.bus.gain.setTargetAtTime(0, now, fade / 3); this.bus = null; }
    this.section = null;
  }
}
