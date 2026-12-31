/** Ekim işçileri. Ultra'da milyonlarca bitkinin yeri ana döngüyü bekletmeden hesaplanır. */
import type { Harvest, Order } from './sow';

/** İşçi başına sırada bekleyen karo. */
const DEPTH = 12, MOST = 3;

export class Hands {
  private workers: Worker[] = [];
  private readonly waiting = new Map<number, (crop: Harvest | null) => void>();
  private serial = 0;

  constructor(count = Math.max(1, Math.min(MOST, (navigator.hardwareConcurrency || 4) - 2))) {
    try {
      for (let i = 0; i < count; i++) {
        const w = new Worker(new URL('./sow.worker.ts', import.meta.url), { type: 'module' });
        this.workers.push(w);
        w.onmessage = ({ data }: MessageEvent<Harvest>) => { const done = this.waiting.get(data.id); this.waiting.delete(data.id); done?.(data); };
        w.onerror = w.onmessageerror = () => this.fail();
      }
    } catch { this.fail(); }
  }

  /** İşçi açılamadıysa ya da düştüyse false: ekim ana döngüde sürer. */
  get open(): boolean { return this.workers.length > 0; }
  get free(): boolean { return this.waiting.size < this.workers.length * DEPTH; }

  /** Karoyu sıradaki işçiye verir. İşçi düşerse `done` null alır. */
  send(order: Omit<Order, 'id'>, done: (crop: Harvest | null) => void): void {
    const id = ++this.serial, { values, heights, corners } = order.sheet;
    this.waiting.set(id, done);
    this.workers[id % this.workers.length]!.postMessage({ ...order, id } satisfies Order, [values.buffer, heights.buffer, corners.buffer] as ArrayBuffer[]);
  }

  private fail(): void { const lost = [...this.waiting.values()]; this.dispose(); for (const done of lost) done(null); }
  dispose(): void { for (const w of this.workers) w.terminate(); this.workers = []; this.waiting.clear(); }
}
