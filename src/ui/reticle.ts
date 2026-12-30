/** Nişan işareti: asa ve yay ekranın ortasına atar. Dört tebeşir çentiği; nişanda kapanır, kılıçta ve barışta susar. */
import type { Shell } from '.';
import { CHALK, ELEMENTS, ELEMENT_COLOR, Sheet, approach, pen } from './ink';
import { GOLD, LoadRing } from './load';

const SIZE = 116, CLOSED = 8, OPEN = 14, TICK = 8, TIGHTEN = 0.12, FADE = 0.25, /** Nişan almazken. */ QUIET = 0.8, EDGE = '#1d2247', /** Dolum halkası, köşebentlerin dışında. */ AROUND = 41, RING = 6.5, /** Kilitliyken köşelerin ortadan uzaklığı ve kolu. */ CORNER = 19, WING = 9;

export class Reticle {
  readonly sheet: Sheet;
  private transform = '';
  private shown = 0; private tight = 0; private drawn = -1; private held = 0;
  private readonly ring = new LoadRing(); private color = GOLD;

  constructor(parent: Element, private readonly shell: Shell) { this.sheet = new Sheet(parent, 'reticle'); this.sheet.el.style.opacity = '0'; }
  layout(): void { this.sheet.fit(SIZE, SIZE); this.drawn = -1; }

  update(dt: number, busy: boolean): void {
    const { weapon, aiming, armed } = this.shell.model, load = busy ? null : this.shell.model.load, lock = busy ? null : this.shell.model.lock, on = !busy && armed && (weapon !== 'sword' || aiming || lock !== null || load !== null), filling = this.ring.update(dt, load);
    if (load) this.color = load.slot < 0 ? GOLD : ELEMENT_COLOR[ELEMENTS[load.slot]!];
    this.tight = approach(this.tight, aiming ? 1 : 0, dt, TIGHTEN);
    this.held = approach(this.held, lock ? 1 : 0, dt, TIGHTEN);
    const transform = lock ? `translate(${(lock.x * 50).toFixed(2)}vw, ${(lock.y * -50).toFixed(2)}vh)` : '';
    if (this.transform !== transform) this.sheet.el.style.transform = this.transform = transform;
    const was = this.shown;
    this.shown = approach(this.shown, on ? (aiming || lock || load ? 1 : QUIET) : 0, dt, FADE);
    if (this.shown !== was) this.sheet.el.style.opacity = this.shown.toFixed(2);
    const state = this.tight + this.held * 2; if (this.shown > 0 && (filling || this.drawn !== state)) { this.drawn = state; if (this.held > 0.5) this.clasp(this.held); else this.draw(OPEN + (CLOSED - OPEN) * Math.max(this.tight, this.ring.shown)); this.ring.draw(this.sheet.c, SIZE / 2, SIZE / 2, AROUND, RING, this.color, true); }
  }

  /** Kilit: düşmanı dört köşeden saran altın köşebent. */
  private clasp(k: number): void {
    const c = this.sheet.clear(), m = SIZE / 2, r = CORNER + (1 - k) * 12;
    for (const [tone, wide] of [[EDGE, 3.4], [GOLD, 0]] as const) {
      for (const [i, [x, y]] of ([[1, 1], [-1, 1], [-1, -1], [1, -1]] as const).entries()) { pen.line(m + x * r, m + y * r, m + x * (r - WING), m + y * r, 3 + wide, i, 0); pen.line(m + x * r, m + y * r, m + x * r, m + y * (r - WING), 3 + wide, i, 0); }
      pen.circle(m, m, 1.5, 2.6 + wide, 5);
      pen.ink(c, tone, 1, 0);
    }
  }

  private draw(gap: number): void {
    const c = this.sheet.clear(), m = SIZE / 2;
    // Önce koyu kenar: açık başakta da kar üstünde de seçilsin.
    for (const [tone, wide] of [[EDGE, 3.4], [CHALK, 0]] as const) {
      for (const [i, [x, y]] of ([[1, 0], [0, 1], [-1, 0], [0, -1]] as const).entries()) pen.line(m + x * gap, m + y * gap, m + x * (gap + TICK), m + y * (gap + TICK), 3 + wide, i, 0);
      pen.circle(m, m, 1.5, 2.6 + wide, 5);
      pen.ink(c, tone, 1, 0);
    }
  }
}
