/** Yeni basamağın tek satırı: büyü yayının üstünde yazılır, okununca söner. Savaşın ortasını örtmez. */
import type { MasteryView } from '../game/mastery';
import type { StrideView } from '../game/strides';
import type { Panel, Shell, View } from '.';
import { ELEMENTS, ELEMENT_COLOR, PATH_COLOR, SMEARS, Sheet, Written, h, smear } from './ink';
import { PATH_LINES, RANK_LINES, pathName, rankName } from './metin';

const SMEAR_X = 54, SMEAR_Y = 20, BLEED = 14;
type Rise = NonNullable<MasteryView['rise'] | StrideView['rise']>;

export class RisePanel implements Panel {
  private readonly el: HTMLElement; private readonly box: Written; private readonly back: Sheet;
  private readonly name: HTMLElement; private readonly line: HTMLElement;
  private shown: Rise | null = null;

  constructor(private readonly shell: Shell) {
    this.el = h('div', 'rise', '', shell.root); this.el.setAttribute('role', 'status'); this.el.hidden = true;
    this.back = new Sheet(this.el, 'smear'); const words = h('p', '', '', this.el);
    this.name = h('b', 'display', '', words); this.line = h('span', '', '', words);
    this.box = new Written(this.el, 0.35, 0.3);
  }
  layout(_v: View): void { if (this.shown) this.compose(this.shown); }

  update(dt: number): void {
    const { model } = this.shell, rise = model.mastery?.rise ?? model.strides?.rise ?? null;
    if (rise && rise !== this.shown && this.box.p === 0) { this.shown = rise; this.el.hidden = false; this.compose(rise); }
    this.box.shown = rise !== null && rise === this.shown && model.screen === 'play';
    this.box.update(dt);
    if (this.shown && !rise && this.box.p === 0) { this.shown = null; this.el.hidden = true; }
  }

  private compose(rise: Rise): void {
    const { text } = this.shell, { rank } = rise;
    if ('path' in rise) this.fill(text(pathName(rise.path, rank)), PATH_COLOR[rise.path], text(PATH_LINES[rise.path][rank - 1]!));
    else { const element = ELEMENTS[rise.slot]!; this.fill(text(rankName(element, rank)), ELEMENT_COLOR[element], text(RANK_LINES[element][rank - 1]!)); }
    const w = this.el.offsetWidth + SMEAR_X * 2, tall = this.el.offsetHeight + SMEAR_Y * 2;
    this.back.fit(w + BLEED * 2, tall + BLEED * 2); smear(this.back.clear(), BLEED, BLEED, w, tall, SMEARS.cue);
  }
  private fill(name: string, color: string, line: string): void { this.name.textContent = `${name}: `; this.name.style.color = color; this.line.textContent = line; }
}
