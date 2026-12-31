/** Yabancıyla oynamadan önceki tek uyarı: kim neyi görür. Onaylayan bir daha görmez. */
import type { Shell, View } from '../../ui';
import { Sheet, h } from '../../ui/ink';
import { Page } from '../../ui/page';
import { sideWash } from '../../ui/pause';
import { DUEL, edgeOf, type Front } from './front';
import { SALON } from './salonText';

const WASH = 0.42;

export class VowScreen extends Page {
  private readonly back = new Sheet(this.el, 'wash'); private readonly column: HTMLElement;
  constructor(shell: Shell, private readonly front: Front) {
    super(shell, DUEL.vow); this.el.classList.add('hall'); const { text } = shell, column = this.column = h('div', 'column', '', this.el), { meet } = front;
    this.write(h('h1', 'display chalky', text(SALON.vow), column), 0.03);
    [SALON.vowLead, SALON.vowName, SALON.vowChat].forEach((line, i) => this.write(h('p', 'say', text(line), column), 0.12 + i * 0.1));
    const menu = h('nav', 'menu', '', column), button = (key: string, label: string, act: () => void, delay: number, look = ''): void => { const b = this.write(h('button', look, label, menu), delay); b.dataset.key = key; b.onclick = act; };
    button('agree', text(SALON.agree), () => meet.agree(), 0.4, 'display large'); button('back', text(SALON.cancel), () => meet.back(), 0.46);
  }
  protected compose(v: View): void { if (this.back.fit(v.w, v.h)) sideWash(this.back, v, WASH); }
  protected override opened(): void { this.front.clear(0); }
  protected override tick(_dt: number, v: View): void { if (this.age < 1) this.front.clear(edgeOf(this.column, v) / v.w); }
}
