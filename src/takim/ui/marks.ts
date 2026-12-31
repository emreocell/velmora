/** Başların üstündeki ad ve can. Dostunki hep görünür, ekran dışındaysa kenarda yönüyle durur; rakibinki yalnız beden gerçekten görülüyorsa yazılır. */
import { Vector3, type PerspectiveCamera } from 'three';
import { wallsOf } from '../../duel/arena/walls';
import { HEALTH } from '../../duel/balance';
import type { Triple } from '../../duel/protocol';
import type { Panel, Shell, View } from '../../ui';
import { CHALK, Sheet, h, pen } from '../../ui/ink';
import { part, project, type Box } from '../../ui/project';
import type { Figure } from '../bodies';
import { MOST } from '../protocol';
import { sideOf, type Side } from '../rules';
import { TEAM_COLOR, nameOf, type Front } from './front';
import { inSeconds, WORDS } from './text';

const BAR_W = 88, BAR_H = 11, ARROW = 36, STEPS = 44;
/** Başın üstü ve yerde yatanınki, m; kenar halkasının ekrandan payı; adın skor levhasına çıkmadığı üst sınır ve ekranın dışı sayılan pay, px. */
const OVER = 2.12, LYING = 1.1, EDGE = { x: 0.43, y: 0.3 }, TOP = { wide: 190, narrow: 300 }, OUT = 24;

interface Mark { el: HTMLElement; name: HTMLElement; bar: Sheet; arrow: Sheet; state: HTMLElement; box: Box; stamp: string; turn: number; wide: number }

export class Marks implements Panel {
  private readonly el: HTMLElement; private readonly marks: Mark[]; private readonly boxes: Box[]; private readonly at = new Vector3(); private readonly eye: Triple = [0, 0, 0]; private readonly foot: Triple = [0, 0, 0];

  constructor(private readonly shell: Shell, private readonly front: Front) {
    this.el = h('div', 'mates', '', shell.root); this.el.hidden = true;
    this.marks = Array.from({ length: MOST - 1 }, () => { const el = h('div', 'mate', '', this.el), arrow = new Sheet(el, 'arrow'), name = h('h3', 'display', '', el), bar = new Sheet(el, 'life'), state = h('p', '', '', el); arrow.fit(ARROW, ARROW); bar.fit(BAR_W, BAR_H); el.hidden = true; return { el, name, bar, arrow, state, box: { x: 0, y: 0, w: 0, h: 0, push: 0, on: false }, stamp: '', turn: NaN, wide: 0 }; });
    this.boxes = this.marks.map((m) => m.box);
  }
  layout(): void { for (const m of this.marks) { m.wide = 0; m.stamp = ''; m.turn = NaN; } }

  update(_dt: number, v: View): void {
    const { front: { bout, session: { client } }, shell: { model } } = this, on = model.screen === 'play' && !!bout && !bout.meeting; if (this.el.hidden === on) this.el.hidden = !on; if (!on) return;
    this.marks.forEach((m, i) => { const f = bout.figures[i]!, there = f.seat >= 0 && !!client.crew[f.seat] && this.show(m, f, v); m.box.on = there; if (m.el.hidden === there) m.el.hidden = !there; }); part(this.boxes);
    for (const m of this.marks) if (m.box.on) m.el.style.transform = `translate(${m.box.x.toFixed(1)}px, ${(m.box.y - m.box.push).toFixed(1)}px) translate(-50%, -100%)`;
  }
  /** Yazılacaksa doğru döner. */
  private show(m: Mark, f: Figure, v: View): boolean {
    const { front: { session: { client } }, shell: { text, ctx } } = this, { seat, mate, puppet } = f, side = sideOf(seat), hp = client.hp(seat), down = hp <= 0; if (down && !mate) return false;
    const camera = ctx.camera as PerspectiveCamera, { position: p } = puppet, seen = project(camera, v, p.x, p.y + (down ? LYING : OVER), p.z), out = seen.far === 0 || seen.x < OUT || seen.x > v.w - OUT || seen.y < OUT || seen.y > v.h - OUT; if (!mate && (out || !this.sighted(camera, p))) return false;
    const life = Math.round((hp / HEALTH) * STEPS), left = Math.ceil(client.wait(seat)), stamp = `${client.crew[seat]!.name}${seat}${down ? `-${left}` : life}`;
    if (stamp !== m.stamp) { m.stamp = stamp; m.wide = 0; m.name.textContent = nameOf(client.crew[seat]!.name, seat, text); m.name.style.color = TEAM_COLOR[side]; m.el.classList.toggle('down', down); m.bar.el.hidden = down; m.state.textContent = down ? text(inSeconds(WORDS.back, left)) : ''; if (!down) this.life(m.bar, life / STEPS, side); }
    if (m.arrow.el.hidden === out) { m.arrow.el.hidden = !out; m.wide = 0; } const { box } = m; if (!m.wide && m.el.offsetWidth) { m.wide = m.el.offsetWidth; box.w = m.wide; box.h = m.el.offsetHeight; }
    if (!out) { box.x = seen.x; box.y = seen.y; m.turn = NaN; return true; }
    // Kenarda, kuşbakışı yönüyle: önü yukarı, arkası aşağı.
    const at = this.at.copy(p).applyMatrix4(camera.matrixWorldInverse), a = Math.atan2(at.x, -at.z); box.x = v.w * (0.5 + Math.sin(a) * EDGE.x); box.y = Math.max((v.narrow ? TOP.narrow : TOP.wide * v.k) + box.h, v.h * (0.5 - Math.cos(a) * EDGE.y) + box.h / 2);
    const turn = Math.round(a * 24) / 24; if (turn !== m.turn) { m.turn = turn; this.point(m.arrow, turn, side); } return true;
  }
  /** Duvarın ardındaki rakibin adı yerini ele vermesin. */
  private sighted(camera: PerspectiveCamera, p: Vector3): boolean { const { eye, foot, front } = this; eye[0] = camera.position.x; eye[1] = camera.position.y; eye[2] = camera.position.z; foot[0] = p.x; foot[1] = p.y; foot[2] = p.z; return wallsOf(front.session.client.plan.arena).sees(eye, foot); }
  private life(sheet: Sheet, k: number, side: Side): void { const c = sheet.clear(), mid = BAR_H / 2; pen.line(3, mid, BAR_W - 3, mid, 1.5, 4, 0.7); pen.ink(c, CHALK, 0.55); if (k > 0) { pen.line(3, mid, 3 + (BAR_W - 6) * k, mid, 5, side + 3, 0.8); pen.ink(c, TEAM_COLOR[side]); } }
  private point(sheet: Sheet, a: number, side: Side): void { const c = sheet.clear(), m = ARROW / 2, dx = Math.sin(a), dy = -Math.cos(a), tx = m + dx * 14, ty = m + dy * 14; for (const s of [-1, 1]) pen.line(tx, ty, tx - dx * 12 + dy * s * 8, ty - dy * 12 - dx * s * 8, 4, side + s + 2, 0.8); pen.ink(c, TEAM_COLOR[side]); }
}
