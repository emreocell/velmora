/** Bölge havası: yedi bölgenin renk, sis, bulut ve tanecik ayarını ağırlıklarına göre karıştırır.
 *  Renk tonu bölgeden, parlaklığı saatten gelir; bu yüzden gece ve fırtına her bölgede aynı kuralla çalışır. */
import { Color } from 'three';
import type { RegionId } from '../contracts';
import type { Palette } from './palette';

export const REGION_IDS = ['observatory', 'goldenfield', 'mirrorcove', 'windteeth', 'rootlibrary', 'froststrait', 'ashcrown'] as const satisfies readonly RegionId[];
/** Bir noktadaki bölge ağırlıkları (REGION_IDS sırası); toplam 1'den azsa kalanı ara topraktır. */
export type RegionSampler = (x: number, z: number, out: Float32Array) => void;

export const MOTE_KINDS = ['fluff', 'petal', 'leaf', 'spore', 'snow', 'ash', 'ember'] as const;
export type MoteKind = (typeof MOTE_KINDS)[number];

const TINTED = ['sun', 'zenith', 'mid', 'horizon', 'glow', 'ambientSky', 'ambientGround', 'shadow', 'fog', 'fogSun', 'cloudLit', 'cloudShade'] as const;
type Tinted = (typeof TINTED)[number];
const SCALARS = ['sunPower', 'ambient', 'exposure', 'density', 'falloff', 'base', 'cover', 'clouds', 'veil', 'aurora', 'shafts', 'gulls', 'wisps', 'glow'] as const;
type Scalar = (typeof SCALARS)[number];

/** Renk: [sRGB ton, karışım 0..1, parlaklık çarpanı]. */
type Tint = readonly [string, number, number?];
interface Spec { tints: Partial<Record<Tinted, Tint>>; motes: Partial<Record<MoteKind, number>>; numbers: Partial<Record<Scalar, number>>; wispColor?: string; wispLift?: number }

/** density sis yoğunluğu, falloff yükseklikle azalma, base sis tabanı (m), cover en çok örtme, clouds küme bulut, veil ince bulut,
 *  glow bitki ve kordan gelen ışık. */
const NEUTRAL: Record<Scalar, number> = {
  sunPower: 1, ambient: 1, exposure: 1, density: 0.00075, falloff: 0.016, base: 0, cover: 0.94, clouds: 1, veil: 1, aurora: 0, shafts: 0, gulls: 0, wisps: 0, glow: 0,
};

