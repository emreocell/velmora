/** Dövüşün ortasında Esc: maç durmaz, yalnız robot bekler. */
import type { Shell, View } from '../../ui';
import { Sheet, h } from '../../ui/ink';
import { Page } from '../../ui/page';
import { sideWash } from '../../ui/pause';
import type { Front } from './front';
import { WORDS } from './text';

const WASH = 0.36;

export class MenuScreen extends Page {
  private readonly back = new Sheet(this.el, 'wash');
  private readonly line: HTMLElement;
  constructor(shell: Shell, private readonly front: Front) {
    super(shell, 'pause'); const { text } = shell, column = h('div', 'column', '', this.el);
    this.write(h('h1', 'display chalky', text(WORDS.menu), column), 0.03); this.line = this.write(h('p', 'lead', '', column), 0.08);
    const menu = h('nav', 'menu', '', column), items = [['resume', WORDS.resume, () => shell.go('play')], ['settings', WORDS.settings, () => shell.go('settings')], ['leave', WORDS.giveUp, () => front.session.leave()]] as const;
    items.forEach(([key, label, act], i) => { const b = this.write(h('button', '', text(label), menu), 0.12 + i * 0.05); b.dataset.key = key; b.onclick = act; });
  }
  protected compose(v: View): void { if (this.back.fit(v.w, v.h)) sideWash(this.back, v, WASH); }
  protected override opened(): void { this.line.textContent = this.shell.text(this.front.session.practice ? WORDS.still : WORDS.going); }
}
