/** Sağ alttaki büyü yayı: dört element mührü ve Büyük Mühür. Bekleme süresi, çizginin yeniden çizilmesidir. */
import { HOLD_RANK } from '../combat/mastery';
import type { Element, Weapon } from '../contracts';
import { keyName } from '../core/keyNames';
import type { Shell, TouchButton, View } from '.';
import { GRAND, SIGNS, SPELLS, WEAPONS, glyph } from './glyphs';
import { CHALK, InkLayer, ELEMENTS, ELEMENT_COLOR, Sheet, approach, blend, dust, label, pen, smooth, dab, type Drawing, type Glyph } from './ink';
import { LoadRing } from './load';
import { GRAND_NAMES, NO_MANA, SPELL_NAMES, heldName, lockedAt } from './metin';
import { highSeal, rankBurst, rankRing } from './ranks';

interface Seal { x: number; y: number; r: number }
interface Plan { w: number; h: number; cx: number; cy: number; arc: number; spells: Seal[]; grand: Seal }
const RAD = Math.PI / 180;
const plan = (w: number, h: number, cx: number, cy: number, arc: number, r: number, angles: number[], grand: Seal): Plan =>
  ({ w, h, cx, cy, arc, spells: angles.map((a) => ({ x: cx + Math.cos(a * RAD) * arc, y: cy + Math.sin(a * RAD) * arc, r })), grand });

const DESK = plan(480, 344, 404, 258, 180, 34, [181, 212, 243, 274], { x: 404, y: 258, r: 48 });
/** Baş parmak yayı: büyüler içte, hareket düğmeleri dışta. */
const THUMB = plan(320, 262, 260, 196, 112, 25, [177, 209, 241, 273], { x: 264, y: 24, r: 21 });
/** Dokunmatikte dolan büyünün adı: düğmelerin sol üstünde, parmağın örtmediği boşlukta; sağa yaslı. */
const NAME_AT = { x: 176, y: 16 };
type Move = Seal & { id: TouchButton; sign: Drawing | null };
const ATTACK: Move = { id: 'attack', sign: null, x: 260, y: 196, r: 38 }, DASH: Move = { id: 'dash', sign: SIGNS.dash, x: 207, y: 32, r: 21 };
/** Yerdeyken zıpla ve bin; havadayken yüksel ve alçal. Son düğmenin yeri asa ele geçene dek boştur. */
const JUMP_AT: Seal = { x: 154, y: 58, r: 24 }, STAFF_AT: Seal = { x: 102, y: 112, r: 24 };
const WALK: Move[] = [ATTACK, DASH, { id: 'jump', sign: SIGNS.jump, ...JUMP_AT }], READY: Move[] = [...WALK, { id: 'ride', sign: WEAPONS.staff, ...STAFF_AT }];
const FLIGHT: Move[] = [ATTACK, DASH, { id: 'jump', sign: SIGNS.rise, ...JUMP_AT }, { id: 'descend', sign: SIGNS.descend, ...STAFF_AT }];
const TOUCH_SLOP = 6;

/** Basamak anı, sn; halka bu adımdan küçük kazançta yeniden çizilmez. */
const RISE = 0.8, SHARE_STEP = 0.01;
const MORPH = 0.38, FLASH = 0.55, BURST = 0.45, DRAW = 0.42;
/** Dolum halkasının mühürden açıklığı, adının üst mührün tepesinde ve tuval kenarında bıraktığı pay. */
const AROUND = 7, ABOVE = 20, MARGIN = 10;
/** Tuvalin ekranın sağından açıklığı (`.spells`) */
const GAP = 14;

export class SpellArc {
  readonly sheet: Sheet;
  private readonly base = new InkLayer();
  /** Tuş ve büyü adları: yazı boyamak pahalıdır, yalnız `lettered` değişince yenilenir. */ private readonly letters = new InkLayer(); private lettered = '';
  private weapon: Weapon; private morph = 1; private born = 0; private names = 0; private grandWas = 0;
  private readonly from: Glyph[]; private readonly now: Glyph[];
  private readonly was = [0, 0, 0, 0]; private readonly couldCast = [true, true, true, true];
  /** 1'den 0'a söner. İlk dördü büyü, beşinci Büyük Mühür. */
  private readonly flash = [0, 0, 0, 0, 0]; private readonly burst = [0, 0, 0, 0];
  /** Halkada çizili duran yol: basamak ve payı. */ private readonly ranks = [0, 0, 0, 0]; private rise = 0; private risen: object | null = null; private riseSlot = 0;
  private readonly ring = new LoadRing(); /** Dolan yuva; dolum biterken de halkanın yeri. */ private slot = 0;
  private dirty = true; private p: Plan = DESK; /** Tuvalin ekranda görünen ilk sütunu */ private left = 0; private touch = false; private moves = WALK; /** Büyüler öğrenilene dek yay çizilmez. */ private armed = false;

