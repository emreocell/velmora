import { MAX_FPS, regions, type Props } from './schema';

type Performance = Props<'performans'>;
export class Histogram {
  readonly bins = new Uint32Array(MAX_FPS+1);
  n = 0;
  add(fps: number): void { this.bins[fps]++; this.n++; }
  clear(): void { this.bins.fill(0); this.n = 0; }
  percentile(p: number): number {
    let left = Math.ceil(this.n*p);
    for (let i=0;i<this.bins.length;i++) if ((left -= this.bins[i]) <= 0) return i;
    return 0;
  }
}

export class Frames {
  readonly minute = new Histogram();
  private readonly speeds = { low: new Histogram(), mid: new Histogram(), high: new Histogram(), ultra: new Histogram() };
  private readonly small = { low: 0, mid: 0, high: 0, ultra: 0 };
  private readonly slow = regions.map(bolge => ({ bolge, yuz: 0, uzun: 0 }));
  private here = this.slow.at(-1)!;
  region(name: typeof regions[number]): void { this.here = this.slow[regions.indexOf(name)] ?? this.slow.at(-1)!; }
  frame(seconds: number, scale: number, quality: Performance['kalite']): void {
    const fps = Math.min(MAX_FPS,Math.round(1/seconds));
    this.minute.add(fps); this.speeds[quality].add(fps);
    if (scale < 1) this.small[quality]++;
    if (seconds > 0.1) this.here.yuz++;
    if (seconds > 0.25) this.here.uzun++;
  }
  drain(kart: Performance['kart'], speed?: (p: Performance) => void, stall?: (s: Props<'takilma'>) => void): void {
    for (const kalite of ['low','mid','high','ultra'] as const) {
      const h = this.speeds[kalite];
      if (h.n) speed?.({ kart, kalite, p50: h.percentile(0.5), p5: h.percentile(0.05), kare: h.n, uyarlanan: this.small[kalite] });
      h.clear(); this.small[kalite] = 0;
    }
    for (const s of this.slow) {
      if (s.yuz) stall?.(s);
      s.yuz = s.uzun = 0;
    }
  }
}
