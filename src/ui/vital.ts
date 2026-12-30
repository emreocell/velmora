/** Sol üstteki durum: eldeki silahın madalyonu, çevresinde Büyük Mühür; yanında can, mana ve yalnız harcanınca soluk. Değişmeyen çizilmez. */
import type { Weapon } from '../contracts';
import type { UiModel, View } from '.';
import { SIGNS, WEAPONS, glyph } from './glyphs';
import { CHALK, InkLayer, Sheet, TAU, approach, blend, clamp01, dab, h, hash, label, pen, smooth, type Glyph } from './ink';
import { PAINTS, ground, rim, stroke } from './stroke';

/** Canın azaldığı pay: nabız atar ve barışta da solmaz. */
export const LOW_LIFE = 0.32;
const W = 350, H = 116, SMALL = 0.74, MID_X = 56, MID_Y = 56, SEAL = 41, WEAPON = 52, TOP = -TAU / 4, NOTCHES = 7, GOLD = '#FFD45C', ALARM = '#FF6A4D';
const LIFE = { x: 106, y: 38, w: 206, h: 18 }, MANA = { x: 112, y: 66, w: 158, h: 9.5 }, BREATH = { x: 110, y: 87, w: 124, h: 5 };
const DRAW = 0.42, MORPH = 0.36, FOLLOW = 0.16, /** İz vuruştan sonra bu kadar bekler, sonra akar. */ LINGER = 0.55, DRAIN = 0.7, SHAKE = 0.34, SHAKE_PX = 5, NUMBER = 1.9, FADE = 0.25, PULSE = 5.2, FLOW = 46;
const FONT = '700 21px "Alegreya Sans"', SMALL_FONT = '700 15px "Alegreya Sans"';

export class Vital {
  readonly el: HTMLElement;
  private readonly sheet: Sheet; private readonly knob: HTMLElement;
  private hp = 1; private mana = 1; private breath = 1; private grand = 0; private trail = 1; private lingers = 0; private last: number;
  private born = 0; private morph = 1; private shake = 0; private number = 0; private told = 0; private airy = 0; private pulse = 0; private flow = 0; private winded = false; private low = false;
  private readonly badge = new InkLayer();
  private readonly marks = new InkLayer();
  private readonly life = { ...LIFE, paint: PAINTS.life, value: 0, trail: 0, flow: 0, glow: 1 };
  private readonly magic = { ...MANA, paint: PAINTS.mana, value: 0, flow: 0 };
  private readonly air = { ...BREATH, paint: PAINTS.breath, value: 0, flow: 0, glow: 1 };
  private weapon: Weapon; private dirty = true;
  private readonly from: Glyph; private readonly now: Glyph;

  constructor(parent: Element, private readonly m: UiModel) {
    this.el = h('div', 'status', '', parent);
    this.sheet = new Sheet(this.el, ''); this.knob = h('div', 'vital', '', this.el);
    this.weapon = m.weapon; this.last = m.hp / m.maxHp;
    this.now = glyph(WEAPONS[m.weapon]).slice(); this.from = this.now.slice();
  }

  layout(v: View): void {
    const k = v.touch || v.narrow ? SMALL : v.k;
    if (this.sheet.fit(W * k, H * k)) this.marks.dirty = this.badge.dirty = this.dirty = true;
    this.knob.style.width = this.knob.style.height = `${MID_X * 2 * k}px`;
  }

