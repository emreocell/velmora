import { reportButton } from '../../bildir';
/** Dövüşün ortasında Esc: oda oyunlarında zaman durmaz, yalnız robot bekler. */
import type { Localized } from '../../contracts';
import type { Shell, View } from '../../ui';
import { Sheet, h } from '../../ui/ink';
import { Page } from '../../ui/page';
import { sideWash } from '../../ui/pause';
import { WORDS } from './text';

const WASH = 0.36;

export class MenuScreen extends Page {
  private readonly back = new Sheet(this.el, 'wash');
  private readonly line: HTMLElement;
  private out!: HTMLElement;
  private sure = false;
  constructor(shell: Shell, private readonly front: { readonly session: { readonly practice: boolean; leave(): void }; /** Bırakmanın başka bir yolu. */ leave?(): void; /** Bırakma düğmesinin başka adı. */ out?(): Localized | null; /** Bırakmanın bedeli varsa sözü: ikinci basış ister. */ cost?(): Localized | null }, private readonly words: Pick<typeof WORDS, 'menu' | 'going' | 'still' | 'resume' | 'giveUp'> = WORDS) {
    super(shell, 'pause'); const { text } = shell, column = h('div', 'column', '', this.el);
    this.write(h('h1', 'display chalky', text(words.menu), column), 0.03); this.line = this.write(h('p', 'lead', '', column), 0.08);
    const menu = h('nav', 'menu', '', column), items = [['resume', words.resume, () => shell.go('play')], ['settings', WORDS.settings, () => shell.go('settings')], reportButton(shell), ['leave', words.giveUp, () => this.giveUp()]] as const;
    items.forEach(([key, label, act], i) => { const b = this.write(h('button', '', text(label), menu), 0.12 + i * 0.05); b.dataset.key = key; b.onclick = act; if (key === 'leave') this.out = b; });
  }
  protected compose(v: View): void { if (this.back.fit(v.w, v.h)) sideWash(this.back, v, WASH); }
  private giveUp(): void {
    const cost = this.sure ? null : this.front.cost?.() ?? null;
    if (cost) { this.sure = true; this.out.textContent = this.shell.text(cost); return; }
    if (this.front.leave) this.front.leave(); else this.front.session.leave();
  }
  protected override opened(): void { this.sure = false; this.out.textContent = this.shell.text(this.front.out?.() ?? this.words.giveUp); this.line.textContent = this.shell.text(this.front.session.practice ? this.words.still : this.words.going); }
}