  constructor(parent: ParentNode, private readonly shell: Shell) {
    this.sheet = new Sheet(parent, 'spells');
    this.weapon = shell.model.weapon;
    this.now = [...ELEMENTS.map((e) => glyph(SPELLS[this.weapon][e]).slice()), glyph(GRAND[this.weapon]).slice()];
    this.from = this.now.map((g) => g.slice());
  }

  layout(v: View): void {
    this.base.dirty = this.letters.dirty = true;
    this.p = v.touch ? THUMB : DESK; this.touch = v.touch;
    const k = v.touch ? 1 : v.k;
    this.sheet.fit(this.p.w * k, this.p.h * k); this.left = Math.max(0, this.p.w + GAP - v.w / k); this.dirty = true;
  }

  /** Dokunulan mühür; tuval pikseliyle. */
  hit(x: number, y: number): TouchButton | null {
    const inside = (s: Seal): boolean => Math.hypot(x - s.x, y - s.y) <= s.r + TOUCH_SLOP;
    const spell = this.armed ? this.p.spells.findIndex(inside) : -1;
    if (spell >= 0) return `spell${spell}` as TouchButton;
    if (this.armed && inside(this.p.grand)) return 'grand';
    return this.moves.find(inside)?.id ?? null;
  }

  update(dt: number, showNames: boolean): void {
    const { model } = this.shell;
    if (model.weapon !== this.weapon) {
      this.weapon = model.weapon; this.morph = 0; this.dirty = true;
      for (let i = 0; i < 5; i++) this.from[i]!.set(this.now[i]!);
    }
    if (model.armed !== this.armed) { this.armed = model.armed; this.born = 0; this.dirty = true; }
    const moves = model.flying ? FLIGHT : model.canFly ? READY : WALK;
    if (moves !== this.moves) { this.moves = moves; this.dirty = true; }
    for (let i = 0; i < 4; i++) {
      const cd = model.cooldowns[i]!, was = this.was[i]!;
      if ((cd > 0) !== (was > 0)) this.base.dirty = true;
      if (cd !== was && model.affordable[i]) this.dirty = true;
      if (cd > was + 0.2) this.burst[i] = 1;
      if (cd <= 0 && was > 0) this.flash[i] = 1;
      this.was[i] = cd;
      if (this.couldCast[i] !== model.affordable[i]) { this.couldCast[i] = model.affordable[i]!; this.base.dirty = this.dirty = true; }
    }
    if (model.grand !== this.grandWas) { if ((model.grand >= 1) !== (this.grandWas >= 1)) this.base.dirty = true; if (model.grand >= 1) this.flash[4] = 1; this.grandWas = model.grand; this.dirty = true; }
    for (let i = 0; i < 5; i++) {
      if (this.flash[i]! > 0) { this.flash[i] = approach(this.flash[i]!, 0, dt, FLASH); this.dirty = true; }
      if (i < 4 && this.burst[i]! > 0) { this.burst[i] = approach(this.burst[i]!, 0, dt, BURST); this.dirty = true; }
    }
    this.grow(dt);
    const load = model.load && model.load.slot >= 0 ? model.load : null, shown = this.ring.shown;
    if (load && this.slot !== load.slot) { this.slot = load.slot; this.base.dirty = true; }
    if (this.ring.update(dt, load)) this.dirty = true;
    if (this.ring.shown !== shown) this.base.dirty = true;
    if (this.born < 1) { this.base.dirty = true; this.born = approach(this.born, 1, dt, DRAW); this.dirty = true; }
    const names = showNames && !this.touch ? 1 : 0;
    if (this.names !== names) { this.names = approach(this.names, names, dt, 0.25); this.dirty = true; }
    if (this.morph < 1) {
      this.base.dirty = this.dirty = true;
      this.morph = approach(this.morph, 1, dt, MORPH);
      for (let i = 0; i < 5; i++) {
        const target = i < 4 ? SPELLS[model.weapon][ELEMENTS[i] as Element] : GRAND[model.weapon];
        blend(this.from[i]!, glyph(target), smooth(this.morph), this.now[i]!);
      }
    }
    if (this.dirty) { this.draw(); this.dirty = false; }
  }

