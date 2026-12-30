/** Tarif dili: her ses birkaç `tone`, `noise`, `modes`, `string` katmanından kurulur. */
import type { Rng } from '../contracts';
import type { Bank, NoiseColor } from './bank';

/** Sabit değer, ya da [baştan, sona, saniye?]. */
export type Sweep = number | readonly [number, number, number?];
export interface Shape {
  /** Sesin başına göre saniye. */ at?: number;
  g?: number;
  /** Yükseliş, tutuş, sönüş (saniye). */ a?: number; h?: number; d?: number;
  /** -1 sol, 1 sağ */ pan?: number;
  /** Titreşim: [Hz, 0..1 derinlik] */ trem?: readonly [number, number];
  /** Rastgele iniş çıkış; saniyede kaç dalga. */ rolls?: number;
  lp?: Sweep; hp?: Sweep; bp?: Sweep; q?: number;
  /** Yumuşak doyma 1..10 */ drive?: number;
}
export interface Tone extends Shape {
  f: Sweep; wave?: OscillatorType | PeriodicWave;
  /** [taşıyıcıya oran, sapma/taşıyıcı] */ fm?: readonly [number, Sweep];
  /** [Hz, cent] */ vib?: readonly [number, number];
}
export interface Noise extends Shape { c?: NoiseColor; wide?: boolean; speed?: number }
export interface Modes extends Shape { f: number; r: readonly number[]; /** Üst sesler ne kadar çabuk söner. */ damp?: number }

const FLOOR = 0.001;
const RELEASE = 0.006;
const MIN_ATTACK = 0.0008;
const curves = new Map<number, Float32Array<ArrayBuffer>>();
const driveCurve = (k: number): Float32Array<ArrayBuffer> => {
  let c = curves.get(k);
  if (!c) { c = new Float32Array(1025); for (let i = 0; i < 1025; i++) c[i] = Math.tanh((i / 512 - 1) * k) / Math.tanh(k); curves.set(k, c); }
  return c;
};

export class Synth {
  /** Bütün katmanların bittiği an. */ end: number;
  readonly sources: AudioScheduledSourceNode[] = [];
  /** En son susan kaynak; temizlik onun `onended` anında yapılır. */ last: AudioScheduledSourceNode | null = null;
  private readonly pitch: number;
  /** `loose`: her çalışta ne kadar sapacağı; müzikte 0. */
  constructor(readonly ctx: BaseAudioContext, readonly bank: Bank, readonly t: number, readonly out: AudioNode, readonly rng: Rng, rate = 1, private readonly loose = 1) {
    this.end = t; this.pitch = rate * (1 + this.jitter(0.035));
  }

  jitter(amount: number): number { return this.loose * amount * (this.rng.next() * 2 - 1); }
  /** Değeri ± oranında oynatır. */
  vary(x: number, amount = 0.15): number { return x * (1 + this.jitter(amount)); }
  /** n olayı süre içine düzensiz dağıtır. */
  scatter(n: number, span: number, f: (at: number, k: number) => void): void {
    for (let i = 0; i < n; i++) f(((i + this.rng.next()) / n) * span, i / Math.max(1, n - 1));
  }

  private sweep(p: AudioParam, v: Sweep, t0: number, span: number, scale: number): void {
    if (typeof v === 'number') { p.setValueAtTime(v * scale, t0); return; }
    p.setValueAtTime(v[0] * scale, t0); p.exponentialRampToValueAtTime(Math.max(1e-4, v[1] * scale), t0 + (v[2] ?? span));
  }

  private filter(type: BiquadFilterType, v: Sweep, q: number, t0: number, span: number): BiquadFilterNode {
    const f = this.ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    const top = this.ctx.sampleRate * 0.46 / this.pitch;
    this.sweep(f.frequency, typeof v === 'number' ? Math.min(v, top) : [Math.min(v[0], top), Math.min(v[1], top), v[2]], t0, span, this.pitch);
    return f;
  }

