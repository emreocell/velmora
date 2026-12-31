import { reportButton } from '../bildir';
/** Duraklat. */
import type { Localized } from '../contracts';
import type { Shell, View } from '.';
import { saidText } from './dialogue';
import { Sheet, h, smooth } from './ink';
import { writeKeys } from './keys';
import { TEXT } from './metin';
import { Page, wash } from './page';

const STAGGER = 0.045;

export class PauseScreen extends Page {
  private readonly back = new Sheet(this.el, 'wash');
  private readonly now: HTMLElement;
  constructor(shell: Shell) {
    super(shell, 'pause');
    const { text, model } = shell, column = h('div', 'column', '', this.el);
    this.write(h('h2', 'display chalky screen-title', text(TEXT.paused), column), 0.05);
    this.now = this.write(h('div', 'now', '', column), 0.1);
    const menu = h('nav', 'menu', '', column);
    const items: [string, Localized, () => void][] = [
      ['resume', TEXT.resume, () => shell.go('play')], ['map', TEXT.map, () => shell.go('map')], ['gear', TEXT.gear, () => shell.go('gear')], ['mastery', TEXT.mastery, () => shell.go('mastery')], ['photo', TEXT.photo, () => shell.go('photo')],
      ['settings', TEXT.settings, () => shell.go('settings')], reportButton(shell), ['title', TEXT.toTitle, () => { model.actions.toTitle(); shell.go('title'); }],
    ];
    items.forEach(([key, label, act], i) => { const b = this.write(h('button', '', text(label), menu), 0.12 + i * STAGGER); b.dataset.key = key; b.onclick = act; });
  }
  protected compose(v: View): void { if (this.back.fit(v.w, v.h)) sideWash(this.back, v, 0.5); }
  /** Şimdiki hedef ve onu söyleyen son söz. */
  protected override opened(): void {
    const { model, text } = this.shell, { objective, said } = model;
    this.now.replaceChildren();
    if (!objective) return;
    h('h3', 'display', text(objective.title), this.now);
    writeKeys(h('p', '', '', this.now), text(objective.goal), model);
    if (said) h('p', 'said', saidText(said, this.shell), this.now);
  }
}

/** Sol yanı karartır; dar ekranda `top` payının altını. */
export const sideWash = (sheet: Sheet, v: View, reach: number, top = 0): void =>
  wash(sheet.clear(), v.w, v.h, 17, (u, y) => (v.narrow ? 0.95 * (top ? smooth((y - top) / 0.1) : 1) : 1.05 * smooth((reach + 0.28 - u) / 0.42)));
