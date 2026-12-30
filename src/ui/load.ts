/** Dolum halkası: basılı tutulan büyü ve saldırı. Nişanda ve büyü yuvasında aynı halka, aynı iki çentik. */
import type { UiModel } from '.';
import { CHALK, TAU, approach, pen } from './ink';

export type LoadState = NonNullable<UiModel['load']>;
export const GOLD = '#ffd98a';
const START = -TAU / 4, IN = 0.12, OUT = 0.2, PULSE = 0.4, /** Çentiğin halkadan taşması, piksel. */ NOTCH = 4, REACH = 8, EDGE = '#1d2247', RIM = 3.4;
/** Mana yetmeyince halka kesik kesik ve soluktur. */
const DASHES = 26, STALLED = 0.55;

export class LoadRing {
  /** 0..1 */ shown = 0;
  private pulse = 0; private tier = 0; private share = 0; private first = 0; private stalled = false;

  /** Yeniden çizilmesi gerekiyorsa true. */
  update(dt: number, load: LoadState | null): boolean {
    const was = this.shown; this.shown = approach(was, load ? 1 : 0, dt, load ? IN : OUT); if (was === 0 && this.shown === 0) return false;
    if (load) { if (load.tier > this.tier) this.pulse = 1; this.tier = load.tier; this.share = load.share; this.first = load.first; this.stalled = load.stalled; } else if (this.shown === 0) this.tier = 0;
    this.pulse = approach(this.pulse, 0, dt, PULSE); return true;
  }

  /** `edged`: dünyanın üstünde koyu kenarla, lekenin üstünde kendi gölgesiyle çizilir. */
  draw(c: CanvasRenderingContext2D, x: number, y: number, r: number, wide: number, color: string, edged: boolean): void {
    if (this.shown > 0) for (const rim of edged ? [RIM, 0] : [0]) this.pass(c, x, y, r, wide, color, rim, edged ? 0 : 1);
  }
  private pass(c: CanvasRenderingContext2D, x: number, y: number, r: number, wide: number, color: string, rim: number, shade: number): void {
    const { shown, pulse } = this, end = START + this.share * TAU, tone = (own: string): string => (rim ? EDGE : own), full = this.stalled ? STALLED : 1;
    pen.arc(x, y, r, r, START, START + TAU, wide * 0.4 + rim * 0.5, 61, 0.4); pen.ink(c, tone(CHALK), 0.4 * shown, shade);
    if (this.stalled) for (let i = 0; i < DASHES * this.share; i++) pen.arc(x, y, r, r, START + (i / DASHES) * TAU, START + ((i + 0.5) / DASHES) * TAU, wide * 0.8 + rim, i, 0);
    else pen.arc(x, y, r, r, START, end, wide * (1 + 0.5 * pulse) + rim, 62, 0.5);
    pen.ink(c, tone(color), full * shown, shade);
    [this.first, 1].forEach((at, i) => { const a = START + at * TAU, on = this.tier > i, cos = Math.cos(a), sin = Math.sin(a), far = on ? NOTCH + 1.5 : NOTCH; pen.line(x + cos * (r - far), y + sin * (r - far), x + cos * (r + far), y + sin * (r + far), (on ? wide : wide * 0.7) + rim, 63 + i, 0); pen.ink(c, tone(CHALK), (on ? 1 : 0.7) * shown, shade); });
    if (pulse > 0) { pen.circle(x, y, r + (1 - pulse) * REACH, 2.4 * pulse + rim * pulse, 65); pen.ink(c, tone(CHALK), pulse * shown, 0); }
  }
}
