/** Tek tuş dinler. Dinlerken basılanı oyun da menü de duymaz; kabul edilen tuşun kalkışı ve tıklaması da yutulur. */
import { codeOf } from '../core/bindings';

/** Kabul edilen fare basışının tıklama ve sağ tık olayları bu süre içinde gelir, ms. */
const CLICK_TAIL = 60;
const KINDS = ['keydown', 'keyup', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'auxclick', 'contextmenu', 'blur'] as const;
interface Ear { /** Tuş kabul edildiyse true; edilmediyse dinlemek sürer. */ take(code: string): boolean; /** Dinleme bitti. */ done(): void }

class Capture {
  private ear: Ear | null = null;
  private stop: AbortController | null = null;
  /** Kabul edilmiş, daha kalkmamış tuş. */ private tail = '';

  get on(): boolean { return this.ear !== null; }
  listen(ear: Ear): void {
    this.cancel(); this.release();
    this.ear = ear; this.stop = new AbortController();
    for (const kind of KINDS) addEventListener(kind, this.hear, { signal: this.stop.signal, capture: true });
  }
  cancel(): void { if (this.ear) { this.finish(); this.release(); } }

  private finish(): void { const { ear } = this; this.ear = null; ear?.done(); }
  private release(): void { this.stop?.abort(); this.stop = null; this.tail = ''; }

  private readonly hear = (e: Event): void => {
    if (e.type === 'blur') { if (e.target === window) this.cancel(); return; }
    const code = codeOf(e);
    if (!this.ear) { this.trail(e, code); return; }
    // Esc'nin kalkışı aygıtlara ulaşmalı: fare kilidi onu bekler.
    if (e.type === 'keyup') return;
    e.stopImmediatePropagation();
    // Engellenen `pointerdown` ardından `mousedown` getirmez; düğme oradan okunur.
    if (e.type === 'pointerdown') { if ((e as PointerEvent).pointerType !== 'mouse') this.cancel(); return; }
    e.preventDefault();
    if ((e.type !== 'keydown' && e.type !== 'mousedown') || (e as KeyboardEvent).repeat) return;
    if (code === 'Escape') { this.cancel(); return; }
    if (this.ear.take(code)) { this.tail = code; this.finish(); }
  };
  private trail(e: Event, code: string): void {
    const mouse = this.tail.startsWith('Mouse');
    if (e.type.startsWith('key') ? code !== this.tail : !mouse) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.type === 'keyup') this.release();
    else if (e.type === 'mouseup') { const { stop } = this; setTimeout(() => { if (this.stop === stop && !this.ear) this.release(); }, CLICK_TAIL); }
  }
}
export const capture = new Capture();
