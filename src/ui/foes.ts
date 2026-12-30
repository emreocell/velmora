/** Düşmanların baş üstü çubukları: ince fırça hamlesi, solunda zayıf olduğu elementin mührü. Güçlü olanın çubuğu iri, adı üstünde, kalan zırhı altındaki altın çizgidedir. */
import type { Element } from '../contracts';
import type { FoeMark } from '../game/foes';
import { MOST } from '../game/foes';
import type { Panel, Shell, View } from '.';
import { glyph } from './glyphs';
import { CHALK, ELEMENTS, ELEMENT_COLOR, Sheet, approach, clamp01, dab, label, pen, type Drawing } from './ink';
import { part, project, type Box } from './project';
import { PAINTS, ground, stroke } from './stroke';

/** Küçükken de okunan sade element çizimleri. */
const WEAK: Record<Element, Drawing> = {
  fire: { path: 'M50 98 C14 94 12 62 36 44 C38 58 46 56 46 44 C44 28 50 14 62 2 C58 26 88 44 86 70 C84 88 70 98 50 98' },
  frost: { path: '', spin: 'M50 50 L50 4 M36 14 L50 27 L64 14', times: 6 },
  wind: { path: 'M4 38 L58 38 C82 38 80 8 60 10 C48 12 48 26 58 28 M10 58 L78 58 C100 58 98 88 78 86 C68 84 68 74 76 72' },
  storm: { path: 'M64 2 L26 54 L50 56 L34 98 L78 40 L52 38 L64 2' },
};
interface Form { w: number; h: number; x: number; y: number; long: number; thick: number; seal: number }
/** Sıradan ve güçlü: tuval, hamlenin yeri ve boyu, mührün boyu. */
const PLAIN: Form = { w: 128, h: 34, x: 30, y: 18, long: 78, thick: 7, seal: 15 }, ELITE: Form = { w: 216, h: 62, x: 38, y: 42, long: 146, thick: 11, seal: 21 };
const FONT = '600 24px "Grenze Gotisch"', NAME_Y = 15, ARMOUR = '#FFD45C';
const FADE = 0.22, FOLLOW = 0.3, LINGER = 0.45, DRAIN = 0.8, SHAKE = 0.26, SHAKE_PX = 4, SLIDE = 14;
/** Bu uzaklıkta tam boydur; ötesinde küçülür, sonra söner, m. */
const FULL = 11, SCALE = 1.1, LEAST = 0.62, FADE_FROM = 30, FADE_TO = 44, /** Kilitli olan az küçülür. */ LOCKED = 0.85, /** Ekranın üstündeki durum ve haritadan pay, piksel. */ EDGE = 8;

class Bar implements Box {
  readonly sheet: Sheet;
  id = ''; x = 0; y = 0; w = 0; h = 0; push = 0; on = false;
  private mark: FoeMark | null = null; private form = PLAIN; private alpha = 0; private lift = 0; private hp = 1; private armour = 1; private trail = 1; private last = 1; private lingers = 0; private shake = 0; private wx = 0; private wy = 0; private wz = 0; private drawn = NaN; private weak: Element | null = null; private name = ''; private style = ''; private opacity = '';

  constructor(parent: HTMLElement) { this.sheet = new Sheet(parent, 'foe'); this.sheet.el.hidden = true; }
  get idle(): boolean { return this.alpha === 0 && !this.mark; }
  get parting(): boolean { return !this.mark; }
  release(): void { this.mark = null; }

