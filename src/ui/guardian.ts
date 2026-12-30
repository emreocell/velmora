/** Koruyucunun canı üst ortada: geniş tek fırça hamlesi, aşama çentikleri, altında duruşun ince çizgisi. */
import type { Localized } from '../contracts';
import type { Shell, View } from '.';
import { SIGNS, glyph } from './glyphs';
import { CHALK, Sheet, Written, approach, clamp01, h, mote, pen, smooth } from './ink';
import { PAINTS, ground, stroke } from './stroke';

const WIDE = 560, PAD = 54, HEIGHT = 76, BAR_Y = 30, THICK = 19, POISE_Y = 53, SMALL = 0.62, /** Yanlarda ayrılan pay: dar ekranda durum ve harita çubuğun üstündedir, öbürlerinde yanında. */ MARGIN = 16, SIDES = 560;
const APPEAR = 0.7, FOLLOW = 0.5, LINGER = 0.6, DRAIN = 1.1, SHAKE = 0.3, SHAKE_PX = 4, CRUMBLE = 0.8, FLOW = 60, GOLD = '#FFD45C';

export class Guardian {
  readonly el: HTMLElement;
  private readonly sheet: Sheet; private readonly name: Written; private readonly back = h('canvas'); private kept = false;
  private readonly life = { x: PAD, y: BAR_Y, w: WIDE, h: THICK, paint: PAINTS.keeper, value: 1, trail: 1, flow: 0 };
  private shown = 0; private hp = 1; private trail = 1; private lingers = 0; private last = 1; private poise = -1; private shake = 0; private fall = 1; private fallFrom = 0; private flow = 0; private k = 1; private wide = WIDE; private drawn = NaN; private named: Localized | null = null;

  constructor(parent: Element, private readonly shell: Shell) {
    this.el = h('div', 'guardian', '', parent);
    this.name = new Written(h('h2', 'display', '', this.el)); this.sheet = new Sheet(this.el, '');
  }
  layout(v: View): void {
    this.k = v.touch || v.narrow ? SMALL : v.k; this.wide = Math.min(WIDE, (v.w - (v.narrow ? MARGIN : v.touch ? SIDES : SIDES * v.k)) / this.k - PAD * 2);
    this.sheet.fit((this.wide + PAD * 2) * this.k, HEIGHT * this.k); this.drawn = NaN; this.kept = false;
  }

  update(dt: number): void {
    const { model: { guardian, settings }, text } = this.shell;
    this.name.shown = !!guardian; this.name.update(dt);
    if (!guardian && this.shown === 0) return;
    if (guardian && guardian.name !== this.named) { this.named = guardian.name; this.name.el.textContent = text(guardian.name); this.hp = this.trail = this.last = guardian.hp; this.drawn = NaN; }
    const hp = clamp01(guardian?.hp ?? 0), calm = settings.reducedMotion;
    if (hp < this.last - 0.001) { this.trail = Math.max(this.trail, this.last); this.lingers = LINGER; this.shake = calm ? 0 : 1; this.fall = 0; this.fallFrom = this.last; }
    this.last = hp;
    this.shown = approach(this.shown, guardian ? 1 : 0, dt, APPEAR); this.hp = approach(this.hp, hp, dt, FOLLOW); this.lingers = Math.max(0, this.lingers - dt);
    if (this.lingers === 0) this.trail = Math.max(this.hp, approach(this.trail, this.hp, dt, DRAIN));
    this.shake = approach(this.shake, 0, dt, SHAKE); this.fall = approach(this.fall, 1, dt, CRUMBLE); this.poise = guardian?.poise ?? -1;
    const stamp = this.shown + this.hp * 7 + this.trail * 53 + this.shake * 311 + this.fall * 977 + Math.round(this.poise * this.wide) * 1e4;
    if (stamp === this.drawn) return;
    this.drawn = stamp; if (!calm) this.flow += dt * FLOW;
    this.draw(guardian?.stages ?? null);
  }