const SPECS: Record<RegionId, Spec> = {
  goldenfield: { tints: {}, motes: { fluff: 0.7 }, numbers: {} },
  observatory: {
    tints: { zenith: ['#3f74c8', 0.35], mid: ['#8db4e6', 0.4, 1.08], fog: ['#a9c3e6', 0.45, 1.05], ambientGround: ['#8f9c5a', 0.4] },
    motes: { fluff: 1, petal: 0.12 }, numbers: { density: 0.0006, base: 60, clouds: 0.75, veil: 0.6, sunPower: 1.04 },
  },
  mirrorcove: {
    tints: {
      sun: ['#fff0d2', 0.55, 1.12], mid: ['#8fc8e0', 0.4, 1.08], zenith: ['#2f7fbe', 0.5, 1.05], fog: ['#b9d3dc', 0.5, 1.12], fogSun: ['#ffe2b0', 0.4, 1.1], horizon: ['#ffd9ae', 0.45, 1.12],
      ambientSky: ['#9cc0e2', 0.45, 1.1], ambientGround: ['#cdb48e', 0.6, 1.35], cloudLit: ['#fff3e2', 0.4, 1.06], cloudShade: ['#8f9ac8', 0.4],
    },
    motes: { petal: 0.55, fluff: 0.25 }, numbers: { density: 0.0006, falloff: 0.012, clouds: 0.85, veil: 0.7, gulls: 1, sunPower: 1.22, ambient: 0.88, wisps: 0.15 }, wispColor: '#fff4e4', wispLift: 1.2,
  },
  windteeth: {
    tints: {
      zenith: ['#1c4fa6', 0.6, 0.95], mid: ['#5a92d6', 0.5], horizon: ['#f6dcae', 0.4, 1.1], fog: ['#a7bfe4', 0.65, 1.12], fogSun: ['#ffe0a4', 0.4, 1.1],
      ambientSky: ['#7fa2e6', 0.5, 1.06], ambientGround: ['#8e93a8', 0.5], shadow: ['#2a3c72', 0.6], cloudLit: ['#fff2d8', 0.5, 1.08], cloudShade: ['#7f94cc', 0.5], sun: ['#fff0cc', 0.35, 1.04],
    },
    motes: { leaf: 1, fluff: 0.15 }, numbers: { density: 0.0006, falloff: 0.02, base: 105, clouds: 1, veil: 0.7, wisps: 1, sunPower: 1.25, ambient: 0.84 }, wispColor: '#f4f8ff', wispLift: 2.4,
  },
  rootlibrary: {   // kubbe yaprağının arasından inen ışık kuyusu: gölge yeşil ve derin, sis parlak
    tints: {
      sun: ['#ffefb0', 0.75, 1.3], zenith: ['#6d9488', 0.7, 0.98], mid: ['#b9cca4', 0.75, 1.12], horizon: ['#f6eeb8', 0.8, 1.6], glow: ['#fff0a0', 0.7, 1.6],
      ambientSky: ['#8fae9e', 0.8, 0.98], ambientGround: ['#5f6c44', 0.8, 0.9], shadow: ['#1a3a3a', 0.85], fog: ['#b4cba4', 0.9, 1.6], fogSun: ['#fbeea6', 0.9, 2.1], cloudLit: ['#f8f0c4', 0.6, 1.1], cloudShade: ['#9fb492', 0.6, 1],
    },
    motes: { spore: 1, fluff: 0.2 }, numbers: { density: 0.0016, falloff: 0.026, base: 48, sunPower: 2.1, ambient: 0.86, cover: 0.84, clouds: 0.5, veil: 1, shafts: 9, wisps: 0.35, glow: 1 }, wispColor: '#eef0bc', wispLift: 1.1,
  },
  froststrait: {
    tints: {
      sun: ['#ffe8d2', 0.9, 1.25], zenith: ['#23398a', 0.75, 0.86], mid: ['#5a72bc', 0.75, 0.95], horizon: ['#e2cdb8', 0.88, 1], glow: ['#ffe0a4', 0.8, 1.1], fog: ['#94a8dc', 0.8, 1.04], fogSun: ['#f2cdc0', 0.65, 0.96],
      ambientSky: ['#a6c6ea', 0.9, 1.45], ambientGround: ['#a9b8dc', 0.85, 1.9], shadow: ['#2c4a8c', 0.75], cloudLit: ['#a9b2e0', 0.9, 0.8], cloudShade: ['#3f559c', 0.9, 0.76],
    },
    motes: { snow: 1 }, numbers: { density: 0.0013, falloff: 0.02, clouds: 1, veil: 1, aurora: 1, wisps: 1, sunPower: 1.15, ambient: 1.8 }, wispColor: '#f4f7ff', wispLift: 0.9,
  },
  ashcrown: {   // ufuk yanar, tepe lacivert kalır: gövdeler ışığın önünde okunur
    tints: {
      sun: ['#ffd08c', 0.75, 1.1], zenith: ['#263a78', 0.85, 0.74], mid: ['#c98f86', 0.75, 1.08], horizon: ['#ffbe66', 0.85, 1.7], glow: ['#ffb450', 0.7, 1.7],
      ambientSky: ['#a592ac', 0.85, 1.12], ambientGround: ['#b8765a', 0.75, 1.2], shadow: ['#342e58', 0.8], fog: ['#9c8098', 0.82, 1], fogSun: ['#f8b468', 0.85, 1.25], cloudLit: ['#ffc988', 0.75, 0.95], cloudShade: ['#424e80', 0.85, 0.62],
    },
    motes: { ash: 1, ember: 1 }, numbers: { density: 0.0012, falloff: 0.014, base: 190, clouds: 1, veil: 1.1, wisps: 0.7, glow: 1, sunPower: 1.45, ambient: 1.45 }, wispColor: '#a08c94', wispLift: 0.9,
  },
};

