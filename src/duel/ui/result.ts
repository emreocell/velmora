/** Maçın sonu: kim kazandı, turlar nasıl bölüşüldü, yeniden oynanacak mı. */
import type { Shell, View } from '../../ui';
import { Sheet, h } from '../../ui/ink';
import { Page } from '../../ui/page';
import { sideWash } from '../../ui/pause';
import { other } from '../rules';
import { DUEL, tally, type Front } from './front';
import { WORDS } from './text';

const WASH = 0.42, STARS_W = 128, STARS_H = 40, STAR = 30;

export class ResultScreen extends Page {
  private readonly back = new Sheet(this.el, 'wash');
  private readonly title: HTMLElement; private readonly why: HTMLElement; private readonly names: [HTMLElement, HTMLElement]; private readonly stars: [Sheet, Sheet]; private readonly note: HTMLElement; private readonly again: HTMLButtonElement; private readonly change: HTMLButtonElement;
  private stamp = '';

  constructor(shell: Shell, private readonly front: Front) {
    super(shell, DUEL.end); const { text } = shell, column = h('div', 'column', '', this.el);
    this.title = this.write(h('h1', 'display chalky', '', column), 0.05); this.why = this.write(h('p', 'lead', '', column), 0.16);
    const board = this.write(h('div', 'board', '', column), 0.24), side = (): [HTMLElement, Sheet] => { const el = h('div', 'side', '', board), stars = new Sheet(el, ''), name = h('h2', 'display', '', el); stars.fit(STARS_W, STARS_H); return [name, stars]; }, mine = side(), his = side();
    this.names = [mine[0], his[0]]; this.stars = [mine[1], his[1]];
    const menu = h('nav', 'menu', '', column), button = (key: string, label: string, act: () => void, delay: number, look = ''): HTMLButtonElement => { const b = this.write(h('button', look, label, menu), delay); b.dataset.key = key; b.onclick = act; return b; }, { session } = front;
    this.again = button('again', text(WORDS.again), () => { if (session.client.rival?.present && !session.client.ready) session.again(); }, 0.34, 'display large');
    this.change = button('change', text(WORDS.change), () => front.bout?.gather(), 0.4); button('leave', text(WORDS.leave), () => session.leave(), 0.46);
    this.note = h('p', 'note', '', column); this.note.setAttribute('role', 'status');
  }
  protected compose(v: View): void { if (this.back.fit(v.w, v.h)) sideWash(this.back, v, WASH); }
  protected override opened(): void { this.stamp = ''; }
  protected override tick(): void {
    const { front: { session }, shell: { text } } = this, { client } = session, { view, rival, ready, seat } = client, here = rival?.present === true, stamp = `${view.winner}${view.end}${view.wins.join()}${here}${ready}${rival?.ready}${session.broken}`;
    if (stamp === this.stamp) return; this.stamp = stamp;
    this.title.textContent = text(view.winner === null ? WORDS.drawn : view.winner === seat ? WORDS.won : WORDS.lost); this.why.textContent = view.end === 'left' && view.winner === seat ? text(WORDS.byLeave) : ''; this.why.hidden = !this.why.textContent;
    this.names[0].textContent = client.name; this.names[1].textContent = rival?.name ?? '';
    [view.wins[seat], view.wins[other(seat)]].forEach((won, i) => { const s = this.stars[i]!; tally(s.clear(), STAR * 0.8, STARS_H / 2, STAR, won, client.terms.wins, 1); });
    this.again.disabled = !here || ready; this.change.disabled = !here || ready; const word = session.broken ? WORDS.broken : !here ? WORDS.rivalGone : ready ? WORDS.rivalSoon : rival.ready ? WORDS.rivalReady : null; this.note.textContent = word ? text(word) : '';
  }
}