  private draw(stages: readonly number[] | null): void {
    const c = this.sheet.clear(), { k, wide } = this, open = smooth(this.shown), w = wide * open, x = PAD + (wide - w) / 2, jolt = this.shake * SHAKE_PX;
    c.save(); c.scale(k, k);
    if (open === 1) this.keep(c);
    c.translate(jolt * Math.sin(this.shake * 21), jolt * 0.4 * Math.sin(this.shake * 34));
    if (open === 1) c.drawImage(this.back, 0, 0, wide + PAD * 2, HEIGHT); else { ground(c, x, BAR_Y, w, THICK, 21, open); this.frame(c, x, w, open); }
    this.life.x = x; this.life.w = w; this.life.value = this.hp; this.life.trail = this.trail; this.life.flow = this.flow;
    if (w > 4) stroke(c, this.life);
    if (stages) for (const s of stages) if (s > 0 && s < 1) this.notch(c, x + w * s, s < this.hp);
    if (this.poise >= 0) this.stance(c, x, w);
    if (this.fall < 1) this.crumbs(c, x, w);
    c.restore();
  }
  /** Açılmış çubuğun değişmeyen zemini ve çizgisi bir kez çizilir, saklanır. */
  private keep(c: CanvasRenderingContext2D): void {
    if (this.kept) return;
    this.kept = true;
    const { back, wide } = this, to = back.getContext('2d')!;
    back.width = c.canvas.width; back.height = c.canvas.height;
    to.setTransform(c.getTransform()); ground(to, PAD, BAR_Y, wide, THICK, 21); this.frame(to, PAD, wide, 1);
  }
  /** Altın yıldız çizgisi: iki uçta yıldız, altta ve üstte incelen hamle. */
  private frame(c: CanvasRenderingContext2D, x: number, w: number, open: number): void {
    const top = BAR_Y - THICK / 2 - 6, low = BAR_Y + THICK / 2 + 6;
    pen.line(x - 8, top + 3, x + w * 0.44, top, 1.5, 6, 1.1); pen.line(x + w + 10, top + 3, x + w * 0.56, top, 1.5, 7, 1.1);
    pen.line(x - 12, low - 2, x + w + 16, low, 1.7, 8, 1.2);
    pen.glyph(glyph(SIGNS.star), x - 22, BAR_Y, 24, 2.4); pen.glyph(glyph(SIGNS.star), x + w + 26, BAR_Y, 18, 2.2);
    pen.ink(c, GOLD, 0.92 * open, 0.8);
  }
  /** Aşama eşiği: geçilmemişse parlak baklava, geçilmişse sönük çentik. */
  private notch(c: CanvasRenderingContext2D, x: number, ahead: boolean): void {
    const r = THICK / 2 + 5;
    pen.line(x + 1.5, BAR_Y - r, x - 1.5, BAR_Y + r, ahead ? 3 : 2, 4, 0.4);
    if (ahead) for (const s of [-1, 1]) { pen.line(x - 4, BAR_Y + s * (r + 1), x, BAR_Y + s * (r + 5), 2, 1, 0); pen.line(x, BAR_Y + s * (r + 5), x + 4, BAR_Y + s * (r + 1), 2, 2, 0); }
    pen.ink(c, CHALK, ahead ? 1 : 0.6, 1.2);
  }
  /** Duruş: ortadan iki yana açılan tebeşir çizgisi; dolunca koruyucu sendeler. */
  private stance(c: CanvasRenderingContext2D, x: number, w: number): void {
    const mid = x + w / 2, half = w * 0.3;
    pen.line(mid - half, POISE_Y, mid + half, POISE_Y, 1.2, 9, 0.6); pen.ink(c, CHALK, 0.4, 0.8);
    const p = clamp01(this.poise) * half;
    if (p > 2) { pen.line(mid, POISE_Y, mid - p, POISE_Y, 4, 10, 0.7); pen.line(mid, POISE_Y, mid + p, POISE_Y, 4, 11, 0.7); pen.ink(c, this.poise > 0.8 ? GOLD : CHALK, 1, 1); }
  }
  /** Vuruşta kopan boya kırıntıları. */
  private crumbs(c: CanvasRenderingContext2D, x: number, w: number): void {
    const from = x + w * this.hp, span = Math.max(14, w * (this.fallFrom - this.hp));
    c.beginPath(); for (let i = 0; i < 40; i++) mote(c, from + (i / 40) * span, BAR_Y + 4 + this.fall * this.fall * 24, this.fall, i * 5);
    c.fillStyle = PAINTS.keeper.hues[0]; c.globalAlpha = 1 - this.fall; c.fill(); c.globalAlpha = 1;
  }
}