  /** `held`: Tab basılı, sayılar yazılır. */
  update(dt: number, held: boolean): void {
    const { m } = this, hp = clamp01(m.hp / m.maxHp), mana = clamp01(m.mana / m.maxMana), calm = m.settings.reducedMotion, before = this.stamp();
    if (hp < this.last - 0.002) { this.trail = Math.max(this.trail, this.last); this.lingers = LINGER; this.number = NUMBER; this.shake = calm ? 0 : 1; }
    this.last = hp;
    if (m.weapon !== this.weapon) { this.weapon = m.weapon; this.from.set(this.now); this.morph = 0; }
    if (this.grand !== clamp01(m.grand) || this.morph < 1 || this.born < 1) this.badge.dirty = true;
    this.hp = approach(this.hp, hp, dt, FOLLOW * 2); this.mana = approach(this.mana, mana, dt, FOLLOW * 2); this.breath = clamp01(m.breath); this.grand = approach(this.grand, clamp01(m.grand), dt, 0.6); this.winded = m.winded;
    this.lingers = Math.max(0, this.lingers - dt);
    if (this.lingers === 0) this.trail = Math.max(this.hp, approach(this.trail, this.hp, dt, DRAIN));
    this.born = approach(this.born, 1, dt, DRAW); this.shake = approach(this.shake, 0, dt, SHAKE); this.number = Math.max(0, this.number - dt); this.told = approach(this.told, held ? 1 : 0, dt, FADE);
    this.airy = approach(this.airy, m.breath < 0.995 || m.winded || m.flying ? 1 : 0, dt, FADE);
    this.low = hp < LOW_LIFE && hp > 0;
    this.pulse = this.low && !calm ? this.pulse + dt * PULSE : 0;
    if (this.morph < 1) { this.morph = approach(this.morph, 1, dt, MORPH); blend(this.from, glyph(WEAPONS[m.weapon]), smooth(this.morph), this.now); }
    if (!this.dirty && before === this.stamp()) return;
    if (!calm) this.flow += dt * FLOW;
    this.draw(); this.dirty = false;
  }

  /** Çizimi değiştiren her şeyin toplamı; aynıysa çizilmez. Doğal dolum yarım pikselde bir yenilenir. */
  private stamp(): number {
    const px = (v: number, w: number): number => Math.round(v * w * 2);
    return px(this.hp, LIFE.w) + px(this.trail, LIFE.w) * 7e2 + px(this.mana, MANA.w) * 5e5 + this.airy * (px(this.breath, BREATH.w) + 1) * 3e8 + px(this.grand, 60) * 1e11
      + (this.born + this.morph * 3 + this.shake * 5 + this.told * 11 + Math.min(1, this.number) * 17 + this.pulse * 23 + (this.winded ? 31 : 0)) * 0.013;
  }

  private draw(): void {
    const c = this.sheet.clear(), k = this.sheet.w / W, bold = k < 0.8 ? 1.25 : 1, open = smooth(this.born), beat = 0.5 + 0.5 * Math.cos(this.pulse), jolt = this.shake * SHAKE_PX;
    c.save(); c.scale(k, k);
    c.save(); c.translate(jolt * Math.sin(this.shake * 23), jolt * 0.5 * Math.sin(this.shake * 31));
    ground(c, LIFE.x, LIFE.y, LIFE.w, LIFE.h, 3);
    if (this.low) rim(c, LIFE.x, LIFE.y, LIFE.w, LIFE.h, 3, ALARM, 0.3 + 0.65 * beat);
    this.life.value = this.hp * open; this.life.trail = this.trail * open; this.life.flow = this.flow; this.life.glow = this.pulse ? 0.7 + 0.3 * beat : 1;
    stroke(c, this.life);
    if (this.shake > 0) this.quarters(c, bold);
    else {
      if (this.marks.dirty) this.quarters(this.marks.begin(c), bold);
      this.marks.stamp(c);
    }
    c.restore();
    ground(c, MANA.x, MANA.y, MANA.w, MANA.h, 8);
    this.magic.value = this.mana * open; this.magic.flow = this.flow; stroke(c, this.magic);
    if (this.airy > 0) {
      const thin = this.winded ? 0.35 + 0.25 * beat : 1;
      ground(c, BREATH.x, BREATH.y, BREATH.w, BREATH.h, 12, this.airy);
      c.globalAlpha = this.airy; if (this.airy > 0.5) { this.air.value = this.breath * open; this.air.flow = this.flow; this.air.glow = thin; stroke(c, this.air); }
      if (this.winded) this.broken(c);
    }
    if (this.badge.dirty) this.medal(this.badge.begin(c), open, bold);
    this.badge.stamp(c);
    this.numbers(c);
    c.restore();
  }