  private grow(dt: number): void {
    const { mastery } = this.shell.model; if (!mastery) return;
    for (let i = 0; i < 4; i++) { const at = mastery.ranks[i]! + mastery.shares[i]!; if (Math.abs(at - this.ranks[i]!) >= SHARE_STEP) { this.ranks[i] = at; this.base.dirty = this.dirty = true; } }
    if (mastery.rise !== this.risen) { this.risen = mastery.rise; if (mastery.rise) { this.rise = 1; this.riseSlot = mastery.rise.slot; } }
    if (this.rise > 0) { this.rise = approach(this.rise, 0, dt, RISE); this.dirty = true; }
  }

  private draw(): void {
    const c = this.sheet.clear(), k = this.sheet.w / this.p.w;
    c.save(); c.scale(k, k);
    if (this.armed) this.seals(c);
    if (this.touch) for (const s of this.moves) {
      dab(c, s.x, s.y, s.r, 1, s.r);
      pen.circle(s.x, s.y, s.r, 1.7, Math.round(s.x)); pen.glyph(glyph(s.sign ?? WEAPONS[this.weapon]), s.x, s.y, s.r * 1.2, 2); pen.ink(c);
    }
    c.restore();
  }

  private seals(c: CanvasRenderingContext2D): void {
    const { p, shell: { model, text } } = this, born = smooth(this.born);
    if (this.base.dirty) this.background(this.base.begin(c), born);
    this.base.stamp(c);
    for (let i = 0; i < p.spells.length; i++) {
      const s = p.spells[i]!, color = ELEMENT_COLOR[ELEMENTS[i]!], size = s.r * 1.3, cd = model.cooldowns[i]!;
      if (cd > 0 && model.affordable[i]) { pen.glyph(this.now[i]!, s.x, s.y, size, 2.6, (1 - cd) * born); pen.ink(c, color); }
      if (this.burst[i]! > 0) dust(c, this.now[i]!, s.x, s.y, size, 1 - this.burst[i]!, color);
      this.shine(c, s, i, color);
      if (i === this.riseSlot) rankBurst(c, this.now[i]!, s, color, this.rise);
    }
    const { grand } = p;
    if (model.grand > 0) { pen.glyph(this.now[4]!, grand.x, grand.y, grand.r * 1.22, 2.2, model.grand * born); pen.ink(c); }
    this.shine(c, grand, 4, CHALK);
    if (!this.touch) this.keys(c, text(GRAND_NAMES[model.weapon]));
    this.filling(c);
  }

  private background(c: CanvasRenderingContext2D, born: number): void {
    const { p, shell: { model } } = this;
    for (let i = 0; i <= 4; i++) this.thread(c, i, born);
    for (let i = 0; i < p.spells.length; i++) this.spell(c, p.spells[i]!, i, born);

    const { grand } = p, ready = model.grand >= 1;
    dab(c, grand.x, grand.y, grand.r, 0.95, 1);
    pen.circle(grand.x, grand.y, grand.r, 1.6, 21); if (!this.touch) pen.circle(grand.x, grand.y, grand.r - 5, 1.1, 22);
    pen.ink(c, CHALK, ready ? 1 : 0.5);
    pen.glyph(this.now[4]!, grand.x, grand.y, grand.r * 1.22, 2.1); pen.ink(c, CHALK, 0.3, 0.6);
  }

  /** Basılı mührün dolumu ve o an bırakılırsa çıkacak büyünün adı. */
  private filling(c: CanvasRenderingContext2D): void {
    const { p, slot, touch, ring, shell: { model: { load, weapon }, text } } = this, s = p.spells[slot]!, element = ELEMENTS[slot]!; if (ring.shown === 0) return;
    ring.draw(c, s.x, s.y, s.r + AROUND, 4, ELEMENT_COLOR[element], false); if (!load || load.slot !== slot) return;
    const name = text(load.stalled ? (load.locked ? lockedAt(element, HOLD_RANK[load.tier === 0 ? 1 : 2]) : NO_MANA) : heldName(weapon, element, load.tier));
    if (touch) { label(c, name, NAME_AT.x, NAME_AT.y, KEY_FONT, 'right', ring.shown); return; }
    const font = load.locked ? WHY_FONT : KEY_FONT;
    c.font = font; const half = c.measureText(name).width / 2, side = s.x - s.r - AROUND * 2, least = this.left + half * 2 + MARGIN;
    const top = p.spells[3]!; // Dar ekranda sola sığmayan satır yayın tepesindeki boşluğa çıkar.
    if (slot < 3) { if (side >= least) label(c, name, side, s.y - s.r * 0.55, font, 'right', ring.shown); else label(c, name, Math.max(least, top.x - ABOVE), top.y - top.r - ABOVE / 2, font, 'right', ring.shown); return; }
    label(c, name, Math.min(p.w - half - MARGIN, s.x), s.y - s.r - ABOVE, font, 'center', ring.shown);
  }

