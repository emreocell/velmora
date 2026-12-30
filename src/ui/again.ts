/** Yeniden doğan koruyucu yatışınca üst ortada kısa bir an: adı, süresi, en iyi süresi ve basamağı. Hikâyenin töreni değildir. */
import type { Panel, Shell, UiModel, View } from '.';
import { MARKS, glyph } from './glyphs';
import { CHALK, SMEARS, Sheet, Written, h, pen, smear } from './ink';
import { AGAIN_TEXT, clockOf } from './metin';

const SMEAR_X = 74, SMEAR_Y = 22, BLEED = 14, MARK = 46, GOLD = '#FFD45C';

export class AgainPanel implements Panel {
  private readonly el: HTMLElement; private readonly box: Written; private readonly back: Sheet; private readonly mark: Sheet;
  private readonly title: HTMLElement; private readonly line: HTMLElement;
  private shown: UiModel['again'] = null;

  constructor(private readonly shell: Shell) {
    this.el = h('div', 'again', '', shell.root); this.el.setAttribute('role', 'status'); this.el.hidden = true;
    this.back = new Sheet(this.el, 'smear'); this.mark = new Sheet(this.el, ''); this.mark.fit(MARK, MARK);
    const words = h('div', '', '', this.el);
    this.title = h('h2', 'display', '', words); this.line = h('p', '', '', words);
    this.box = new Written(this.el, 0.5, 0.4);
  }
  layout(_v: View): void { if (this.shown) this.compose(); }

  update(dt: number): void {
    const { model } = this.shell, again = model.again ?? null;
    if (again && again !== this.shown && this.box.p === 0) { this.shown = again; this.el.hidden = false; this.compose(); }
    this.box.shown = again !== null && again === this.shown && model.screen === 'play';
    this.box.update(dt);
    if (this.shown && !again && this.box.p === 0) { this.shown = null; this.el.hidden = true; }
  }

  private compose(): void {
    const { text } = this.shell, { name, seconds, best, tier, record } = this.shown!;
    this.title.textContent = `${text(name)} ${text(AGAIN_TEXT.calmed)}`;
    this.line.textContent = [`${text(AGAIN_TEXT.time)} ${clockOf(seconds)}`, record ? text(AGAIN_TEXT.record) : `${text(AGAIN_TEXT.best)} ${clockOf(best)}`, `${text(AGAIN_TEXT.tier)} ${tier}`].join('  ·  ');
    pen.glyph(glyph(MARKS.guardian), MARK / 2, MARK / 2, MARK * 0.82, 2.4); pen.ink(this.mark.clear(), record ? GOLD : CHALK);
    const w = this.el.offsetWidth + SMEAR_X * 2, tall = this.el.offsetHeight + SMEAR_Y * 2;
    this.back.fit(w + BLEED * 2, tall + BLEED * 2); smear(this.back.clear(), BLEED, BLEED, w, tall, SMEARS.cue);
  }
}
