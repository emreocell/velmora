import { DefaultLoadingManager } from 'three';
import { breath } from './warmup';

/** Yüklemenin gerçek ilerlemesi: her aşamanın payı var, aşama içinde inen dosya sayısı ilerletir. Geri gitmez. */
const FILE_SHARE = 0.55;
export class Loading {
  private done = 0;
  private share = 0;
  private loaded = 0;
  private total = 0;
  private best = 0;
  private from = { loaded: 0, total: 0 };

  constructor(private readonly report: (progress: number) => void) {
    DefaultLoadingManager.onProgress = (_url, loaded, total) => { this.loaded = loaded; this.total = total; this.inside(FILE_SHARE * (loaded - this.from.loaded) / Math.max(1, total - this.from.total)); };
  }
  /** `share`: bütün yüklemedeki payı, 0..1. */
  async stage<T>(share: number, work: (tick: (k: number) => void) => Promise<T> | T): Promise<T> {
    this.share = share; this.from = { loaded: this.loaded, total: this.total }; this.best = 0;
    // Ekran bir kare nefes alsın ki çember çizilsin.
    await breath();
    const result = await work((k) => this.inside(k));
    this.done += share; this.share = 0;
    this.report(Math.min(1, this.done));
    return result;
  }
  finish(): void { DefaultLoadingManager.onProgress = () => {}; this.report(1); }

  private inside(k: number): void { this.best = Math.max(this.best, Math.min(1, k)); this.report(Math.min(1, this.done + this.share * this.best)); }
}
