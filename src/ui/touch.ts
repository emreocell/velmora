/** Dokunmatik: solda gezinme çemberi, sağda büyü yayı, boş yerde bakış. Can mührüne dokununca silah değişir. */
import type { Panel, Shell, TouchButton, View } from '.';
import { PATH_SIGNS, SIGNS, glyph } from './glyphs';
import { CHALK, Sheet, dab, h, pen } from './ink';
import { TEXT } from './metin';

const REACH = 48, SIZE = 156, HOME_X = 86, HOME_Y = 98, KNOB = 17, SIGN = 44;

/** Sol üstteki işaretler. */
export type Corner = 'map' | 'gear' | 'pause' | 'steed';
const CORNERS: readonly Corner[] = ['map', 'gear', 'pause', 'steed'];

export class Touch implements Panel {
  private readonly el: HTMLElement; private readonly stick: Sheet;
  private view!: View; private x = 0; private y = 0; private homeX = HOME_X; private homeY = 0; private homeRest = 0;
  private stickId = -1; private lookId = -1; private lookX = 0; private lookY = 0;
  private readonly held = new Map<number, TouchButton>();

  /** `prompted`: alt satır şu an basılabilir mi. */
  constructor(private readonly shell: Shell, private readonly hit: (x: number, y: number) => TouchButton | null, private readonly prompted: () => boolean, corners = CORNERS) {
    const { root, text } = shell;
    this.el = h('div', 'touch-layer', '', root);
    this.stick = new Sheet(this.el, 'stick'); this.stick.fit(SIZE, SIZE);
    const signs = h('div', 'signs', '', this.el);
    for (const [id, sign, name, act] of [['map', SIGNS.map, TEXT.map, () => shell.go('map')], ['gear', SIGNS.bag, TEXT.gear, () => shell.go('gear')], ['pause', SIGNS.pause, TEXT.paused, () => shell.go('pause')], ['steed', PATH_SIGNS.steed, TEXT.steed, () => shell.model.steed?.call()]] as const) {
      if (!corners.includes(id)) continue;
      const b = h('button', '', '', signs), sheet = new Sheet(b, ''); b.setAttribute('aria-label', text(name));
      sheet.fit(SIGN, SIGN); pen.glyph(glyph(sign), SIGN / 2, SIGN / 2, 24, 2.4); pen.ink(sheet.clear());
      b.onpointerdown = (e) => e.stopPropagation(); b.onclick = act;
    }
    this.el.addEventListener('pointerdown', this.down);
    this.el.addEventListener('pointermove', this.moveTo);
    this.el.addEventListener('pointerup', this.up); this.el.addEventListener('pointercancel', this.up);
  }

  layout(v: View): void { this.view = v; this.homeRest = v.h - HOME_Y; if (this.stickId < 0) this.place(HOME_X, this.homeRest); this.draw(); }
  update(): void {
    const { model } = this.shell, hidden = !model.touch || model.screen !== 'play' || model.quiet || !!model.award?.live || (!!model.scene && model.scene.kind !== 'match' && model.scene.kind !== 'lamp') || (!!model.talk && !model.talk.murmur);
    if (hidden === this.el.hidden) return;
    this.el.hidden = hidden;
    if (hidden) this.release();
  }
  /** Katman kapanırken basılı parmak takılı kalmasın. */
  private release(): void {
    const { actions } = this.shell.model;
    for (const b of this.held.values()) actions.press(b, false);
    this.held.clear(); this.lookId = -1;
    if (this.stickId >= 0) this.rest();
  }
  private rest(): void { this.stickId = -1; this.x = this.y = 0; this.place(HOME_X, this.homeRest); this.draw(); this.shell.model.actions.move(0, 0); }

  private place(x: number, y: number): void { this.homeX = x; this.homeY = y; this.stick.el.style.transform = `translate(${x - SIZE / 2}px, ${y - SIZE / 2}px)`; }
  private local(e: PointerEvent): [number, number] { const r = this.shell.root.getBoundingClientRect(), k = r.width / this.shell.root.clientWidth; return [(e.clientX - r.left) / k, (e.clientY - r.top) / k]; }
  private button(x: number, y: number): TouchButton | null {
    const { root } = this.shell, over = (selector: string): [number, number, boolean] => {
      const el = root.querySelector<HTMLElement>(selector)!, a = root.getBoundingClientRect(), b = el.getBoundingClientRect(), k = a.width / root.clientWidth, dx = x - (b.left - a.left) / k, dy = y - (b.top - a.top) / k;
      return [dx, dy, dx > 0 && dy > 0 && dx < el.offsetWidth && dy < el.offsetHeight];
    };
    if (this.prompted() && over('.cue')[2]) return 'interact';
    if (over('.vital')[2]) return 'swap';
    const [dx, dy, inside] = over('.spells');
    return inside ? this.hit(dx, dy) : null;
  }

  private readonly down = (e: PointerEvent): void => {
    const [x, y] = this.local(e), b = this.button(x, y);
    this.el.setPointerCapture(e.pointerId);
    if (b) { this.held.set(e.pointerId, b); this.shell.model.actions.press(b, true); }
    else if (x < this.view.w * 0.45 && y > this.view.h * 0.5 && this.stickId < 0) { this.stickId = e.pointerId; this.place(x, y); this.draw(); }
    else if (this.lookId < 0) { this.lookId = e.pointerId; this.lookX = x; this.lookY = y; }
  };
  private readonly moveTo = (e: PointerEvent): void => {
    const [x, y] = this.local(e);
    if (e.pointerId === this.stickId) {
      const dx = x - this.homeX, dy = y - this.homeY, d = Math.max(REACH, Math.hypot(dx, dy));
      this.x = dx / d; this.y = dy / d; this.draw(); this.shell.model.actions.move(this.x, this.y);
    } else if (e.pointerId === this.lookId) { this.shell.model.actions.look(x - this.lookX, y - this.lookY); this.lookX = x; this.lookY = y; }
  };
  private readonly up = (e: PointerEvent): void => {
    const b = this.held.get(e.pointerId);
    if (b) { this.held.delete(e.pointerId); this.shell.model.actions.press(b, false); }
    if (e.pointerId === this.stickId) this.rest();
    if (e.pointerId === this.lookId) this.lookId = -1;
  };

  private draw(): void {
    const c = this.stick.clear(), m = SIZE / 2, x = m + this.x * REACH, y = m + this.y * REACH, idle = this.stickId < 0;
    dab(c, x, y, KNOB + 4, 1, 2);
    pen.circle(m, m, REACH + 10, 1.8, 5);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; pen.line(m + Math.cos(a) * (REACH + 4), m + Math.sin(a) * (REACH + 4), m + Math.cos(a) * (REACH + 17), m + Math.sin(a) * (REACH + 17), 1.8, i, 0); }
    pen.circle(x, y, KNOB, 2.2, 8); pen.circle(x, y, KNOB - 5, 1.3, 9); pen.ink(c, CHALK, idle ? 0.8 : 1);
  }
}