  private shape(src: AudioNode, sources: AudioScheduledSourceNode[], o: Shape, t0: number, span: number): void {
    const { ctx } = this; const a = Math.max(MIN_ATTACK, o.a ?? 0.002), h = o.h ?? 0;
    const g = (o.g ?? 0.5) * (1 + this.jitter(0.1));
    let node = src;
    const chain = (n: AudioNode): void => { node.connect(n); node = n; };
    if (o.hp) chain(this.filter('highpass', o.hp, 0.7, t0, span));
    if (o.bp) chain(this.filter('bandpass', o.bp, o.q ?? 1, t0, span));
    if (o.lp) chain(this.filter('lowpass', o.lp, o.bp ? 0.7 : o.q ?? 0.7, t0, span));
    if (o.drive) { const s = ctx.createWaveShaper(); s.curve = driveCurve(o.drive); chain(s); }
    if (o.trem) {
      const m = ctx.createGain(); m.gain.value = 1 - o.trem[1] / 2; const lfo = ctx.createOscillator(); lfo.frequency.value = this.vary(o.trem[0], 0.08);
      const depth = ctx.createGain(); depth.gain.value = o.trem[1] / 2; lfo.connect(depth).connect(m.gain); lfo.start(t0); sources.push(lfo); chain(m);
    }
    if (o.rolls) {
      const m = ctx.createGain(); let t = t0; m.gain.setValueAtTime(0.7, t);
      while (t < t0 + span) { t += (0.4 + 1.2 * this.rng.next()) / o.rolls; m.gain.linearRampToValueAtTime(0.12 + 0.88 * this.rng.next() ** 1.4, t); }
      chain(m);
    }
    const env = ctx.createGain(); const p = env.gain;
    p.setValueAtTime(0, t0); p.linearRampToValueAtTime(g, t0 + a); if (h) p.setValueAtTime(g, t0 + a + h);
    p.exponentialRampToValueAtTime(Math.max(1e-6, g * FLOOR), t0 + span); p.linearRampToValueAtTime(0, t0 + span + RELEASE);
    chain(env);
    if (o.pan) { const s = ctx.createStereoPanner(); s.pan.value = Math.max(-1, Math.min(1, o.pan)); chain(s); }
    node.connect(this.out);
    const stop = t0 + span + RELEASE * 2;
    for (const s of sources) { s.stop(stop); this.sources.push(s); }
    if (stop > this.end) { this.end = stop; this.last = sources[0]!; }
  }

  private start(o: Shape): { t0: number; span: number } {
    const at = o.at ? Math.max(0, o.at * (1 + this.jitter(0.05))) : 0;
    return { t0: this.t + at, span: Math.max(MIN_ATTACK, o.a ?? 0.002) + (o.h ?? 0) + (o.d ?? 0.2) };
  }

  tone(o: Tone): void {
    const { t0, span } = this.start(o); const osc = this.ctx.createOscillator(); const extra: AudioScheduledSourceNode[] = [osc];
    if (o.wave instanceof PeriodicWave) osc.setPeriodicWave(o.wave); else if (o.wave) osc.type = o.wave;
    this.sweep(osc.frequency, o.f, t0, span, this.pitch);
    const f0 = (typeof o.f === 'number' ? o.f : o.f[0]) * this.pitch;
    if (o.fm) {
      const m = this.ctx.createOscillator(); m.frequency.value = f0 * o.fm[0]; const k = this.ctx.createGain(); this.sweep(k.gain, o.fm[1], t0, span, f0);
      m.connect(k).connect(osc.frequency); m.start(t0); extra.push(m);
    }
    if (o.vib) {
      const m = this.ctx.createOscillator(); m.frequency.value = this.vary(o.vib[0], 0.06); const k = this.ctx.createGain();
      k.gain.setValueAtTime(0, t0); k.gain.linearRampToValueAtTime(o.vib[1], t0 + Math.min(0.5, span * 0.5));
      m.connect(k).connect(osc.detune); m.start(t0); extra.push(m);
    }
    osc.start(t0); this.shape(osc, extra, o, t0, span);
  }

  noise(o: Noise): void {
    const { t0, span } = this.start(o); const src = this.ctx.createBufferSource(); const buffer = this.bank.noise(o.c ?? 'white', o.wide ?? false);
    src.buffer = buffer; src.loop = true; src.playbackRate.value = (o.speed ?? 1) * this.pitch;
    src.start(t0, this.rng.next() * buffer.duration); this.shape(src, [src], o, t0, span);
  }

  /** Vurulan cisim: çan, buz, taş, cam. `r` üst seslerin oranları. */
  modes(o: Modes): void {
    const damp = o.damp ?? 0.6;
    o.r.forEach((r, i) => this.tone({ ...o, f: o.f * r * (1 + this.jitter(0.004)), wave: 'sine', g: (o.g ?? 0.5) / (1 + i * 0.7), d: (o.d ?? 0.5) / r ** damp }));
  }

  string(midi: number, o: Shape): void {
    const { t0, span } = this.start(o); const { buffer, speed } = this.bank.string(midi); const src = this.ctx.createBufferSource();
    src.buffer = buffer; src.playbackRate.value = speed * this.pitch; src.start(t0); this.shape(src, [src], o, t0, span);
  }
}