  take(mark: FoeMark, name: string): void {
    if (mark.id !== this.id) {
      this.id = mark.id; this.form = mark.elite ? ELITE : PLAIN; this.name = name; this.weak = mark.weak;
      this.hp = this.last = this.trail = mark.hp; this.armour = mark.armour; this.alpha = this.lift = this.shake = this.lingers = 0; this.drawn = NaN;
      this.sheet.fit(this.form.w, this.form.h);
    }
    this.mark = mark;
  }
  /** Yerini ve boyunu bulur; görünmüyorsa `on` düşer. */
  place(dt: number, shell: Shell, v: View): void {
    const { mark, form } = this;
    if (mark) { this.wx = mark.x; this.wy = mark.y; this.wz = mark.z; }
    const at = project(shell.ctx.camera, v, this.wx, this.wy, this.wz), far = at.far, near = Math.max(mark?.locked ? LOCKED : LEAST, Math.min(1, Math.sqrt(FULL / Math.max(1, far)))) * Math.max(1, v.k) * SCALE, dim = mark?.locked ? 1 : 1 - clamp01((far - FADE_FROM) / (FADE_TO - FADE_FROM));
    const inside = far > 0 && at.x > 0 && at.x < v.w && at.y > EDGE && at.y < v.h;
    this.alpha = approach(this.alpha, mark && inside && mark.clear ? dim : 0, dt, FADE);
    this.on = this.alpha > 0 && far > 0;
    this.w = form.w * near; this.h = form.h * near;
    this.x = Math.max(this.w / 2, Math.min(v.w - this.w / 2, at.x)); this.y = at.y;
  }
  /** Aralanmış yerine kayar, değiştiyse çizer. */
  show(dt: number, calm: boolean): void {
    const { el } = this.sheet, { mark } = this, hp = mark ? mark.hp : this.last;
    if (el.hidden === this.on) el.hidden = !this.on;
    if (!this.on) { this.lift = this.push; return; }
    this.lift += (this.push - this.lift) * Math.min(1, dt * SLIDE);
    if (hp < this.last - 0.002) { this.trail = Math.max(this.trail, this.last); this.lingers = LINGER; this.shake = calm ? 0 : 1; }
    this.last = hp; this.hp = approach(this.hp, hp, dt, FOLLOW); this.lingers = Math.max(0, this.lingers - dt); this.shake = approach(this.shake, 0, dt, SHAKE);
    if (this.lingers === 0) this.trail = Math.max(this.hp, approach(this.trail, this.hp, dt, DRAIN));
    const jolt = this.shake * SHAKE_PX * Math.sin(this.shake * 19), scale = this.w / this.form.w;
    const style = `translate(${(this.x - this.w / 2 + jolt).toFixed(1)}px, ${(this.y - this.h / 2 - this.lift).toFixed(1)}px) scale(${scale.toFixed(3)})`;
    if (style !== this.style) { this.style = style; el.style.transform = style; }
    const alpha = this.alpha.toFixed(2);
    if (this.opacity !== alpha) el.style.opacity = this.opacity = alpha;
    if (mark) this.armour = approach(this.armour, mark.armour, dt, FOLLOW);
    const { long } = this.form, stamp = Math.round(this.hp * long * 2) + Math.round(this.trail * long * 2) * 1e3 + (this.form === ELITE ? Math.round(this.armour * long) * 1e6 : 0);
    if (stamp !== this.drawn) { this.drawn = stamp; this.draw(); }
  }

  private draw(): void {
    const c = this.sheet.clear(), { x, y, long, thick, seal, w } = this.form, { weak } = this, elite = this.form === ELITE;
    ground(c, x, y, long, thick, 5);
    stroke(c, { x, y, w: long, h: thick, paint: PAINTS.foe, value: this.hp, trail: this.trail, flow: this.hp * 90 });
    if (elite) {
      const from = x - 4, low = y + thick / 2 + 5, wide = long + 16;
      pen.line(from, low, from + wide, low - 1, 1.5, 4, 0.8); pen.ink(c, ARMOUR, 0.28, 0.5);
      if (this.armour > 0.01) { pen.line(from, low, from + wide * this.armour, low - this.armour, 1.7, 4, 0.8); pen.ink(c, ARMOUR, 0.95, 0.7); }
    }
    if (weak) { const mid = x - seal * 0.95; dab(c, mid, y, seal * 0.78, 1, 1); pen.glyph(glyph(WEAK[weak]), mid, y, seal, elite ? 2.6 : 2.3); pen.ink(c, ELEMENT_COLOR[weak], 1, 0.5); }
    if (elite && this.name) label(c, this.name, w / 2, NAME_Y, FONT);
    if (!weak && !elite) { pen.line(x - 5, y - 4, x - 5, y + 4, 1.6, 1, 0); pen.ink(c, CHALK, 0.7, 0.4); }
  }
}

export class FoeBars implements Panel {
  private readonly bars: Bar[]; /** Sıralanan kopya; yuvaların sırası bozulmaz. */ private readonly order: Bar[];
  constructor(parent: HTMLElement, private readonly shell: Shell) {
    this.bars = Array.from({ length: MOST }, () => new Bar(parent)); this.order = this.bars.slice();
    for (const e of ELEMENTS) glyph(WEAK[e]);
  }
  layout(): void { /* Çubuk boyu her karede uzaklıktan çıkar. */ }

  update(dt: number, v: View, hidden = false): void {
    const { model, text } = this.shell, foes = model.foes;
    for (const bar of this.bars) if (!foes || hidden || !this.has(foes, bar.id)) bar.release();
    if (foes && !hidden) for (const mark of foes) this.slot(mark.id)?.take(mark, mark.name ? text(mark.name) : '');
    let any = false;
    for (const bar of this.bars) { if (bar.idle && !bar.on) continue; any = true; bar.place(dt, this.shell, v); }
    if (!any) return;
    part(this.order);
    for (const bar of this.bars) bar.show(dt, model.settings.reducedMotion);
  }
  private has(foes: readonly FoeMark[], id: string): boolean { for (const m of foes) if (m.id === id) return true; return false; }
  /** Kendi yuvası; yoksa boş olan, o da yoksa sönmekte olan. */
  private slot(id: string): Bar | null {
    let free: Bar | null = null;
    for (const bar of this.bars) { if (bar.id === id) return bar; if (bar.idle || (bar.parting && !free)) free = bar; }
    return free;
  }
}
