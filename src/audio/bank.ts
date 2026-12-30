/** Bir kez hesaplanan ham maddeler: gürültüler, teller, dalga biçimleri, yankı izleri. */
import { midiToHz, seeded } from './random';

export type NoiseColor = 'white' | 'pink' | 'brown' | 'dust';
export type Space = 'open' | 'canyon' | 'hall';

const NOISE_SECONDS = 6;
const SEAM_SECONDS = 0.05;
const DUST_PER_SECOND = 55;
const STRING_STEP = 3;
const STRING_SECONDS = 3.2;

interface SpaceShape { seconds: number; preDelay: number; bright: number; echoes: readonly (readonly [number, number])[] }
const SPACES: Record<Space, SpaceShape> = {
  open: { seconds: 1.5, preDelay: 0.03, bright: 0.3, echoes: [[0.19, 0.22], [0.34, 0.12]] },
  canyon: { seconds: 3.4, preDelay: 0.055, bright: 0.4, echoes: [[0.31, 0.5], [0.57, 0.33], [0.93, 0.2]] },
  hall: { seconds: 2.9, preDelay: 0.018, bright: 0.55, echoes: [[0.023, 0.6], [0.037, 0.5], [0.061, 0.4]] },
};

const fillNoise = (out: Float32Array, color: NoiseColor, next: () => number, rate: number): void => {
  let a = 0, b = 0, c = 0, spark = 0, sign = 1;
  for (let i = 0; i < out.length; i++) {
    const w = next() * 2 - 1;
    if (color === 'white') out[i] = w * 0.6;
    else if (color === 'pink') {
      a = 0.99765 * a + w * 0.099046; b = 0.963 * b + w * 0.2965164; c = 0.57 * c + w * 1.0526913;
      out[i] = (a + b + c + w * 0.1848) * 0.16;
    } else if (color === 'brown') { a = a * 0.99 + w * 0.1; out[i] = a; }
    else {
      if (next() < DUST_PER_SECOND / rate) { spark = 0.15 + 0.85 * next() ** 3; sign = next() < 0.5 ? -1 : 1; }
      out[i] = spark * sign * (0.4 + 0.6 * Math.abs(w)); spark *= 0.86; sign = -sign;
    }
  }
};

/** Baş ile sonu kaynaştırır; döngü dikişi duyulmaz. */
const loopable = (raw: Float32Array, out: Float32Array): void => {
  const seam = raw.length - out.length;
  out.set(raw.subarray(0, out.length));
  for (let i = 0; i < seam; i++) { const k = i / seam; out[i] = raw[i]! * Math.sqrt(k) + raw[out.length + i]! * Math.sqrt(1 - k); }
};

/** Karplus-Strong: kısa bir gürültü, kendini süzerek tele dönüşür. Kesirli gecikme akordu tutar. */
export const renderString = (hz: number, rate: number, seconds: number, seed: number): Float32Array<ArrayBuffer> => {
  const out = new Float32Array(Math.floor(rate * seconds));
  const period = rate / hz - 0.5; const n = Math.floor(period); const frac = period - n;
  const line = new Float32Array(n + 2); const rng = seeded(seed);
  let soft = 0;
  for (let i = 0; i < line.length; i++) { soft += 0.42 * (rng.next() * 2 - 1 - soft); line[i] = soft; }
  const pickAt = Math.max(1, Math.floor(n * 0.17));
  const comb = line.map((v, i) => v - 0.8 * line[(i + line.length - pickAt) % line.length]!);
  const mean = comb.reduce((s, v) => s + v, 0) / comb.length;
  const size = comb.length; const loss = 0.001 ** (1 / (hz * Math.min(seconds, 5.2 - hz / 260)));
  let w = 0, prev = 0, peak = 1e-6;
  for (let i = 0; i < size; i++) comb[i]! -= mean;
  for (let i = 0; i < out.length; i++) {
    const r1 = comb[(w + size - n) % size]!, r2 = comb[(w + size - n - 1) % size]!;
    const v = r1 + (r2 - r1) * frac;
    const y = loss * 0.5 * (v + prev);
    prev = v; comb[w] = y; w = (w + 1) % size;
    out[i] = y; peak = Math.max(peak, Math.abs(y));
  }
  const fade = rate * 0.25;
  for (let i = 0; i < out.length; i++) out[i]! *= (0.7 / peak) * Math.min(1, i / (rate * 0.0006)) * Math.min(1, (out.length - 1 - i) / fade);
  return out;
};

