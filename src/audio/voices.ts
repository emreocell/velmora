/** Ses havuzu: en çok 32 ses, önceliğe göre; konum, uzaklık, havanın sönümü ve sesin yolculuğu. */
import type { Rng } from '../contracts';
import type { Bank } from './bank';
import type { Mixer } from './mixer';
import { clamp, dbToGain } from './random';
import { lookup } from './sounds';
import type { Sound } from './sounds/parts';
import { TRIMS } from './sounds/trims';
import { Synth } from './synth';

export const MAX_VOICES = 32;
export const SOUND_SPEED = 340;
const SILENT = 0.003;
const STEAL_FADE = 0.03;
const PAN_WIDTH = 0.8;
const AIR_FULL_HZ = 20000;
const AIR_HALF_DISTANCE = 110;
const BEHIND_DULL = 0.35;
/** Aynı ses bu kadar yakın aralıkla ikinci kez istenirse yok sayılır. */
const ECHO_GUARD = 0.02;

export interface Ear { x: number; y: number; z: number; /** Sağ ve ileri yön (xz birim). */ rx: number; rz: number; fx: number; fz: number }
export interface Placed { gain: number; pan: number; cutoff: number; distance: number }
interface Point { x: number; y: number; z: number }
export interface PlayOptions { at?: Point; gain?: number; rate?: number; delay?: number }

export const place = (ear: Ear, p: Point, reach: number, out: Placed): Placed => {
  const x = p.x - ear.x, y = p.y - ear.y, z = p.z - ear.z; const d = Math.sqrt(x * x + y * y + z * z); const flat = Math.max(d, 0.5);
  const side = (x * ear.rx + z * ear.rz) / flat, front = (x * ear.fx + z * ear.fz) / flat;
  out.distance = d; out.gain = reach / (reach + Math.max(0, d - reach * 0.5));
  out.pan = clamp(side * PAN_WIDTH * Math.min(1, d / 3), -1, 1);
  out.cutoff = Math.max(260, (AIR_FULL_HZ / (1 + d / AIR_HALF_DISTANCE) ** 1.7) * (1 - BEHIND_DULL * clamp(-front)));
  return out;
};

export interface Slot { pri: number; start: number; end: number }
/** Dolu havuzda yerini verecek ses; hiçbiri uygun değilse -1. Eşit öncelikte en eski susar. */
export const victim = (list: readonly Slot[], pri: number): number => {
  let best = -1;
  list.forEach((s, i) => { if (s.pri <= pri && (best < 0 || s.pri < list[best]!.pri || (s.pri === list[best]!.pri && s.start < list[best]!.start))) best = i; });
  return best;
};

interface Voice extends Slot { sound: Sound; synth: Synth | null; point: Point | null; gain: GainNode; pan: StereoPannerNode; air: BiquadFilterNode; send: GainNode; source: AudioBufferSourceNode | null }
/** `from` sessiz başı atlar; `gain` sesi tarifin yüksekliğine getirir, dB. */
export interface Recording { buffer: AudioBuffer; gain: number; from: number }
const spot: Placed = { gain: 1, pan: 0, cutoff: AIR_FULL_HZ, distance: 0 };

/** Aynı kayıt her çalışta biraz başka çıkar. */
const DRIFT = 0.12;

export class Voices {
  readonly ear: Ear = { x: 0, y: 0, z: 0, rx: 1, rz: 0, fx: 0, fz: -1 };
  /** `manifest.json` ile gelen kayıtlar tarifin yerine geçer. */
  readonly files = new Map<string, Recording>();
  limit = MAX_VOICES;
  private readonly live: Voice[] = [];
  private readonly recent = new Map<string, number>();
  constructor(private readonly ctx: BaseAudioContext, private readonly bank: Bank, private readonly mixer: Mixer, private readonly rng: Rng) {}
  get count(): number { return this.live.length; }

