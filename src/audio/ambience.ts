/** Bölge yataklarını çalar, geçişte 3 saniyede kaynaştırır; uçuş rüzgârı ve yağmur da buradadır. */
import type { RegionId, Rng } from '../contracts';
import type { Bank } from './bank';
import { clamp } from './random';
import { PLACES, type BedLayer, type Happening } from './sounds/places';
import { Synth } from './synth';

export const BLEND_SECONDS = 3;
const GLIDE = 0.4;
const WIND_FULL = 2;

const loop = (ctx: BaseAudioContext, bank: Bank, l: Pick<BedLayer, 'c' | 'speed'>, from: number): AudioBufferSourceNode => {
  const src = ctx.createBufferSource(); const buffer = bank.noise(l.c, true); src.buffer = buffer; src.loop = true; src.playbackRate.value = l.speed ?? 1; src.start(0, from * buffer.duration); return src;
};

interface Playing { layer: BedLayer; level: GainNode; sources: AudioScheduledSourceNode[] }
class Bed {
  readonly fade: GainNode;
  private readonly layers: Playing[];
  private readonly next: number[];
  constructor(private readonly ctx: BaseAudioContext, private readonly bank: Bank, readonly region: RegionId, private readonly out: AudioNode, private readonly rng: Rng, now: number, fadeIn: number) {
    const place = PLACES[region]; const fade = ctx.createGain(); this.fade = fade; fade.gain.setValueAtTime(0, now); fade.gain.linearRampToValueAtTime(1, now + fadeIn); fade.connect(out);
    this.layers = place.bed.map((layer) => {
      const src = loop(ctx, bank, layer, rng.next()); const filter = ctx.createBiquadFilter(); filter.type = layer.type; filter.frequency.value = layer.f; filter.Q.value = layer.q ?? 0.7;
      const swell = ctx.createGain(); swell.gain.value = 1 - layer.swell[1] / 2; const lfo = ctx.createOscillator(); lfo.frequency.value = layer.swell[0]; const depth = ctx.createGain(); depth.gain.value = layer.swell[1] / 2;
      lfo.connect(depth).connect(swell.gain); lfo.start();
      const level = ctx.createGain(); level.gain.value = 0; src.connect(filter).connect(swell).connect(level).connect(fade);
      return { layer, level, sources: [src, lfo] };
    });
    this.next = place.events.map((e) => now + rng.range(0.2, e.every[0] + 1));
  }

  tune(now: number, hour: number, wind: number): void {
    for (const { layer, level } of this.layers) {
      const k = 1 - layer.wind + layer.wind * (0.45 + 1.1 * clamp(wind / WIND_FULL));
      level.gain.setTargetAtTime(layer.g * k * (layer.when?.(hour) ?? 1), now, GLIDE);
    }
  }
  /** `until` anına kadar düşen olayları sıraya koyar. */
  pump(until: number, hour: number): void {
    PLACES[this.region].events.forEach((e: Happening, i) => {
      while (this.next[i]! < until) {
        const at = this.next[i]!; this.next[i] = at + this.rng.range(e.every[0], e.every[1]);
        if (this.rng.next() < e.when(hour)) this.fire(e, at);
      }
    });
  }
  private fire(e: Happening, at: number): void {
    const g = this.ctx.createGain(); g.gain.value = e.g * this.rng.range(0.45, 1); g.connect(this.fade);
    const s = new Synth(this.ctx, this.bank, at, g, this.rng, 1); e.make(s);
    if (s.last) s.last.onended = () => g.disconnect();
  }
  stop(now: number, seconds: number): void {
    this.fade.gain.cancelScheduledValues(now); this.fade.gain.setTargetAtTime(0, now, seconds / 4);
    const end = now + seconds * 1.3; for (const l of this.layers) for (const s of l.sources) s.stop(end);
    this.layers[0]!.sources[0]!.onended = () => this.fade.disconnect(this.out);
  }
}

