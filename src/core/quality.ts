import type { Quality } from '../contracts';

const WARMUP = 0.6;
const PROBE = 3;
const WINDOW = 1.5;
const LEVELS: readonly Quality[] = ['low', 'mid', 'high', 'ultra'];
/** Çözünürlük çarpanları; ilk çare her zaman bir basamak aşağı. */
export const SCALES: readonly number[] = [1, 0.9, 0.8, 0.7, 0.6, 0.5];
const TARGET_MS: Record<Quality, number> = { low: 1000 / 30, mid: 1000 / 60, high: 1000 / 60, ultra: 1000 / 60 };
const TOO_SLOW = 1.18;
/** Ekran eşlemesi yüzünden kare süresi hedefin altına inmez; "rahat" demek hedefe yapışık kalmak demektir. */
const COMFORTABLE = 1.05;
/** Yükseltme düşürmeden çok daha sabırlıdır, yoksa çözünürlük nabız gibi atar. */
const RAISE_AFTER = 10;

export interface QualityDecision { quality: Quality; scale: number }

/** İlk 3 saniyeyi ölçüp düzeyi seçer, sonra yalnız çözünürlüğü basamak basamak oynatır. Saf mantık. */
export class AutoQuality {
  private clock = 0;
  private step = 0;
  private calm = 0;
  private failedRaise = 0;
  private samples: number[] = [];
  constructor(public quality: Quality, private readonly locked = false) {}

  get scale(): number { return SCALES[this.step]!; }

  /** Karar değiştiyse döner, yoksa null. */
  sample(frameMs: number): QualityDecision | null {
    const probing = this.clock < PROBE;
    this.clock += frameMs / 1000;
    if (this.clock < WARMUP) return null;
    this.samples.push(frameMs);
    const span = this.samples.length * frameMs / 1000;
    if (probing ? this.clock < PROBE : span < WINDOW) return null;
    this.samples.sort((a, b) => a - b);
    const median = this.samples[this.samples.length >> 1]!;
    this.samples.length = 0;
    return probing ? this.choose(median) : this.tune(median);
  }

  private choose(median: number): QualityDecision | null {
    if (this.locked || this.quality === 'ultra') return this.tune(median);
    const load = median / TARGET_MS[this.quality];
    const drop = load > 2.4 ? 2 : load > 1.45 ? 1 : 0;
    if (!drop) return this.tune(median);
    this.quality = LEVELS[Math.max(0, LEVELS.indexOf(this.quality) - drop)]!;
    return this.decision();
  }

  private tune(median: number): QualityDecision | null {
    const load = median / TARGET_MS[this.quality];
    if (load > TOO_SLOW && this.step < SCALES.length - 1) {
      if (this.calm < 0) this.failedRaise++;
      this.step++;
      this.calm = 0;
      return this.decision();
    }
    this.calm = load < COMFORTABLE ? Math.max(0, this.calm) + 1 : 0;
    if (this.step > 0 && this.calm >= RAISE_AFTER * (1 + this.failedRaise)) {
      this.step--;
      this.calm = -1;
      return this.decision();
    }
    return null;
  }
  private decision(): QualityDecision { return { quality: this.quality, scale: this.scale }; }
}

export const guessQuality = (coarsePointer: boolean, cores: number): Quality =>
  coarsePointer ? 'low' : cores >= 8 ? 'high' : 'mid';
