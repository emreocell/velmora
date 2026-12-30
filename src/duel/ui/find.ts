/** Rakip aranırken: geçen süre, robotla ısınma, vazgeçme. Rakibin duracağı yerde tebeşir çemberi döner; rakip bulununca kapanır. */
import type { PerspectiveCamera } from 'three';
import type { Localized } from '../../contracts';
import type { Panel, Shell, View } from '../../ui';
import { SIGNS, glyph } from '../../ui/glyphs';
import { CHALK, Sheet, TAU, approach, h, hash, label, mote, pen, smooth } from '../../ui/ink';
import { Page } from '../../ui/page';
import { sideWash } from '../../ui/pause';
import { project } from '../../ui/project';
import { rivalSpot } from '../showcase';
import { DUEL, GOLD, edgeOf, type Front } from './front';
import { SALON, huntTrouble } from './salonText';
import { WORDS } from './text';

const WASH = 0.38;
/** Çemberin boyu, px; yerden yüksekliği, m. Yıldızın dönüşü, sn. Rakip bulununca kapanış, sn. */
const RING = 260, RING_NARROW = 190, OVER = 1.15, TURN = 9, CLOSE = 0.6, SPARKS = 22;
export const elapsed = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds) % 60).padStart(2, '0')}`;

export class FindScreen extends Page {
  private readonly back = new Sheet(this.el, 'wash'); private readonly ring = new Sheet(this.el, 'seek');
  private readonly column: HTMLElement; private readonly title: HTMLElement; private readonly lead: HTMLElement; private readonly note: HTMLElement;
  private readonly warm: HTMLButtonElement; private readonly retry: HTMLButtonElement; private readonly cancel: HTMLButtonElement;
  private stamp = ''; private closed = 0; private size = RING; private drawn = '';

  constructor(shell: Shell, private readonly front: Front) {
    super(shell, DUEL.find); this.el.classList.add('hall'); const { text } = shell, column = this.column = h('div', 'column', '', this.el), { meet } = front;
    this.title = this.write(h('h1', 'display chalky', '', column), 0.03); this.lead = this.write(h('p', 'say', '', column), 0.12); this.lead.setAttribute('role', 'status');
    const menu = h('nav', 'menu', '', column), button = (key: string, label: string, act: () => void, delay: number, look = ''): HTMLButtonElement => { const b = this.write(h('button', look, label, menu), delay); b.dataset.key = key; b.onclick = act; return b; };
    this.retry = button('retry', text(SALON.retry), () => meet.find(), 0.2, 'display large'); this.warm = button('warm', text(SALON.warm), () => meet.hunt.warm(), 0.2, 'display large');
    this.cancel = button('cancel', '', () => meet.back(), 0.28); this.note = h('p', 'note', text(SALON.usual), column); this.write(this.note, 0.36);
  }
  protected compose(v: View): void { if (this.back.fit(v.w, v.h)) sideWash(this.back, v, WASH); this.size = v.narrow ? RING_NARROW : RING * v.k; this.drawn = ''; }
  protected override opened(): void { this.stamp = ''; this.closed = 0; }
  protected override tick(dt: number, v: View): void {
    const { front: { meet: { hunt, salon }, session }, shell: { text } } = this, { state, trouble } = hunt, found = state === 'called' || state === 'going', stamp = `${state}${trouble}${hunt.foe}${hunt.settling}${session.stage}${salon.view.status}`;
    if (stamp !== this.stamp) {
      this.stamp = stamp; const idle = state === 'off';
      this.title.textContent = found ? hunt.foe || text(WORDS.someone) : text(idle ? SALON.stopped : SALON.seeking);
      this.lead.textContent = text(this.line(found, idle)); this.lead.classList.toggle('warn', idle && trouble !== null);
      this.retry.hidden = !idle; this.warm.hidden = idle || found; this.warm.disabled = hunt.settling; this.cancel.textContent = text(idle ? SALON.back : SALON.cancel); this.note.hidden = idle;
    }
    this.front.clear(edgeOf(this.column, v) / v.w);
    this.closed = approach(this.closed, found ? 1 : 0, dt, CLOSE); this.seal(v, state !== 'off');
  }
  private line(found: boolean, idle: boolean): Localized {
    const { hunt, salon } = this.front.meet, { stage } = this.front.session;
    if (idle) return hunt.trouble ? huntTrouble(hunt.trouble) : SALON.gone;
    if (found) return stage === 'ev-yok' ? SALON.ownerShort : stage ? SALON.linking : SALON.foundOne;
    return salon.view.status !== 'on' ? SALON.offline : hunt.settling ? SALON.warming : SALON.seekingLead;
  }

  /** Çember rakibin duracağı yerdedir; dar ekranda yazının üstünde. */
  private seal(v: View, on: boolean): void {
    const { ring, front: { bout, meet: { hunt } }, shell: { ctx, model: { settings } }, size, closed } = this; ring.el.hidden = !on || !bout; if (!on || !bout) return;
    if (ring.fit(size, size)) this.drawn = '';
    if (v.narrow) ring.el.style.transform = `translate(${(v.w - size) / 2}px, ${v.h * 0.07}px)`;
    else { const spot = rivalSpot(bout), p = project(ctx.camera as PerspectiveCamera, v, spot.x, bout.player.position.y + OVER, spot.z); ring.el.style.transform = `translate(${(p.x - size / 2).toFixed(1)}px, ${(p.y - size / 2).toFixed(1)}px)`; }
    const said = elapsed(hunt.seconds), still = settings.reducedMotion; if (still) { const now = `${said}${closed}`; if (now === this.drawn) return; this.drawn = now; }
    const c = ring.clear(), mid = size / 2, r = size * 0.4, turn = still ? 0 : (this.age / TURN) * TAU, gap = 0.9 * (1 - smooth(closed));
    pen.arc(mid, mid, r, r, turn + gap, turn + TAU + (closed === 1 ? 0.1 : 0), 3.4, 3, 1.6); pen.ink(c, closed > 0.5 ? GOLD : CHALK);
    pen.arc(mid, mid, r * 0.86, r * 0.86, -turn * 0.6, -turn * 0.6 + TAU * 0.62, 1.4, 8, 1.2); pen.ink(c, CHALK, 0.55);
    const head = turn + gap * 0.5, x = mid + Math.cos(head) * r, y = mid + Math.sin(head) * r; pen.glyph(glyph(SIGNS.star), x, y, size * 0.13, 2.6); pen.ink(c, GOLD);
    if (!still && closed < 1) { c.beginPath(); for (let i = 0; i < SPARKS; i++) { const q = (this.age * 0.7 + hash(i)) % 1; mote(c, x, y, q, i * 5); } c.fillStyle = GOLD; c.globalAlpha = 0.7; c.fill(); c.globalAlpha = 1; }
    label(c, said, mid, mid, `700 ${Math.round(size * 0.15)}px "Alegreya Sans"`);
  }
}

/** Isınma sürerken üstteki tek satır: süre; rakip bulununca maça geçiş sayımı. */
export class SeekPanel implements Panel {
  private readonly el: HTMLElement; private readonly text: HTMLElement; private said = '';
  constructor(private readonly shell: Shell, private readonly front: Front) { this.el = h('div', 'seeking', '', shell.root); this.text = h('p', '', '', this.el); this.el.setAttribute('role', 'status'); this.el.hidden = true; }
  layout(): void { this.said = ''; }
  update(): void {
    const { front: { session, bout, meet: { hunt } }, shell: { text } } = this, on = session.practice && !hunt.settling && bout !== null && (hunt.state === 'wait' || hunt.state === 'called'); if (this.el.hidden === on) this.el.hidden = !on; if (!on) return;
    const called = hunt.state === 'called', said = called ? `${text(SALON.foundOne)}: ${hunt.foe || text(WORDS.someone)} · ${Math.ceil(hunt.left)}` : `${text(SALON.seeking)} · ${elapsed(hunt.seconds)}`;
    if (said !== this.said) { this.said = said; this.text.textContent = said; this.el.classList.toggle('called', called); }
  }
}