export class Ambience {
  private bed: Bed | null = null;
  constructor(private readonly ctx: BaseAudioContext, private readonly bank: Bank, private readonly out: AudioNode, private readonly rng: Rng) {}
  enter(region: RegionId, now: number, blend = BLEND_SECONDS): void {
    if (this.bed?.region === region) return;
    this.bed?.stop(now, blend);
    this.bed = new Bed(this.ctx, this.bank, region, this.out, this.rng.fork(region), now, this.bed ? blend : blend * 0.5);
  }
  tune(now: number, hour: number, wind: number): void { this.bed?.tune(now, hour, wind); }
  pump(until: number, hour: number): void { this.bed?.pump(until, hour); }
  dispose(now: number): void { this.bed?.stop(now, 0.1); this.bed = null; }
}

const FLIGHT_FULL = 38;
const FLIGHT_LEVEL = 0.66;
/** Rüzgârın soluğu: yavaş iki dalga [Hz, derinlik]; oranları tutmaz, tekrar duyulmaz. */
const BREATHS = [[0.13, 0.17], [0.31, 0.09]] as const;
/** Hızın sese geçişi, sn */
const WIND_EASE = 0.3;
/** Uçuşun arkada kalan rüzgârı: düz uçuşta kısık ve boğuk, hızlandıkça açılır. Yağmur da sürekli bir yataktır. */
export class Weather {
  private readonly body: BiquadFilterNode; private readonly bodyGain: GainNode;
  private readonly edge: BiquadFilterNode; private readonly edgeGain: GainNode;
  private readonly pan: StereoPannerNode; private readonly rainGain: GainNode;
  private readonly sources: AudioScheduledSourceNode[] = [];
  constructor(private readonly ctx: BaseAudioContext, bank: Bank, out: AudioNode) {
    const filter = (type: BiquadFilterType, f: number, q: number): BiquadFilterNode => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; };
    const gain = (v = 0): GainNode => { const g = ctx.createGain(); g.gain.value = v; return g; };
    const src = (c: BedLayer['c'], speed: number): AudioBufferSourceNode => { const s = loop(ctx, bank, { c, speed }, 0.3); this.sources.push(s); return s; };
    const level = gain(FLIGHT_LEVEL); level.connect(out); this.pan = ctx.createStereoPanner(); this.pan.connect(level);
    this.body = filter('lowpass', 300, 0.6); this.bodyGain = gain(); this.edge = filter('bandpass', 420, 0.7); this.edgeGain = gain();
    const air = src('pink', 0.9); air.connect(this.body).connect(this.bodyGain).connect(this.pan); air.connect(this.edge).connect(this.edgeGain).connect(this.pan);
    for (const [rate, depth] of BREATHS) { const o = ctx.createOscillator(); o.frequency.value = rate; o.connect(gain(depth)).connect(level.gain); o.start(); this.sources.push(o); }
    this.rainGain = gain(); this.rainGain.connect(out);
    src('pink', 1.1).connect(filter('highpass', 1100, 0.5)).connect(this.rainGain);
    const drops = gain(0.9); src('dust', 2.6).connect(filter('bandpass', 3400, 0.5)).connect(drops).connect(this.rainGain);
  }
  /** `speed` m/s, `turn` rad/s (sağ artı). */
  fly(now: number, speed: number, turn: number): void {
    const k = clamp(speed / FLIGHT_FULL), bank = clamp(Math.abs(turn) / 2), rush = k ** 3;
    const to = (p: AudioParam, v: number, tau = WIND_EASE): void => { p.setTargetAtTime(v, now, tau); };
    to(this.body.frequency, 150 + 620 * k ** 1.6); to(this.bodyGain.gain, 0.24 * k ** 1.5 * (1 + 0.25 * bank));
    to(this.edge.frequency, 300 + 380 * k); to(this.edgeGain.gain, 0.16 * rush * (1 + 0.6 * bank)); to(this.pan.pan, clamp(-turn * 0.25, -0.5, 0.5), 0.2);
  }
  rain(now: number, amount: number): void { this.rainGain.gain.setTargetAtTime(0.13 * clamp(amount) ** 0.8, now, 0.8); }
  dispose(): void { for (const s of this.sources) s.stop(this.ctx.currentTime); }
}
