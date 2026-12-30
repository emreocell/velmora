/** Yoldaşların başındaki ad ve can çizgisi. Ekran dışında kalan, kenarda yönüyle durur; düşenin süresi ve kaldırılışı burada okunur. */
import { Vector3, type PerspectiveCamera } from 'three';
import type { Panel, Shell, View } from '../../ui';
import { CHALK, Sheet, h, pen } from '../../ui/ink';
import { part, project, type Box } from '../../ui/project';
import { SEATS, type Seat } from '../protocol';
import { CREW, type Front } from './front';
import { WORDS } from './text';

const BAR_W = 96, BAR_H = 12, RING = 58, ARROW = 40, START = -Math.PI / 2;
/** Başın üstü, m; kenar halkasının ekrandan payı. */
const OVER = 2.15, EDGE = { x: 0.43, y: 0.3 }, /** Kenardaki ad koruyucunun can çubuğuna çıkmaz, px. */ TOP = { wide: 130, narrow: 214 }, /** Ekranın dışı sayılan pay, px. */ OUT = 24, STEPS = 48;

interface Mark { el: HTMLElement; name: HTMLElement; bar: Sheet; ring: Sheet; arrow: Sheet; state: HTMLElement; box: Box; stamp: string; turn: number; wide: number }

export class MateMarks implements Panel {
  private readonly el: HTMLElement; private readonly marks: Mark[]; private readonly boxes: Box[];
  private readonly at = new Vector3();

  constructor(private readonly shell: Shell, private readonly front: Front) {
    this.el = h('div', 'mates', '', shell.root); this.el.hidden = true;
    this.marks = SEATS.map((s) => {
      const el = h('div', 'mate', '', this.el), arrow = new Sheet(el, 'arrow'), ring = new Sheet(el, 'ring'), name = h('h3', 'display', '', el), bar = new Sheet(el, 'life'), state = h('p', '', '', el); name.style.color = CREW[s];
      arrow.fit(ARROW, ARROW); ring.fit(RING, RING); bar.fit(BAR_W, BAR_H); el.hidden = true; return { el, name, bar, ring, arrow, state, box: { x: 0, y: 0, w: 0, h: 0, push: 0, on: false }, stamp: '', turn: NaN, wide: 0 };
    });
    this.boxes = this.marks.map((m) => m.box);
  }
  layout(): void { for (const m of this.marks) { m.wide = 0; m.stamp = ''; m.turn = NaN; } }

  update(_dt: number, v: View): void {
    const { front: { session: { client }, bout, watching }, shell: { model } } = this, on = model.screen === 'play' && !!bout && !bout.meeting; if (this.el.hidden === on) this.el.hidden = !on; if (!on) return;
    for (const s of SEATS) { const mark = this.marks[s]!, there = s !== client.seat && client.crew[s] !== null && s !== watching; if (mark.el.hidden === there) mark.el.hidden = !there; mark.box.on = there; if (there) this.show(mark, s, v); }
    part(this.boxes);
    for (const m of this.marks) if (m.box.on) m.el.style.transform = `translate(${m.box.x.toFixed(1)}px, ${(m.box.y - m.box.push).toFixed(1)}px) translate(-50%, -100%)`;
  }

  private show(m: Mark, s: Seat, v: View): void {
    const { front: { session: { client }, bout }, shell: { text, ctx } } = this, member = client.crew[s]!, stand = client.stands[s]?.s ?? 'up', { puppet } = bout!.mates.at(s), down = stand === 'down';
    const life = Math.round((puppet.hp / puppet.maxHp) * STEPS), lifted = Math.round(client.raised(s) * STEPS), left = Math.ceil(client.remain(s)), stamp = `${member.name}${member.here}${stand}${down ? `${left}.${lifted}` : life}`;
    if (stamp !== m.stamp) {
      m.stamp = stamp; m.wide = 0; m.name.textContent = member.name; m.el.classList.toggle('down', down); m.el.classList.toggle('faint', stand === 'out' || !member.here);
      m.state.textContent = !member.here ? text(WORDS.away) : down ? text(WORDS.down) : stand === 'out' ? text(WORDS.watching) : ''; m.bar.el.hidden = stand !== 'up' || !member.here; m.ring.el.hidden = !down;
      if (down) this.count(m.ring, left, lifted / STEPS, s); else if (stand === 'up') this.life(m.bar, life / STEPS, s);
    }
    const camera = ctx.camera as PerspectiveCamera, { position: p } = puppet, seen = project(camera, v, p.x, p.y + (down ? OVER * 0.55 : OVER), p.z), { box } = m;
    if (!m.wide) { m.wide = m.el.offsetWidth; box.w = m.wide; box.h = m.el.offsetHeight; }
    const out = seen.far === 0 || seen.x < OUT || seen.x > v.w - OUT || seen.y < OUT || seen.y > v.h - OUT; if (m.arrow.el.hidden === out) { m.arrow.el.hidden = !out; m.wide = 0; }
    if (!out) { box.x = seen.x; box.y = seen.y; m.turn = NaN; return; }
    // Kenarda, kuşbakışı yönüyle: önü yukarı, arkası aşağı.
    const at = this.at.copy(p).applyMatrix4(camera.matrixWorldInverse), a = Math.atan2(at.x, -at.z); box.x = v.w * (0.5 + Math.sin(a) * EDGE.x); box.y = Math.max((v.narrow ? TOP.narrow : TOP.wide * v.k) + box.h, v.h * (0.5 - Math.cos(a) * EDGE.y) + box.h / 2);
    const turn = Math.round(a * 24) / 24; if (turn !== m.turn) { m.turn = turn; this.arrow(m.arrow, turn, s); }
  }
  private life(sheet: Sheet, k: number, s: Seat): void { const c = sheet.clear(), mid = BAR_H / 2; pen.line(3, mid, BAR_W - 3, mid, 1.5, 4, 0.7); pen.ink(c, CHALK, 0.55); if (k > 0) { pen.line(3, mid, 3 + (BAR_W - 6) * k, mid, 5, s + 3, 0.8); pen.ink(c, CREW[s]); } }
  /** Kalan süre ortada; kaldırıldıkça çember kapanır. */
  private count(sheet: Sheet, left: number, lifted: number, s: Seat): void {
    const c = sheet.clear(), m = RING / 2, r = RING * 0.38; pen.arc(m, m, r, r, START, START + Math.PI * 2, 1.5, 3, 0.6); pen.ink(c, CHALK, 0.6);
    if (lifted > 0.02) { pen.arc(m, m, r, r, START, START + Math.PI * 2 * lifted, 5, s + 2, 0.8); pen.ink(c, CREW[s]); }
    c.font = '700 24px "Alegreya Sans"'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = CHALK; c.fillText(String(left), m, m + 2);
  }
  private arrow(sheet: Sheet, a: number, s: Seat): void {
    const c = sheet.clear(), m = ARROW / 2, dx = Math.sin(a), dy = -Math.cos(a), tx = m + dx * 15, ty = m + dy * 15; for (const side of [-1, 1]) pen.line(tx, ty, tx - dx * 13 + dy * side * 9, ty - dy * 13 - dx * side * 9, 4.5, s + side + 2, 0.8); pen.ink(c, CREW[s]);
  }
}
