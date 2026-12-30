/** Sitenin altlığı: düz resim hep durur, canlısı yaklaşınca üstüne gelir. `data-film` yazılıysa film, yoksa rüzgârlı resim. */
import type { Living } from './canli';
import { feed, type Projector } from './film';

export class Meadow {
  private near = false; private seen = false; private asked = false; private living: Living | null = null; private readonly zone: HTMLElement;
  constructor(private readonly root: HTMLElement, private readonly projector: Projector, private readonly calm: () => boolean) {
    this.zone = root.querySelector('.zemin')!;
    new IntersectionObserver((entries, me) => { if (!entries.some((e) => e.isIntersecting)) return; me.disconnect(); this.near = true; this.roll(); }, { rootMargin: '70% 0px' }).observe(root);
    new IntersectionObserver((entries) => { this.seen = entries.at(-1)!.isIntersecting; this.roll(); }).observe(root);
  }
  /** Hareketi kapatmış ziyaretçiye canlısı hiç inmez; sonradan durduran son kareyi görür. */
  roll(): void {
    this.living?.run(this.seen && !this.calm()); if (!this.near || this.asked || this.calm()) return; this.asked = true; const name = this.root.dataset.film; if (name) this.film(name); else void this.paint();
  }
  private film(name: string): void {
    const v = document.createElement('video'); v.muted = v.loop = v.playsInline = true; v.setAttribute('aria-hidden', 'true'); v.addEventListener('playing', () => v.classList.add('dolu'), { once: true }); this.zone.append(v); feed(v, name); this.projector.add(v);
  }
  /** WebGL yoksa ya da dosyalar gelmezse düz resim kalır. */
  private async paint(): Promise<void> {
    try { const { Living } = await import('./canli'); this.living = await Living.open(this.root); this.living?.canvas.classList.add('dolu'); this.roll(); } catch { this.zone.querySelector('canvas')?.remove(); }
  }
}
