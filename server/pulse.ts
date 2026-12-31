/** Sunucunun nabzı: adımların gecikmesi ve süresi, işlemci payı, bellek. `/saglik` bunu söyler; kişi, oda kodu ve adres bilmez. */

/** Tutulan adım sayısı (20 ms'de bir dakika) ve hesabın en sık yenilenişi, sn: sık sorulan adres sunucuyu yormaz. */
const KEPT = 3000, FRESH = 1;
/** Adımların %95'i bundan geç kalıyorsa sunucu yetişemiyor, ms. */
const SICK = 40;

export interface Health { ok: boolean; up: number; tick: { late95: number; work95: number; most: number }; cpu: number; mb: number }
const share = (sorted: Float64Array, k: number): number => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * k))] ?? 0;
const tenth = (x: number): number => Math.round(x * 10) / 10;

export class Pulse {
  private readonly late = new Float64Array(KEPT);
  private readonly work = new Float64Array(KEPT);
  private count = 0;
  private last = -1;
  private readonly born: number;
  private readonly clock: () => number;
  private readonly every: number;
  private spent = process.cpuUsage();
  private spentAt: number;
  private said: Health | null = null;
  private saidAt = -Infinity;
  /** `clock` ms, `every` adımların aralığı, ms. */
  constructor(clock: () => number, every: number) { this.clock = clock; this.every = every; this.born = this.spentAt = clock(); }

  /** Adımı koşar ve ölçer. */
  beat(step: () => void): void {
    const from = this.clock(), i = this.count % KEPT; step(); this.late[i] = this.last < 0 ? 0 : Math.max(0, from - this.last - this.every); this.work[i] = this.clock() - from; this.last = from; this.count++;
  }
  health(): Health {
    const now = this.clock(); if (this.said && now - this.saidAt < FRESH * 1000) return this.said;
    const n = Math.min(this.count, KEPT), late = this.late.slice(0, n).sort(), work = this.work.slice(0, n).sort(), used = process.cpuUsage(this.spent), wall = Math.max(1, now - this.spentAt), late95 = tenth(share(late, 0.95));
    this.spent = process.cpuUsage(); this.spentAt = this.saidAt = now;
    return this.said = { ok: late95 <= SICK, up: Math.round((now - this.born) / 1000), tick: { late95, work95: tenth(share(work, 0.95)), most: tenth(share(work, 1)) }, cpu: Math.round((used.user + used.system) / 10 / wall) / 100, mb: Math.round(process.memoryUsage.rss() / 1048576) };
  }
}
