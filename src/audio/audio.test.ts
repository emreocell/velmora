import { describe, expect, it } from 'vitest';
import { renderString } from './bank';
import { momentary, truePeak } from './measure';
import { compose, type Mood } from './music/compose';
import { COMPLETION, MOTIF, PALETTES, toMidi } from './music/theme';
import { seeded } from './random';
import { lookup, SOUNDS } from './sounds';
import { daylight, PLACES } from './sounds/places';
import { TRIMS } from './sounds/trims';
import { place, victim, type Ear, type Placed } from './voices';

const WEAPONS = ['sword', 'staff', 'bow'], ELEMENTS = ['fire', 'frost', 'wind', 'storm'];
const REGIONS = Object.keys(PALETTES) as (keyof typeof PALETTES)[];
const RATE = 48000;
const sine = (hz: number, gain: number, seconds = 1): Float32Array => Float32Array.from({ length: RATE * seconds }, (_, i) => gain * Math.sin((2 * Math.PI * hz * i) / RATE));

describe('ses adları', () => {
  it('istenen her ad bir tarife çıkar', () => {
    const ids = ['storm_gather', 'storm_hush', 'bolt_strike', 'thunder_far', 'rain_start', ...['grass', 'stone', 'wood', 'snow', 'water'].map((s) => `step_${s}`)];
    for (const w of WEAPONS) { ids.push(`grand_${w}`); for (const e of ELEMENTS) ids.push(`${w}_${e}_cast`, `${w}_${e}_hit`); }
    for (const a of ELEMENTS) for (const b of ELEMENTS) if (a !== b) ids.push(`react_${a}_${b}`);
    expect(ids.filter((id) => !lookup(id))).toEqual([]);
    expect(lookup('yok_boyle_ses')).toBeNull();
  });
  it('tepkimede sıra önemsizdir', () => { expect(lookup('react_storm_fire')?.key).toBe(lookup('react_fire_storm')?.key); });
  it('her tarif ölçülmüştür', () => { expect(Object.keys(TRIMS).sort()).toEqual(Object.keys(SOUNDS).sort()); });
});

describe('besteci', () => {
  const write = (region: (typeof REGIONS)[number], mood: Mood, seed: number, complete = false) => compose(region, mood, seeded(seed), complete);
  it('aynı tohum aynı bölümü, başka tohum başka bölümü yazar', () => {
    expect(write('mirrorcove', 'calm', 7)).toEqual(write('mirrorcove', 'calm', 7));
    expect(write('mirrorcove', 'calm', 7)).not.toEqual(write('mirrorcove', 'calm', 8));
  });
  it('ezgi yedi notadır ve her bölgede duyulur', () => {
    expect(MOTIF).toHaveLength(7);
    for (const r of REGIONS) {
      const p = PALETTES[r], line = write(r, 'calm', 3).notes.filter((n) => n.inst === p.lead).map((n) => n.midi);
      for (const [d] of MOTIF) expect(line, r).toContain(toMidi(p, d, p.octave));
    }
  });
  it('yalnız final karar sesine iner', () => {
    expect(MOTIF.at(-1)![0] % 7).not.toBe(0); expect(COMPLETION.at(-1)![0] % 7).toBe(0);
  });
  it('sakinken uzun susar, savaşta susmaz', () => {
    for (const r of REGIONS) for (let seed = 1; seed < 20; seed++) { expect(write(r, 'calm', seed).rest).toBeGreaterThanOrEqual(14); expect(write(r, 'combat', seed).rest).toBe(0); }
  });
  it('davul yalnız savaşta, koruyucuda ve finalde çalar', () => {
    const drums = (m: Mood): boolean => write('windteeth', m, 2).notes.some((n) => n.inst === 'drum');
    expect((['calm', 'flight', 'combat', 'guardian', 'finale'] as const).map(drums)).toEqual([false, false, true, true, true]);
  });
});

describe('konum ve havuz', () => {
  const ear: Ear = { x: 0, y: 0, z: 0, rx: 1, rz: 0, fx: 0, fz: -1 };
  const at = (x: number, z: number): Placed => place(ear, { x, y: 0, z }, 10, { gain: 0, pan: 0, cutoff: 0, distance: 0 });
  it('sağdaki sağdan, uzaktaki kısık ve boğuk duyulur', () => {
    expect(at(10, 0).pan).toBeGreaterThan(0.5); expect(at(-10, 0).pan).toBeLessThan(-0.5);
    expect(at(0, -200).gain).toBeLessThan(at(0, -20).gain / 4); expect(at(0, -200).cutoff).toBeLessThan(at(0, -20).cutoff);
  });
  it('dolu havuzda önce önemsiz, sonra en eski susar', () => {
    const slots = [{ pri: 5, start: 1, end: 9 }, { pri: 2, start: 3, end: 9 }, { pri: 2, start: 2, end: 9 }];
    expect(victim(slots, 4)).toBe(2); expect(victim(slots, 1)).toBe(-1);
  });
});

describe('ortam', () => {
  it('gündüz ile gece ayrıdır', () => { expect(daylight(12)).toBe(1); expect(daylight(0)).toBe(0); expect(daylight(6)).toBeGreaterThan(0); });
  it('her bölgenin sesi saatle değişir', () => {
    for (const [name, p] of Object.entries(PLACES)) {
      const mix = (h: number): number[] => [...p.bed.map((l) => l.when?.(h) ?? 1), ...p.events.map((e) => e.when(h))];
      expect(mix(13), name).not.toEqual(mix(23));
    }
  });
});

describe('ölçü ve tel', () => {
  it('1 kHz -20 dBFS sinüs tek kanalda yaklaşık -23 LUFS ölçülür', () => { expect(momentary([sine(997, 0.1)], RATE)).toBeCloseTo(-23, 0); });
  it('örnekler arasında kalan tepeyi bulur', () => {
    const x = Float32Array.from({ length: 512 }, (_, i) => Math.sin((Math.PI / 2) * i + Math.PI / 4));
    expect(truePeak(x)).toBeGreaterThan(0.97);
  });
  it('tel akortludur', () => {
    const hz = 220, x = renderString(hz, RATE, 1, 5).subarray(9600, 24000); let best = 0, lag = 0;
    for (let k = 180; k < 260; k++) { let s = 0; for (let i = 0; i < 9600; i++) s += x[i]! * x[i + k]!; if (s > best) { best = s; lag = k; } }
    expect(Math.abs(lag - RATE / hz)).toBeLessThan(1.1);
  });
});