export class Bank {
  private readonly noises: Map<string, AudioBuffer>;
  private readonly strings: Map<number, AudioBuffer>;
  private readonly spaces: Map<Space, AudioBuffer>;
  private readonly waves = new Map<string, PeriodicWave>();
  /** `share`: aynı örnekleme hızındaki başka bankanın hazır tamponları. */
  constructor(readonly ctx: BaseAudioContext, share?: Bank) {
    this.noises = share?.noises ?? new Map(); this.strings = share?.strings ?? new Map(); this.spaces = share?.spaces ?? new Map();
  }
  /** Dokunuş anında gürültüleri hazırlar; ilk vuruşta takılma olmaz. */
  warm(): void { for (const c of ['white', 'pink', 'brown', 'dust'] as const) { this.noise(c, false); this.noise(c, true); } }

  noise(color: NoiseColor, wide: boolean): AudioBuffer {
    const key = `${color}${wide}`; const old = this.noises.get(key); if (old) return old;
    const rate = this.ctx.sampleRate; const len = Math.floor(rate * NOISE_SECONDS);
    const buffer = this.ctx.createBuffer(wide ? 2 : 1, len, rate); const raw = new Float32Array(len + Math.floor(rate * SEAM_SECONDS));
    const other = this.noises.get(`${color}${!wide}`);
    if (other) buffer.getChannelData(0).set(other.getChannelData(0));
    for (let c = other ? 1 : 0; c < buffer.numberOfChannels; c++) {
      fillNoise(raw, color, seeded(17 + c * 31 + color.length).next, rate);
      loopable(raw, buffer.getChannelData(c));
    }
    this.noises.set(key, buffer); return buffer;
  }

  /** En yakın hazır tel ve onu istenen sese getiren hız. */
  string(midi: number): { buffer: AudioBuffer; speed: number } {
    const base = Math.round(midi / STRING_STEP) * STRING_STEP;
    let buffer = this.strings.get(base);
    if (!buffer) {
      const data = renderString(midiToHz(base), this.ctx.sampleRate, STRING_SECONDS, base);
      buffer = this.ctx.createBuffer(1, data.length, this.ctx.sampleRate); buffer.copyToChannel(data, 0); this.strings.set(base, buffer);
    }
    return { buffer, speed: 2 ** ((midi - base) / 12) };
  }

  /** Sinüs katsayılarından yumuşak dalga. */
  wave(name: string, partials: readonly number[]): PeriodicWave {
    let w = this.waves.get(name);
    if (!w) { const im = new Float32Array([0, ...partials]); w = this.ctx.createPeriodicWave(new Float32Array(im.length), im); this.waves.set(name, w); }
    return w;
  }

  impulse(space: Space): AudioBuffer {
    const old = this.spaces.get(space); if (old) return old;
    const { seconds, preDelay, bright, echoes } = SPACES[space]; const rate = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(2, Math.floor(rate * seconds), rate);
    for (let c = 0; c < 2; c++) {
      const d = buffer.getChannelData(c); const rng = seeded(91 + c); let low = 0, energy = 0, rumble = 0;
      for (let i = 0; i < d.length; i++) {
        const t = i / rate - preDelay; const age = Math.max(0, t) / seconds;
        const w = (rng.next() * 2 - 1) * (t < 0 ? 0 : Math.exp(-6.9 * age) * Math.min(1, t / 0.02) * (1 - age));
        low += bright * (1 - 0.8 * age) * (w - low); rumble += 0.012 * (low - rumble); d[i] = low - rumble;
      }
      for (const [at, g] of echoes) {
        const from = Math.floor((at * (1 + c * 0.07)) * rate); let v = 0;
        for (let i = 0; i < rate * 0.03; i++) { v += bright * 0.5 * ((rng.next() * 2 - 1) - v); d[from + i]! += v * g * Math.sin(Math.PI * i / (rate * 0.03)) * 0.9; }
      }
      for (const v of d) energy += v * v;
      const k = 1 / Math.sqrt(energy); for (let i = 0; i < d.length; i++) d[i]! *= k;
    }
    this.spaces.set(space, buffer); return buffer;
  }
}
