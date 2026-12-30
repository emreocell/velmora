/** Dövüşün ortasındaki sözler: sayım, düşme ve kaldırma, ortak tepkime, izleme, kopma ve fare ipucu. */
import type { ReactionId } from '../../combat/balance';
import { WORDS as COMMON } from '../../duel/ui/text';
import { guardianName } from '../../game/foe';
import type { Panel, Shell } from '../../ui';
import { ELEMENT_COLOR, Written, h } from '../../ui/ink';
import type { Element } from '../../contracts';
import { ELEMENT_NAMES } from '../../ui/metin';
import type { Seat } from '../protocol';
import { CREW, type Front } from './front';
import { WORDS } from './text';

/** Son saniyeler tek tek yazılır; ötekiler bu kadar kalır, sn. */
const COUNTED = 3, BEGIN_SECONDS = 0.9, BLEND_SECONDS = 2.6, RISEN_SECONDS = 1.6;

export class Words implements Panel {
  private readonly el: HTMLElement; private readonly call: Written; private readonly under: Written; private readonly blend: Written; private readonly hint: Written;
  private said = ''; private begun = 0; private blended = 0; private risen = 0;

  constructor(private readonly shell: Shell, private readonly front: Front) {
    this.el = h('div', 'score coop', '', shell.root); this.el.hidden = true; const line = (name: string, text = ''): Written => new Written(h('p', name, text, this.el));
    this.call = new Written(h('h1', 'display chalky call', '', this.el), 0.22, 0.2); this.call.el.setAttribute('role', 'status'); this.under = line('under'); this.under.el.setAttribute('role', 'status'); this.blend = line('blend display'); this.hint = line('hint', shell.text(COMMON.grip));
  }
  layout(): void {}
  begin(): void { this.begun = BEGIN_SECONDS; }
  rose(): void { this.risen = RISEN_SECONDS; }
  /** İki arkadaşın elementi koruyucuda buluştu. */
  joint(id: ReactionId, first: Seat, second: Seat): void {
    const { shell: { text }, front: { session: { client } }, blend: { el } } = this, [a, b] = id.split('-') as [Element, Element]; el.replaceChildren();
    const word = (said: string, color?: string): void => { const s = h('span', '', said, el); if (color) s.style.color = color; };
    word(text(ELEMENT_NAMES[a]), ELEMENT_COLOR[a]); word(' + '); word(text(ELEMENT_NAMES[b]), ELEMENT_COLOR[b]); const who = h('small', '', '', el);
    for (const [i, s] of [first, second].entries()) { if (i) h('span', '', ' · ', who); h('span', '', client.crew[s]?.name ?? '', who).style.color = CREW[s]; }
    this.blended = BLEND_SECONDS; this.blend.restart();
  }

  update(dt: number): void {
    const { front: { session, bout }, shell: { model } } = this, on = model.screen === 'play' && !!bout; if (this.el.hidden === on) this.el.hidden = !on; if (!on) { this.said = ''; this.call.restart(); return; }
    this.begun = Math.max(0, this.begun - dt); this.blended = Math.max(0, this.blended - dt); this.risen = Math.max(0, this.risen - dt);
    const { phase } = session.client; this.speak(phase); this.call.update(dt); this.under.update(dt); this.blend.shown = this.blended > 0; this.blend.update(dt);
    this.hint.shown = session.client.playing && !model.touch && document.pointerLockElement === null && this.call.p === 0; this.hint.update(dt);
  }
  private speak(phase: string): void {
    const { front: { session, watching }, shell: { text } } = this, { client } = session, { left, stand, stands, seat, crew } = client; let big = '', small = '';
    if (session.broken) small = text(COMMON.broken);
    else if (phase === 'count') { if (left <= COUNTED) big = String(Math.max(1, Math.ceil(left))); small = `${text(guardianName(client.kind)!)} ${text(WORDS.wakes)}`; }
    else if (phase === 'won' || phase === 'lost') big = text(phase === 'won' ? WORDS.won : WORDS.lost);
    else if (stand === 'down') { const by = stands[seat]!.by; small = by === -1 ? `${text(WORDS.fell)} (${Math.ceil(client.remain(seat))})` : `${text(WORDS.lifter)}: ${crew[by]?.name ?? ''}`; }
    else if (stand === 'out') small = `${text(WORDS.out)}${watching === -1 ? '' : `. ${text(WORDS.seen)}: ${crew[watching]?.name ?? ''} (${text(WORDS.next)})`}`;
    else if (this.begun > 0) big = text(COMMON.begin); else if (this.risen > 0) small = text(WORDS.risen);
    const said = `${big}|${phase}`; if (big && said !== this.said) { this.said = said; this.call.el.textContent = big; this.call.el.classList.toggle('short', big.length < 3); this.call.restart(); } if (!big) this.said = '';
    if (small && this.under.el.textContent !== small) this.under.el.textContent = small;
    this.call.shown = big !== ''; this.under.shown = small !== '';
  }
}
