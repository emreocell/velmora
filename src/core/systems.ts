import type { GameContext, Quality, System } from '../contracts';

/** Sözleşmedeki `System`'e karenin öteki evrelerini ekler. Sıra: early → fixed (0..n) → update → late. */
export interface PhasedSystem extends System {
  /** Kare başı, gerçek süre: girdi okuma. */ early?(realDt: number): void;
  /** Sabit 60 Hz dünya adımı: fizik. */ fixed?(dt: number, time: number): void;
  /** Kare sonu, gerçek süre: kamera ve ekran etkileri. */ late?(realDt: number): void;
}

/** Sistem kaydı. Kayıt sırası çalışma sırasıdır; kapanış tersinden gider. */
export class Systems {
  private readonly list: PhasedSystem[] = [];
  constructor(private readonly ctx: GameContext) {}

  async add(system: PhasedSystem): Promise<void> {
    await system.init?.(this.ctx);
    this.adopt(system);
  }
  /** Kendi hazırlığı bitmiş sistemi sıraya katar. */
  adopt(system: PhasedSystem): void {
    if (this.list.some((s) => s.id === system.id)) throw new Error(`sistem zaten var: ${system.id}`);
    this.list.push(system);
  }
  remove(id: string): void {
    const i = this.list.findIndex((s) => s.id === id);
    if (i >= 0) this.list.splice(i, 1)[0]!.dispose?.();
  }
  early(realDt: number): void { for (const s of this.list) s.early?.(realDt); }
  fixed(dt: number, time: number): void { for (const s of this.list) s.fixed?.(dt, time); }
  update(dt: number, time: number): void { for (const s of this.list) s.update?.(dt, time); }
  late(realDt: number): void { for (const s of this.list) s.late?.(realDt); }
  setQuality(q: Quality): void { for (const s of this.list) s.setQuality?.(q); }
  dispose(): void { while (this.list.length) this.list.pop()!.dispose?.(); }
}