const luma = (c: Color): number => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
/** Bütün bölgeler için aynı biçimli, çarpılıp toplanmaya hazır tablo. */
const TABLE = REGION_IDS.map((id) => {
  const s = SPECS[id];
  return {
    tints: TINTED.map((k) => {
      const [hex, amount, gain] = s.tints[k] ?? ['#ffffff', 0], hue = new Color(hex);
      return { hue: hue.multiplyScalar(1 / Math.max(luma(hue), 1e-3)), amount, gain: gain ?? 1 };
    }),
    motes: MOTE_KINDS.map((k) => s.motes[k] ?? 0),
    numbers: SCALARS.map((k) => s.numbers[k] ?? NEUTRAL[k]),
    wispColor: new Color(s.wispColor ?? '#ffffff'), wispLift: s.wispLift ?? 1,
  };
});
/** Gecenin mavisi baskın kalsın: bölge tonu yıldız çıktıkça bu paya iner. */
const NIGHT_KEEP = 0.45, EASE = 0.9;
const GOLDEN = REGION_IDS.indexOf('goldenfield');
const mixed = new Color();

export class RegionMood {
  /** Verilmezse dünya tek bölgedir: Altınova. */ source: RegionSampler | null = null;
  readonly weights = new Float32Array(REGION_IDS.length);
  readonly numbers: Record<Scalar, number> = { ...NEUTRAL };
  readonly motes: Record<MoteKind, number> = Object.fromEntries(MOTE_KINDS.map((k) => [k, 0])) as Record<MoteKind, number>;
  readonly wispColor = new Color(1, 1, 1);
  wispLift = 1;
  private readonly goal = new Float32Array(REGION_IDS.length);
  private settled = false;

  /** Kameranın bulunduğu yerin havasına yumuşakça yaklaşır. */
  update(x: number, z: number, dt: number): void {
    if (this.source) this.source(x, z, this.goal); else { this.goal.fill(0); this.goal[GOLDEN] = 1; }
    const sum = this.goal.reduce((a, b) => a + b, 0), over = sum > 1 ? 1 / sum : 1, k = this.settled ? 1 - Math.exp(-EASE * dt) : 1;
    this.settled = true;
    for (let i = 0; i < this.goal.length; i++) this.weights[i]! += (this.goal[i]! * over - this.weights[i]!) * k;
    const rest = Math.max(0, 1 - this.weights.reduce((a, b) => a + b, 0));
    SCALARS.forEach((key, n) => { let v = rest * NEUTRAL[key]; TABLE.forEach((t, i) => { v += this.weights[i]! * t.numbers[n]!; }); this.numbers[key] = v; });
    MOTE_KINDS.forEach((key, n) => { let v = 0; TABLE.forEach((t, i) => { v += this.weights[i]! * t.motes[n]!; }); this.motes[key] = v; });
    this.wispColor.setRGB(rest, rest, rest); this.wispLift = rest;
    TABLE.forEach((t, i) => { const w = this.weights[i]!; this.wispColor.r += t.wispColor.r * w; this.wispColor.g += t.wispColor.g * w; this.wispColor.b += t.wispColor.b * w; this.wispLift += t.wispLift * w; });
  }

  /** Saat paletini yerinde bölgeye boyar. */
  paint(p: Palette): void {
    const keep = 1 - (1 - NIGHT_KEEP) * p.stars;
    TINTED.forEach((key, n) => {
      const c = p[key], l = luma(c);
      let r = 0, g = 0, b = 0, amount = 0;
      TABLE.forEach((t, i) => { const q = t.tints[n]!, w = this.weights[i]! * q.amount * keep; r += q.hue.r * q.gain * w; g += q.hue.g * q.gain * w; b += q.hue.b * q.gain * w; amount += w; });
      mixed.setRGB(r * l, g * l, b * l);
      c.multiplyScalar(1 - amount).add(mixed);
    });
    p.sunPower *= this.numbers.sunPower; p.ambientPower *= this.numbers.ambient; p.exposure *= this.numbers.exposure;
  }

  reset(): void { this.settled = false; }
}
