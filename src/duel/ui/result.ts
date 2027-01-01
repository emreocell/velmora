/** Maçın sonu: kim kazandı, turlar nasıl bölüşüldü, yeniden oynanacak mı. */
import type { Shell, View } from '../../ui';
import { Sheet, h } from '../../ui/ink';
import { Page } from '../../ui/page';
import { sideWash } from '../../ui/pause';
import { other } from '../rules';
import { DUEL, tally, type Front } from './front';
import { why } from './cup';
import { SALON, nextIn } from './salonText';
import { WORDS } from './text';

const WASH = 0.42, STARS_W = 128, STARS_H = 40, STAR = 30;

export class ResultScreen extends Page {
  private readonly back = new Sheet(this.el, 'wash');
  private readonly title: HTMLElement; private readonly why: HTMLElement; private readonly names: [HTMLElement, HTMLElement]; private readonly stars: [Sheet, Sheet]; private readonly note: HTMLElement; private readonly again: HTMLButtonElement; private readonly change: HTMLButtonElement; private readonly next: HTMLButtonElement; private readonly leave: HTMLButtonElement;
  private stamp = '';

  constructor(shell: Shell, private readonly front: Front) {
    super(shell, DUEL.end); const { text } = shell, column = h('div', 'column', '', this.el);
    this.title = this.write(h('h1', 'display chalky', '', column), 0.05); this.why = this.write(h('p', 'lead', '', column), 0.16);
    const board = this.write(h('div', 'board', '', column), 0.24), side = (): [HTMLElement, Sheet] => { const el = h('div', 'side', '', board), stars = new Sheet(el, ''), name = h('h2', 'display', '', el); stars.fit(STARS_W, STARS_H); return [name, stars]; }, mine = side(), his = side();
    this.names = [mine[0], his[0]]; this.stars = [mine[1], his[1]];
    const menu = h('nav', 'menu', '', column), button = (key: string, label: string, act: () => void, delay: number, look = ''): HTMLButtonElement => { const b = this.write(h('button', look, label, menu), delay); b.dataset.key = key; b.onclick = act; return b; }, { session } = front;
    this.next = button('next', '', () => { if (front.meet.kind === 'cup') front.meet.tour.back(); else front.meet.find(); }, 0.34, 'display large');
    this.again = button('again', text(WORDS.again), () => { if (session.client.rival?.present && !session.client.ready) session.again(); }, 0.34, 'display large');
    this.change = button('change', text(WORDS.change), () => front.bout?.gather(), 0.4); this.leave = button('leave', text(WORDS.leave), () => front.meet.leave(), 0.46);
    this.note = h('p', 'note', '', column); this.note.setAttribute('role', 'status');
  }
  protected compose(v: View): void { if (this.back.fit(v.w, v.h)) sideWash(this.back, v, WASH); }
  protected override opened(): void { this.stamp = ''; }
  protected override tick(): void {
    const { front: { session, meet }, shell: { text } } = this, { client } = session, { view, rival, ready, seat } = client, { kind, tour: { duty, left } } = meet, cup = kind === 'cup', soon = Math.ceil(left), here = rival?.present === true, stamp = `${kind}${soon}${duty?.state}${duty?.ending}${view.winner}${view.end}${view.wins.join()}${here}${ready}${rival?.ready}${session.broken}`;
    if (stamp === this.stamp) return; this.stamp = stamp;
    this.title.textContent = text(view.winner === null ? WORDS.drawn : view.winner === seat ? WORDS.won : WORDS.lost); this.why.textContent = view.end === 'left' && view.winner === seat ? text(WORDS.byLeave) : ''; this.why.hidden = !this.why.textContent;
    this.names[0].textContent = client.name; this.names[1].textContent = rival?.name ?? '';
    [view.wins[seat], view.wins[other(seat)]].forEach((won, i) => { const s = this.stars[i]!; tally(s.clear(), STAR * 0.8, STARS_H / 2, STAR, won, client.terms.wins, 1); });
    this.next.hidden = kind === 'friend'; this.next.textContent = text(!cup ? SALON.another : view.winner === null || (duty!.match.game !== 'f' && duty!.match.game !== 't' && (view.winner === seat || (duty!.match.game[0] === 's' && meet.salon.view.cup!.players.length > 3))) ? SALON.nextMatch : SALON.toTree); this.again.hidden = this.change.hidden = this.leave.hidden = cup; this.again.classList.toggle('display', kind === 'friend'); this.again.classList.toggle('large', kind === 'friend');
    this.again.disabled = !here || ready; this.change.disabled = !here || ready; const word = cup ? (soon ? nextIn(duty!.match.foe, soon) : why(duty!)) : session.broken ? WORDS.broken : !here ? WORDS.rivalGone : ready ? WORDS.rivalSoon : rival.ready ? WORDS.rivalReady : null; this.note.textContent = word ? text(word) : '';
  }
}
