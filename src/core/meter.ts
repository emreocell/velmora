/** Kare sürelerinin kısa geçmişi. Saf mantık; yer baştan ayrılır, kare başına nesne üretmez. */
const KEEP = 2048;
/** Ortalama son 1 saniyeden, en yavaş kareler son 10 saniyeden okunur, ms. */
const RECENT = 1000, LONG = 10_000;
const SLOWEST = 0.01;

export class FrameMeter {
  private readonly ring = new Float32Array(KEEP);
  private readonly sorted = new Float32Array(KEEP);
  private head = 0;
  private count = 0;

  push(ms: number): void { this.ring[this.head] = ms; this.head = (this.head + 1) % KEEP; this.count = Math.min(KEEP, this.count + 1); }
  clear(): void { this.head = this.count = 0; }

  /** Son 1 saniyenin ortalama karesi, ms; veri yoksa 0. */
  mean(): number {
    let sum = 0, n = 0;
    while (n < this.count && sum < RECENT) sum += this.back(n++);
    return n ? sum / n : 0;
  }
  /** Son 10 saniyenin en yavaş yüzde birinin ortalaması, ms; veri yoksa 0. */
  slowest(): number {
    let sum = 0, n = 0;
    for (; n < this.count && sum < LONG; n++) sum += this.sorted[n] = this.back(n);
    if (!n) return 0;
    this.sorted.subarray(0, n).sort();
    const worst = Math.max(1, Math.ceil(n * SLOWEST)); let total = 0;
    for (let i = n - worst; i < n; i++) total += this.sorted[i]!;
    return total / worst;
  }
  private back(n: number): number { return this.ring[(this.head - 1 - n + KEEP) % KEEP]!; }
}
