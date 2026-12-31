/** Maçın sonu: skor ve iki takımın hesabı. */
import { DUEL } from '../../duel/ui/front';
import { WORDS as COMMON } from '../../duel/ui/text';
import type { Shell, View } from '../../ui';
import { Sheet, h } from '../../ui/ink';
import { Page } from '../../ui/page';
import { sideWash } from '../../ui/pause';
import { MOST } from '../protocol';
import { sideOf } from '../rules';
import { TEAM, TEAM_COLOR, clock, nameOf, other, type Front } from './front';
import { KIND_SAID, WORDS } from './text';

const WASH = 0.48;

export class ResultScreen extends Page {
  private readonly back = new Sheet(this.el, 'wash');
  private readonly title: HTMLElement; private readonly mine: HTMLElement; private readonly his: HTMLElement; private readonly why: HTMLElement; private readonly rows: { el: HTMLElement; cells: HTMLElement[] }[]; private readonly heads: HTMLElement[]; private readonly table: HTMLElement;
  private readonly note: HTMLElement; private readonly again: HTMLButtonElement; private stamp = '';

  constructor(shell: Shell, private readonly front: Front) {
    super(shell, TEAM.end); this.el.classList.add(DUEL.end); const { text } = shell, column = h('div', 'column', '', this.el), { session } = front; this.title = this.write(h('h1', 'display chalky', '', column), 0.05);
    const total = this.write(h('p', 'total display', '', column), 0.13); this.mine = h('b', '', '', total); h('span', '', ' : ', total); this.his = h('b', '', '', total); this.why = this.write(h('p', 'lead', '', column), 0.18);
    this.table = this.write(h('table', 'deeds', '', column), 0.24); const head = h('tr', '', '', h('thead', '', '', this.table)); h('th', '', '', head); this.heads = [WORDS.dealt, WORDS.downs, WORDS.falls, WORDS.held].map((w) => { const th = h('th', '', text(w), head); th.scope = 'col'; return th; });
    const body = h('tbody', '', '', this.table); this.rows = Array.from({ length: MOST }, () => { const el = h('tr', '', '', body), name = h('th', 'display', '', el); name.scope = 'row'; return { el, cells: [name, ...this.heads.map(() => h('td', '', '', el))] }; });
    const menu = h('nav', 'menu', '', column), button = (key: string, label: string, act: () => void, delay: number, look = ''): HTMLButtonElement => { const b = this.write(h('button', look, label, menu), delay); b.dataset.key = key; b.onclick = act; return b; };
    this.again = button('again', text(WORDS.again), () => session.client.again(), 0.34, 'display large'); button('change', text(WORDS.change), () => front.bout?.gather(), 0.4); button('leave', text(COMMON.leave), () => session.leave(), 0.46);
    this.note = h('p', 'note', '', column); this.note.setAttribute('role', 'status');
  }
  protected compose(v: View): void { if (this.back.fit(v.w, v.h)) sideWash(this.back, v, WASH); }
  protected override opened(): void { this.stamp = ''; }
  protected override tick(): void {
    const { front: { session }, shell: { text } } = this, { client } = session, { view, result, side, seat, ready, plan, crew } = client; if (view.phase !== 'done') return;
    const called = crew.some((m, s) => m?.ready && s !== seat), stamp = `${view.winner}${result?.seconds}${result?.rows.length}${ready}${called}${session.broken}${side}`; if (stamp === this.stamp) return; this.stamp = stamp;
    this.title.textContent = text(view.winner === null ? WORDS.drawn : view.winner === side ? WORDS.won : WORDS.lost);
    for (const [el, who] of [[this.mine, side], [this.his, other(side)]] as const) { el.textContent = String(Math.floor(client.scoreOf(who))); el.style.color = TEAM_COLOR[who]; }
    this.why.textContent = [text(KIND_SAID[plan.kind]), result && clock(result.seconds), view.end === 'time' && text(WORDS.timeUp)].filter(Boolean).join(' · '); this.table.classList.toggle('sealed', plan.kind === 'muhur');
    // Önce benim takımım, sonra rakip; içinde koltuk sırası.
    const rows = [...(result?.rows ?? [])].sort((a, b) => Number(sideOf(a.seat) !== side) - Number(sideOf(b.seat) !== side) || a.seat - b.seat);
    this.rows.forEach(({ el, cells }, i) => { const r = rows[i]; el.hidden = !r; if (!r) return; el.classList.toggle('me', r.seat === seat); el.classList.toggle('first', i > 0 && sideOf(rows[i - 1]!.seat) !== sideOf(r.seat)); cells[0]!.style.color = TEAM_COLOR[sideOf(r.seat)]; [nameOf(r.name, r.seat, text), Math.round(r.dealt), r.downs, r.falls, clock(r.held)].forEach((x, k) => { cells[k]!.textContent = String(x); }); });
    this.again.disabled = ready; const word = session.broken ? COMMON.broken : ready ? WORDS.soon : called ? WORDS.called : null; this.note.textContent = word ? text(word) : '';
  }
}
