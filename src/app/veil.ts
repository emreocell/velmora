/** Uzak iki yer arasındaki geçiş: ekran gölge rengine iner, iş görülür, açılır. */
const SECONDS = 0.42, COLOR = '#2B3158', PATIENCE = 8;

export class Veil {
  private readonly el = document.createElement('div');
  private shade = 0;
  private work: (() => void) | null = null;

  constructor(parent: HTMLElement, /** En çok bu kadar kapalı kalır, sn. */ private readonly patience = PATIENCE) {
    this.el.style.cssText = `position:absolute;inset:0;background:${COLOR};opacity:0;pointer-events:none`;
    parent.append(this.el);
  }
  /** `ready` verilirse perde o doğru olana, en çok `patience` saniye kapalı kalır. `now`: solmadan, ilk karede iner. */
  over(work: () => void, ready: () => boolean = () => true, now = false): void { this.work = work; this.ready = ready; if (now) { this.shade = 0.999; this.el.style.opacity = '1'; } }
  /** Perde birden iner ve hemen açılmaya başlar: herkes yer değiştirirken. */
  dip(): void { this.shade = 1; this.wait = 0; }
  private ready: () => boolean = () => true;
  private wait = 0;
  update(dt: number): void {
    if (!this.work && (this.wait -= dt) > 0 && !this.ready()) return;
    const to = this.work ? 1 : 0;
    if (this.shade === to) return;
    this.shade = to ? Math.min(1, this.shade + dt / SECONDS) : Math.max(0, this.shade - dt / SECONDS);
    this.el.style.opacity = this.shade.toFixed(3);
    if (this.shade < 1 || !this.work) return;
    this.work();
    this.work = null;
    this.wait = this.patience;
  }
  dispose(): void { this.el.remove(); }
}