  /** Çaldıysa bitiş anını, çalmadıysa 0 verir. */
  play(id: string, o: PlayOptions = {}): number {
    const found = lookup(id); const { ctx } = this; if (!found) return 0;
    const { key, sound } = found; const now = ctx.currentTime; const wanted = now + Math.max(0, o.delay ?? 0);
    if (Math.abs(wanted - (this.recent.get(key) ?? -1)) < ECHO_GUARD) return 0;
    const placed = o.at && sound.bus !== 'ui' ? place(this.ear, o.at, sound.reach, spot) : null;
    if (placed && placed.gain * (o.gain ?? 1) < SILENT) return 0;
    this.sweep(now);
    if (this.live.length >= this.limit) { const i = victim(this.live, sound.pri); if (i < 0) return 0; this.kill(i, now); }
    this.recent.set(key, wanted);
    const start = wanted + (placed ? placed.distance / SOUND_SPEED : 0);
    const air = ctx.createBiquadFilter(); air.type = 'lowpass'; air.Q.value = 0.5; air.frequency.value = Math.min(placed?.cutoff ?? AIR_FULL_HZ, ctx.sampleRate * 0.46);
    const pan = ctx.createStereoPanner(); pan.pan.value = placed?.pan ?? 0; const gain = ctx.createGain(); gain.gain.value = placed?.gain ?? 1;
    const trim = ctx.createGain(); const file = this.files.get(key); trim.gain.value = (o.gain ?? 1) * dbToGain(file ? file.gain : TRIMS[key] ?? 0); const send = ctx.createGain(); send.gain.value = this.wetness(sound, placed);
    trim.connect(air).connect(pan).connect(gain).connect(this.mixer.buses[sound.bus]);
    if (sound.wet > 0) pan.connect(send).connect(this.mixer.send);
    const voice: Voice = { sound, pri: sound.pri, start, end: start, point: o.at ? { x: o.at.x, y: o.at.y, z: o.at.z } : null, gain, pan, air, send, synth: null, source: null };
    if (file) {
      const src = ctx.createBufferSource(); const rate = (o.rate ?? 1) * (sound.bus === 'ui' ? 1 : 1 + (this.rng.next() - 0.5) * DRIFT);
      src.buffer = file.buffer; src.playbackRate.value = rate; src.connect(trim); src.start(start, file.from); voice.source = src; voice.end = start + (file.buffer.duration - file.from) / rate;
    } else { const synth = new Synth(ctx, this.bank, start, trim, this.rng, o.rate ?? 1); sound.make(synth); voice.synth = synth; voice.end = synth.end; }
    this.live.push(voice); return voice.end;
  }
  private wetness(s: Sound, p: Placed | null): number { return s.wet * (p ? Math.sqrt(p.gain) : 1); }

  /** Dinleyici yürüdükçe süren seslerin yönü ve uzaklığı da değişir. */
  update(): void {
    const now = this.ctx.currentTime; this.sweep(now);
    for (const v of this.live) if (v.point) {
      place(this.ear, v.point, v.sound.reach, spot);
      v.gain.gain.setTargetAtTime(spot.gain, now, 0.06); v.pan.pan.setTargetAtTime(spot.pan, now, 0.06); v.air.frequency.setTargetAtTime(spot.cutoff, now, 0.06); v.send.gain.setTargetAtTime(this.wetness(v.sound, spot), now, 0.06);
    }
  }
  private sweep(now: number): void { for (let i = this.live.length - 1; i >= 0; i--) if (this.live[i]!.end < now) this.release(i); }
  private release(i: number): void { const v = this.live[i]!; v.gain.disconnect(); v.send.disconnect(); this.live[i] = this.live[this.live.length - 1]!; this.live.pop(); }
  private kill(i: number, now: number): void {
    const v = this.live[i]!; const stop = now + STEAL_FADE * 5;
    v.gain.gain.cancelScheduledValues(now); v.gain.gain.setTargetAtTime(0, now, STEAL_FADE); v.send.gain.setTargetAtTime(0, now, STEAL_FADE);
    for (const s of v.synth?.sources ?? []) s.stop(stop); v.source?.stop(stop);
    this.live[i] = this.live[this.live.length - 1]!; this.live.pop();
  }
  stopAll(): void { while (this.live.length) this.kill(0, this.ctx.currentTime); }
}