  /** Canın altındaki altın ölçü çizgisi: çeyrek çentikler, sonunda küçük yıldız. */
  private quarters(c: CanvasRenderingContext2D, bold: number): void {
    const { x, y, w, h: tall } = LIFE, at = y + tall / 2 + 4.5;
    pen.line(x + 4, at, x + w + 6, at - 2, 1.3 * bold, 6, 0.7);
    for (let i = 1; i < 4; i++) pen.line(x + (w * i) / 4, at - 3.4, x + (w * i) / 4 - 1, at + 2.6, 1.3 * bold, i, 0);
    pen.glyph(glyph(SIGNS.star), x + w + 13, at - 3, 13, 2.6 * bold);
    pen.ink(c, GOLD, 0.9, 0.6);
  }
  /** Biten soluk: kesik kesik kurumuş iz. */
  private broken(c: CanvasRenderingContext2D): void {
    for (let i = 0; i < 8; i++) { const x = BREATH.x + (i / 8) * BREATH.w; pen.line(x, BREATH.y + (hash(i) - 0.5) * 3, x + 7, BREATH.y + (hash(i + 5) - 0.5) * 3, 1.5, i, 0); }
    pen.ink(c, CHALK, 0.8 * this.airy, 0.4);
  }

  private medal(c: CanvasRenderingContext2D, open: number, bold: number): void {
    dab(c, MID_X, MID_Y, SEAL + 3, 1, 1); dab(c, MID_X, MID_Y, SEAL - 3, 0.9, 2);
    pen.circle(MID_X, MID_Y, SEAL - 7, 1.5 * bold, 5); pen.ink(c, CHALK, 0.8, 0.4);
    // Büyük Mühür: yedi çentikli halka, doldukça altın hamle dolanır; dolunca çentikler yıldız olur.
    const full = this.grand >= 0.999, share = this.grand * open;
    for (let i = 0; i < 40; i++) if (i / 40 >= share) { const a = TOP + (i / 40) * TAU; pen.arc(MID_X, MID_Y, SEAL, SEAL, a, a + 0.06, 1.3 * bold, i, 0); }
    pen.ink(c, CHALK, 0.5, 0.5);
    if (share > 0.01) { pen.arc(MID_X, MID_Y, SEAL, SEAL, TOP, TOP + TAU * share, 4.6 * bold, 3, 0.9); pen.ink(c, GOLD, 1, 0.8); }
    for (let i = 0; i < NOTCHES; i++) {
      const a = TOP + (i / NOTCHES) * TAU, x = Math.cos(a), y = Math.sin(a), on = share >= i / NOTCHES && share > 0.01;
      if (full) pen.glyph(glyph(SIGNS.star), MID_X + x * SEAL, MID_Y + y * SEAL, 13, 2.6 * bold); else pen.line(MID_X + x * (SEAL - 3), MID_Y + y * (SEAL - 3), MID_X + x * (SEAL + (on ? 6 : 3)), MID_Y + y * (SEAL + (on ? 6 : 3)), 1.8 * bold, i, 0);
    }
    pen.ink(c, full ? GOLD : CHALK, 1, 0.7);
    pen.glyph(this.now, MID_X, MID_Y, WEAPON, 2.3 * bold, open); pen.ink(c);
  }

  /** Vurulunca kalan can; Tab basılıyken can ve mana, enleriyle. */
  private numbers(c: CanvasRenderingContext2D): void {
    const { m, told } = this, hit = clamp01(this.number / 0.4), life = Math.max(told, hit);
    if (life > 0) label(c, told > 0.5 ? `${Math.ceil(m.hp)} / ${m.maxHp}` : String(Math.ceil(m.hp)), LIFE.x + 8, LIFE.y - 0.5, FONT, 'left', life);
    if (told > 0) label(c, `${Math.floor(m.mana)} / ${m.maxMana}`, MANA.x + 6, MANA.y, SMALL_FONT, 'left', told);
  }
}
