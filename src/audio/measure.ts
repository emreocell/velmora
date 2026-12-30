/** Kulak yerine ölçü: gerçek tepe, LUFS (ITU-R BS.1770 süzgeci), bantlar, DC, uçlar, tayf. */
import { gainToDb } from './random';

export interface Report {
  /** dBTP */ peak: number; /** dBFS */ rms: number; /** En yüksek 400 ms, LUFS */ loud: number;
  /** Enerjinin payları: <60, 60-250, 250-2k, 2k-8k, >8k Hz */ bands: number[];
  dc: number; /** İlk ve son 2 ms tepe, dBFS */ head: number; tail: number; /** İlk örnek; 0'dan farklıysa tıkırtı */ first: number;
  /** -60 dB altına inene kadar, saniye. */ seconds: number;
}
export const BAND_EDGES = [60, 250, 2000, 8000] as const;
const EDGE_SECONDS = 0.002;
const WINDOW = 0.4;
const HOP = 0.05;
const PHASES = 4;
const TAPS = 16;
/** 48 kHz için K ağırlığı: [b0,b1,b2,a1,a2] */
const K_STAGES = [[1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585], [1, -2, 1, -1.99004745483398, 0.99007225036621]] as const;

const sinc = Array.from({ length: PHASES }, (_, p) => Float64Array.from({ length: TAPS }, (_, i) => {
  const x = i - TAPS / 2 + 1 - p / PHASES; return (Math.abs(x) < 1e-9 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x)) * Math.cos((Math.PI * x) / (TAPS + 1)) ** 2;
}));
export const truePeak = (x: Float32Array): number => {
  let flat = 0; for (const v of x) flat = Math.max(flat, Math.abs(v));
  let peak = flat; const near = flat * 0.6;
  for (let i = TAPS; i < x.length - TAPS; i++) {
    if (Math.abs(x[i]!) < near) continue;
    for (let p = 1; p < PHASES; p++) { let s = 0; const h = sinc[p]!; for (let k = 0; k < TAPS; k++) s += x[i + k - TAPS / 2 + 1]! * h[k]!; peak = Math.max(peak, Math.abs(s)); }
  }
  return peak;
};
const weigh = (x: Float32Array): Float32Array => {
  let src = x;
  for (const [b0, b1, b2, a1, a2] of K_STAGES) { const y = new Float32Array(x.length); let z1 = 0, z2 = 0; for (let i = 0; i < x.length; i++) { const v = src[i]!, o = b0 * v + z1; z1 = b1 * v - a1 * o + z2; z2 = b2 * v - a2 * o; y[i] = o; } src = y; }
  return src;
};
/** En yüksek 400 ms pencere, LUFS. */
export const momentary = (channels: readonly Float32Array[], rate: number): number => {
  const weighted = channels.map(weigh); const n = Math.floor(WINDOW * rate), hop = Math.floor(HOP * rate); let best = 0; const len = channels[0]!.length;
  for (let from = 0; from === 0 || from + n <= len; from += hop) { let e = 0; for (const w of weighted) for (let i = from; i < Math.min(len, from + n); i++) e += w[i]! ** 2; best = Math.max(best, e / n); }
  return -0.691 + 10 * Math.log10(best + 1e-12);
};

/** Yerinde, 2'nin kuvveti uzunlukta. */
export const fft = (re: Float64Array, im: Float64Array): void => {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j]!, re[i]!]; [im[i], im[j]] = [im[j]!, im[i]!]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len, half = len / 2;
    for (let k = 0; k < half; k++) { const c = Math.cos(a * k), s = Math.sin(a * k); for (let i = k; i < n; i += len) { const j = i + half, r = re[j]! * c - im[j]! * s, m = re[j]! * s + im[j]! * c; re[j] = re[i]! - r; im[j] = im[i]! - m; re[i]! += r; im[i]! += m; } }
  }
};
/** Sütun başına güç tayfı (size/2 kutu). */
export const spectrum = (x: Float32Array, columns: number, size = 2048): Float32Array[] => {
  const re = new Float64Array(size), im = new Float64Array(size);
  return Array.from({ length: columns }, (_, c) => {
    const from = Math.floor((c / columns) * x.length - size / 4); im.fill(0);
    for (let i = 0; i < size; i++) re[i] = (x[from + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
    fft(re, im); const out = new Float32Array(size / 2); for (let i = 0; i < out.length; i++) out[i] = (re[i]! ** 2 + im[i]! ** 2) / (size * size * 0.0625); return out;
  });
};

export const analyse = (buffer: AudioBuffer, columns = 160): { report: Report; spectrum: Float32Array[] } => {
  const rate = buffer.sampleRate; const chans = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c)); const len = chans[0]!.length;
  const mono = new Float32Array(len); for (const c of chans) for (let i = 0; i < len; i++) mono[i]! += c[i]! / chans.length;
  const peak = Math.max(...chans.map(truePeak)); let e = 0, sum = 0, last = 0;
  for (let i = 0; i < len; i++) { e += mono[i]! ** 2; sum += mono[i]!; if (Math.abs(mono[i]!) > peak * 0.001) last = i; }
  const edge = Math.floor(EDGE_SECONDS * rate); const top = (from: number): number => { let m = 0; for (const c of chans) for (let i = 0; i < edge; i++) m = Math.max(m, Math.abs(c[from + i] ?? 0)); return gainToDb(m); };
  const spec = spectrum(mono, columns); const bands = [0, 0, 0, 0, 0]; const bin = rate / 2 / spec[0]!.length;
  for (const col of spec) for (let i = 1; i < col.length; i++) { const f = i * bin; let b = BAND_EDGES.findIndex((x) => f < x); if (b < 0) b = 4; bands[b]! += col[i]!; }
  const total = bands.reduce((a, b) => a + b, 1e-20);
  return { spectrum: spec, report: { peak: gainToDb(peak), rms: gainToDb(Math.sqrt(e / Math.max(1, last))), loud: momentary(chans, rate), bands: bands.map((b) => b / total), dc: sum / len, head: top(0), tail: top(len - edge), first: Math.abs(mono[0]!), seconds: last / rate } };
};
