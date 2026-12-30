/** Dövüşün üstündeki sözler: tur yıldızları ve süre, geri sayım, tur sonucu, kaçınma, kopma ve fare ipucu. */
import type { PerspectiveCamera } from 'three';
import type { Localized } from '../../contracts';
import type { Panel, Shell, View } from '../../ui';
import { Sheet, Written, h, label, pen } from '../../ui/ink';
import { project } from '../../ui/project';
import { other, type Seat } from '../rules';
import { roundSeconds } from '../terms';
import { GOLD, tally, type Front } from './front';
import { WORDS, tookRound } from './text';

const W = 620, H = 46, STAR = 25, STARS_AT = 62, /** Adın son yıldızdan uzaklığı. */ NAMES_OFF = 29, TIME = '700 30px "Alegreya Sans"', NAME = '500 26px "Grenze Gotisch"';
/** Son saniyeler altın yazılır. */
const LATE = 10;
/** "Başla!" ekranda kalır; kaçınma sözü bu kadar yaşar, sn. */
const BEGIN_SECONDS = 0.9, SLIP_SECONDS = 1, SLIP_RISE = 34, SLIP_OVER = 1.95;
const clock = (left: number): string => { const s = Math.max(0, Math.ceil(left)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export class Score implements Panel {
  private readonly el: HTMLElement; private readonly sheet: Sheet; private readonly call: Written; private readonly under: Written; private readonly hint: Written;
  private readonly slips: { el: HTMLElement; age: number }[];
  private stamp = ''; private said = ''; private begun = 0; private k = 1; /** Tur bitince ve kopup dönünce durduğu yerde kalır, sn. */ private left = 0; private round = 0;
  /** Hazırlanmış sözler: her karede yeni nesne üretilmez. */ private took: { name: string; word: Localized } = { name: '', word: tookRound('') };

  constructor(private readonly shell: Shell, private readonly front: Front) {
    this.el = h('div', 'score', '', shell.root); this.el.hidden = true; this.sheet = new Sheet(this.el, 'tally');
    this.call = new Written(h('h1', 'display chalky call', '', this.el), 0.22, 0.2); this.under = new Written(h('p', 'under', '', this.el)); this.hint = new Written(h('p', 'hint', shell.text(WORDS.grip), this.el));
    this.slips = [WORDS.iDodged, WORDS.dodged].map((w) => { const el = h('p', 'slip', shell.text(w), this.el); el.hidden = true; return { el, age: SLIP_SECONDS }; });
    this.call.el.setAttribute('role', 'status');
  }
  /** `seat` kaçınan. */
  slip(seat: Seat): void { this.slips[seat === this.front.session.client.seat ? 0 : 1]!.age = 0; }
  begin(): void { this.begun = BEGIN_SECONDS; }

  layout(v: View): void { this.k = Math.min(v.k, v.w / (W + 24)); this.sheet.fit(W * this.k, H * this.k); this.stamp = ''; }

  update(dt: number, v: View): void {
    const { front: { session, bout }, shell: { model } } = this, { client } = session, { view } = client, on = model.screen === 'play' && bout !== null; if (view.phase === 'count' && view.round !== this.round) { this.round = view.round; this.left = roundSeconds(client.terms); } else if (view.phase === 'fight') this.left = client.left; else if (view.phase === 'done') this.round = 0;
    this.el.hidden = !on; if (!on) { this.said = ''; this.call.restart(); return; }
    this.begun = Math.max(0, this.begun - dt); const { left } = this, stamp = `${view.wins.join()}${Math.ceil(left)}${client.rival?.name}${client.terms.wins}`;
    if (stamp !== this.stamp) { this.stamp = stamp; this.draw(left); }
    this.speak(dt); this.hint.shown = view.phase !== 'done' && !model.touch && document.pointerLockElement === null && this.call.p === 0; this.hint.update(dt);
    const camera = this.shell.ctx.camera as PerspectiveCamera; this.slips.forEach((s, i) => this.float(s, dt, camera, v, i === 0 ? bout.player.position : bout.foe.position));
  }

  private draw(left: number): void {
    const { front: { session: { client } }, sheet, k } = this, { view, seat } = client, c = sheet.clear(), mid = W / 2, y = H / 2, { wins } = client.terms, names = STARS_AT + (wins - 1) * STAR * 1.25 + NAMES_OFF; c.save(); c.scale(k, k);
    label(c, clock(left), mid, y + 1, TIME); if (left > 0 && left <= LATE) { pen.line(mid - 26, y + 18, mid + 26, y + 17, 2.4, 3); pen.ink(c, GOLD); }
    tally(c, mid - STARS_AT, y, STAR, view.wins[seat], wins, -1); tally(c, mid + STARS_AT, y, STAR, view.wins[other(seat)], wins, 1);
    label(c, client.name, mid - names, y, NAME, 'right'); label(c, client.rival?.name ?? '', mid + names, y, NAME, 'left'); c.restore();
  }
  /** Ortadaki büyük söz ve altındaki açıklama; söz değişince baştan yazılır. */
  private speak(dt: number): void {
    const { front: { session }, shell: { text } } = this, { client } = session, { view, seat } = client; let big = '', small = '', shown = true;
    if (session.broken) small = text(WORDS.broken);
    else if (view.phase === 'pause') small = `${text(WORDS.gone)} (${Math.ceil(client.left)})`;
    else if (view.phase === 'count') { big = String(Math.max(1, Math.ceil(client.left))); small = session.restored ? text(WORDS.restored) : `${text(WORDS.round)} ${view.round}`; }
    else if (view.phase === 'fight' && this.begun > 0) big = text(WORDS.begin);
    else if (view.phase === 'rest' || view.phase === 'done') { big = text(view.last === null ? WORDS.even : view.last === seat ? WORDS.mine : this.taker()); if (view.hp[0] > 0 && view.hp[1] > 0 && view.end !== 'left') small = text(WORDS.timeUp); }
    else shown = false;
    const said = `${big}|${view.phase}`; if (shown && said !== this.said) { this.said = said; this.call.el.textContent = big; this.call.el.classList.toggle('short', big.length < 3); this.call.restart(); } if (!shown) this.said = '';
    if (small && this.under.el.textContent !== small) this.under.el.textContent = small;
    this.call.shown = shown && big !== ''; this.under.shown = small !== ''; this.call.update(dt); this.under.update(dt);
  }
  private taker(): Localized { const name = this.front.session.client.rival?.name ?? ''; if (name !== this.took.name) this.took = { name, word: tookRound(name) }; return this.took.word; }
  private float(s: Score['slips'][number], dt: number, camera: PerspectiveCamera, v: View, at: { x: number; y: number; z: number }): void {
    if (s.age >= SLIP_SECONDS) { if (!s.el.hidden) s.el.hidden = true; return; }
    s.age += dt; const t = Math.min(1, s.age / SLIP_SECONDS), p = project(camera, v, at.x, at.y + SLIP_OVER, at.z); s.el.hidden = p.far === 0; if (p.far === 0) return;
    s.el.style.transform = `translate(${p.x.toFixed(1)}px, ${(p.y - SLIP_RISE * (1 - (1 - t) ** 2)).toFixed(1)}px) translate(-50%, -100%)`; s.el.style.opacity = Math.min(1, (1 - t) * 3).toFixed(2);
  }
}