  /** Mühürleri birbirine bağlayan yay parçaları. */
  private thread(c: CanvasRenderingContext2D, i: number, born: number): void {
    const { spells, arc, cx, cy } = this.p, gap = ((spells[0]!.r + 5) / arc), angle = (s: Seal): number => Math.atan2(s.y - cy, s.x - cx);
    const turn = (a: number): number => (a > 0.3 ? a - Math.PI * 2 : a);
    const a0 = i ? turn(angle(spells[i - 1]!)) + gap : turn(angle(spells[0]!)) - 0.44, a1 = i < 4 ? turn(angle(spells[i]!)) - gap : turn(angle(spells[3]!)) + 0.46;
    if (a1 <= a0) return;
    pen.arc(cx, cy, arc, arc, a0, a0 + (a1 - a0) * born, 1.6, i + 30, 0.6); pen.ink(c, CHALK, 0.85, 0.8);
  }

  private spell(c: CanvasRenderingContext2D, s: Seal, i: number, born: number): void {
    const { model } = this.shell, color = ELEMENT_COLOR[ELEMENTS[i]!], cd = model.cooldowns[i]!, able = model.affordable[i], size = s.r * 1.3;
    dab(c, s.x, s.y, s.r * 1.04, 1, i);
    pen.arc(s.x, s.y, s.r, s.r, i, i + (Math.PI * 2 + 0.25) * born, 1.7, i + 11, 0.9); pen.ink(c, CHALK, cd > 0 || !able ? 0.5 : 1);
    if (cd > 0 || !able) { pen.glyph(this.now[i]!, s.x, s.y, size, 1.7); pen.ink(c, CHALK, 0.34, 0.4); }
    if (able && cd === 0) { pen.glyph(this.now[i]!, s.x, s.y, size, 2.6, born); pen.ink(c, color); }
    const { mastery } = model; if (!mastery) return;
    const rank = mastery.ranks[i]!, busy = i === this.slot ? this.ring.shown : 0;
    rankRing(c, s, rank, mastery.shares[i]!, color, born * (1 - busy)); highSeal(c, s, this.p.cx, this.p.cy, rank, color, born);
  }

  private shine(c: CanvasRenderingContext2D, s: Seal, i: number, color: string): void {
    const f = this.flash[i]!;
    if (f <= 0) return;
    pen.glyph(this.now[i]!, s.x, s.y, s.r * 1.3, 3.4); pen.ink(c, CHALK, f, 0);
    pen.circle(s.x, s.y, s.r + (1 - f) * 12, 2.2 * f + 0.4, 50 + i); pen.ink(c, color, f, 0);
  }

  private keys(c: CanvasRenderingContext2D, grandName: string): void {
    const { model } = this.shell, shown = smooth(this.names), held = model.load && model.load.slot === this.slot ? this.slot : -1;
    const now = `${model.weapon} ${shown} ${held} ${document.fonts?.status}`;
    if (this.letters.dirty || now !== this.lettered) { this.lettered = now; this.write(this.letters.begin(c), shown, held, grandName); }
    this.letters.stamp(c);
  }

  private write(c: CanvasRenderingContext2D, shown: number, held: number, grandName: string): void {
    const { p, shell: { model, text } } = this, { lang } = model.settings;
    p.spells.forEach((s, i) => {
      if (i === held) return;
      const top = i === 3, x = top ? s.x : s.x - s.r - 8, y = top ? s.y - s.r - 14 : s.y - s.r * 0.55, align = top ? 'center' : 'right';
      const element = ELEMENTS[i]!, key = keyName(element, lang), full = `${text(SPELL_NAMES[model.weapon][element])}  ${key}`;
      if (shown < 1) label(c, key, top ? this.within(c, key, x) : x, y, KEY_FONT, align, 1 - shown);
      if (shown > 0) label(c, full, top ? this.within(c, full, x) : x, y, KEY_FONT, align, shown);
    });
    const seal = keyName('seal', lang), line = shown > 0.5 ? `${grandName}  ${seal}` : seal;
    label(c, line, this.within(c, line, p.grand.x), p.grand.y + p.grand.r + 16, KEY_FONT);
  }
  /** Ortalanan yazı tuvalin sağından taşmaz. */
  private within(c: CanvasRenderingContext2D, line: string, x: number): number { c.font = KEY_FONT; return Math.min(x, this.p.w - MARGIN - c.measureText(line).width / 2); }
}
/** Dolmayan kademenin nedeni savaşta da okunsun diye iridir. */
const KEY_FONT = '700 17px "Alegreya Sans"', WHY_FONT = '700 21px "Alegreya Sans"';
