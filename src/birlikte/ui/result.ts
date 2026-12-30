/** Dövüşün sonu: süre ve herkesin emeği. Yarış değildir; sıra koltuk sırasıdır. */
import { DUEL } from '../../duel/ui/front';
import { WORDS as COMMON } from '../../duel/ui/text';
import { guardianName } from '../../game/foe';
import type { Shell, View } from '../../ui';
import { CHALK, Sheet, h, pen } from '../../ui/ink';
import { Page } from '../../ui/page';
import { sideWash } from '../../ui/pause';
import { SEATS, type Row } from '../protocol';
import { COOP, CREW, clock, type Front } from './front';
import { WORDS } from './text';

const WASH = 0.46, BAR_W = 210, BAR_H = 18, GLIDE = 1.1;

interface Entry { el: HTMLElement; name: HTMLElement; bar: Sheet; share: HTMLElement; deeds: HTMLElement; drawn: number }

export class ResultScreen extends Page {
  private readonly back = new Sheet(this.el, 'wash');
  private readonly title: HTMLElement; private readonly why: HTMLElement; private readonly entries: Entry[]; private readonly note: HTMLElement; private readonly again: HTMLButtonElement; private readonly change: HTMLButtonElement;
  private stamp = ''; private grown = 0;

  constructor(shell: Shell, private readonly front: Front) {
    super(shell, COOP.end); this.el.classList.add(DUEL.end); const { text } = shell, column = h('div', 'column', '', this.el), { session } = front;
    this.title = this.write(h('h1', 'display chalky', '', column), 0.05); this.why = this.write(h('p', 'lead', '', column), 0.16);
    const table = this.write(h('div', 'shares', '', column), 0.24);
    this.entries = SEATS.map(() => { const el = h('div', 'share', '', table), name = h('h2', 'display', '', el), bar = new Sheet(el, ''); bar.fit(BAR_W, BAR_H); return { el, name, bar, share: h('b', '', '', el), deeds: h('span', '', '', el), drawn: -1 }; });
    const menu = h('nav', 'menu', '', column), button = (key: string, label: string, act: () => void, delay: number, look = ''): HTMLButtonElement => { const b = this.write(h('button', look, label, menu), delay); b.dataset.key = key; b.onclick = act; return b; };
    this.again = button('again', text(WORDS.again), () => { const { client } = session; if (client.company > 0 && !client.ready) client.again(); }, 0.34, 'display large');
    this.change = button('change', text(COMMON.change), () => session.client.choose(session.client.kind), 0.4); button('leave', text(COMMON.leave), () => session.leave(), 0.46);
    this.note = h('p', 'note', '', column); this.note.setAttribute('role', 'status');
  }
  protected compose(v: View): void { if (this.back.fit(v.w, v.h)) sideWash(this.back, v, WASH); }
  protected override opened(): void { this.stamp = ''; this.grown = 0; }
  protected override tick(dt: number): void {
    const { front: { session }, shell: { text } } = this, { client } = session, { result, phase, ready, crew } = client; if (phase !== 'won' && phase !== 'lost') return;
    this.grown = Math.min(1, this.grown + dt / GLIDE); const k = 1 - (1 - this.grown) ** 3;
    for (const s of SEATS) { const row = result?.rows.find((r) => r.seat === s); if (row) this.fill(this.entries[s]!, row, k); }
    const here = client.company > 0, called = crew.some((m, s) => m?.ready && s !== client.seat), stamp = `${phase}${result?.seconds}${result?.rows.length}${here}${called}${ready}${session.broken}${client.owner}`;
    if (stamp === this.stamp) return; this.stamp = stamp; const won = phase === 'won', name = guardianName(client.kind)!;
    this.title.textContent = text(won ? WORDS.won : WORDS.lost); this.why.textContent = `${text(name)} · ${text(won ? WORDS.wonLead : WORDS.lostLead)}${result ? ` · ${text(WORDS.time)} ${clock(result.seconds)}` : ''}`;
    for (const s of SEATS) { const e = this.entries[s]!, row = result?.rows.find((r) => r.seat === s); e.el.hidden = !row; if (!row) continue; e.name.textContent = row.name; e.name.style.color = CREW[s]; e.deeds.textContent = this.deeds(row); }
    this.again.disabled = !here || ready; this.change.hidden = !client.owner;
    const word = session.broken ? COMMON.broken : !here ? WORDS.alone : ready ? WORDS.soon : called ? WORDS.called : null; this.note.textContent = word ? text(word) : '';
  }
  private deeds({ lifts, reacts }: Row): string { const { text } = this.shell; return [lifts && `${lifts} ${text(WORDS.lifts)}`, reacts && `${reacts} ${text(WORDS.reacts)}`].filter(Boolean).join(' · '); }
  /** Emeğin payı, tek fırça çizgisi olarak uzar. */
  private fill(e: Entry, { seat, dealt }: Row, k: number): void {
    const share = Math.round(dealt * k * 100); if (share === e.drawn) return; e.drawn = share; e.share.textContent = `${this.shell.model.settings.lang === 'tr' ? `%${share}` : `${share}%`} ${this.shell.text(WORDS.dealt)}`;
    const c = e.bar.clear(), mid = BAR_H / 2; pen.line(4, mid, BAR_W - 4, mid, 1.4, 3, 0.8); pen.ink(c, CHALK, 0.4); if (share > 0) { pen.line(4, mid, 4 + (BAR_W - 8) * dealt * k, mid - 0.5, 7, seat + 5, 1.2); pen.ink(c, CREW[seat]); }
  }
}
