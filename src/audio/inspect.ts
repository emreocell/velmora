/** Lab için çevrimdışı çizim: oyundaki aynı yol, gerçek zamandan hızlı. */
import type { RegionId } from '../contracts';
import { Ambience, Weather } from './ambience';
import { Bank } from './bank';
import { Engine, type Scene } from './engine';
import { momentary, truePeak } from './measure';
import { Mixer } from './mixer';
import { compose, type Mood } from './music/compose';
import { Musician } from './music/player';
import { gainToDb, seeded } from './random';
import { SOUNDS } from './sounds';
import { PLACES } from './sounds/places';
import { Synth } from './synth';
import { Voices } from './voices';

export const RATE = 48000;
const TAIL_ROOM = 0.9;
const STEP = 0.04;
const PROBE_LEVEL = 0.03;
const shared = new Bank(new OfflineAudioContext(1, 1, RATE));
const offline = (seconds: number): OfflineAudioContext => new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE);

/** Tarifin yalnız kendisi: karışım, düzeltme ve yankı yok. */
export const renderDry = async (id: string, seed = 1): Promise<AudioBuffer> => {
  const sound = SOUNDS[id]!; const probe = offline(0.01); const s = new Synth(probe, new Bank(probe, shared), 0, probe.destination, seeded(seed)); sound.make(s);
  const ctx = offline(s.end); sound.make(new Synth(ctx, new Bank(ctx, shared), 0, ctx.destination, seeded(seed))); return ctx.startRendering();
};
/** Oyuncunun duyacağı hâli. */
export const renderSound = async (id: string, seconds: number, seed = 1): Promise<AudioBuffer> => {
  const ctx = offline(seconds + TAIL_ROOM); const bank = new Bank(ctx, shared); const mixer = new Mixer(ctx, bank); mixer.enter('open', 0.2, 0.01);
  new Voices(ctx, bank, mixer, seeded(seed)).play(id); return ctx.startRendering();
};
export const renderPlace = async (region: RegionId, hour: number, seconds: number): Promise<AudioBuffer> => {
  const ctx = offline(seconds); const bank = new Bank(ctx, shared); const mixer = new Mixer(ctx, bank); mixer.enter(PLACES[region].space, PLACES[region].wet, 0.01);
  const a = new Ambience(ctx, bank, mixer.buses.ambience, seeded(5)); a.enter(region, 0, 0.5); a.tune(0, hour, 0.7); a.pump(seconds, hour); return ctx.startRendering();
};
/** Uçuş rüzgârı: hızlanma, dönüş, süzülme. `rain` verilirse yağmur. */
export const renderWeather = async (seconds: number, rain: boolean): Promise<AudioBuffer> => {
  const ctx = offline(seconds); const mixer = new Mixer(ctx, new Bank(ctx, shared)); const w = new Weather(ctx, new Bank(ctx, shared), mixer.buses.ambience);
  for (let t = 0; t < seconds; t += STEP) { const k = t / seconds; if (rain) w.rain(t, Math.min(1, k * 1.6)); else w.fly(t, 45 * Math.sin(Math.PI * k) ** 0.8, k > 0.4 && k < 0.65 ? 1.8 : 0); }
  return ctx.startRendering();
};
export const renderMusic = async (region: RegionId, mood: Mood, seconds: number, seed = 1): Promise<AudioBuffer> => {
  const ctx = offline(seconds); const bank = new Bank(ctx, shared); const mixer = new Mixer(ctx, bank); mixer.enter(PLACES[region].space, PLACES[region].wet, 0.01);
  const m = new Musician(ctx, bank, mixer.buses.music, seeded(seed), 0); m.set(region, mood, 0); m.begin(0.1); m.pump(seconds); return ctx.startRendering();
};
/** `Musician` ile aynı tohum: çizilen notalar çalınanlardır. */
export const scoreOf = (region: RegionId, mood: Mood, seed = 1): ReturnType<typeof compose> => compose(region, mood, seeded(seed).fork(`${region}${mood}0`));

export interface Beat { at: number; label: string; run?(e: Engine): void; scene?: Partial<Scene> }
/** Motorun tamamı, oyundaki gibi 25 Hz güncellenerek; dönen `cost` bir çekirdeğin payıdır. */
export const renderJourney = async (seconds: number, beats: readonly Beat[]): Promise<{ buffer: AudioBuffer; cost: number; voices: number }> => {
  const ctx = offline(seconds); const engine = new Engine(ctx, seeded(3), 'high', new Bank(ctx, shared));
  const scene: Scene = { region: 'goldenfield', mood: 'calm', hour: 17.5, wind: 0.6, rain: 0, speed: 0, turn: 0, room: null }; let next = 0, voices = 0;
  const step = (): void => { while (next < beats.length && beats[next]!.at <= ctx.currentTime + 1e-3) { const b = beats[next++]!; Object.assign(scene, b.scene); b.run?.(engine); } engine.update(scene); voices = Math.max(voices, engine.voices.count); };
  step(); for (let t = STEP; t < seconds - STEP; t += STEP) void ctx.suspend(t).then(() => { step(); return ctx.resume(); });
  const a = performance.now(); const buffer = await ctx.startRendering(); return { buffer, voices, cost: (performance.now() - a) / 1000 / seconds };
};
/** En kötü an: 32 büyük ses, ortam, müzik, uçuş, yankı. */
export const stress = async (): Promise<{ cost: number; voices: number; fire: number }> => {
  const ids = Object.keys(SOUNDS).filter((id) => SOUNDS[id]!.pri >= 6); const beats: Beat[] = []; let fire = 0, n = 0;
  for (let at = 0.5; at < 9; at += 0.08) beats.push({ at, label: '', run: (e) => { const t = performance.now(); e.voices.play(ids[(n * 7) % ids.length]!, { at: { x: (n % 9) * 4 - 16, y: 0, z: -9 } }); fire += performance.now() - t; n++; } });
  const r = await renderJourney(10, [{ at: 0, label: '', scene: { mood: 'guardian', speed: 30, rain: 1 } }, ...beats]); return { cost: r.cost, voices: r.voices, fire: fire / n };
};
/** Eşiğin altındaki bir sinüsün karışımdan geçince uğradığı kazanç, dB; 0 olmalı. */
export const mixerError = async (): Promise<number> => {
  const ctx = offline(1); const mixer = new Mixer(ctx, new Bank(ctx, shared)); const osc = ctx.createOscillator(), g = ctx.createGain(); osc.frequency.value = 1000; g.gain.value = PROBE_LEVEL;
  osc.connect(g).connect(mixer.buses.fx); osc.start(); const d = (await ctx.startRendering()).getChannelData(0).subarray(RATE / 2); return gainToDb(truePeak(d) / PROBE_LEVEL);
};
/** Hedefe getiren düzeltme, dB: üç ayrı çalışın ortalaması. */
export const trimFor = async (id: string): Promise<number> => {
  let sum = 0; for (const seed of [1, 2, 3]) { const b = await renderDry(id, seed); sum += momentary([b.getChannelData(0), b.getChannelData(1)], RATE); }
  return SOUNDS[id]!.loud - sum / 3;
};
