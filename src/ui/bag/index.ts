/** Çanta: solda raflar, ortada kahraman, sağda seçilen rafın kartları. Karta bakmak anlatır, basmak kuşandırır. */
import { bindings } from '../../core/bindings';
import type { GearTier } from '../../story/rewards';
import type { Shell, View } from '..';
import { ARMS, HABIT, MEASURE_NAMES, MEASURES, SHELVES, countOf, drawingOf, heldOf, originOf, wordsOf, wornOf, type Shelf } from '../gear';
import { SIGNS, glyph } from '../glyphs';
import { CHALK, Sheet, Written, approach, h, pen, smooth } from '../ink';
import { TEXT } from '../metin';
import { Page } from '../page';
import { METER, drawMeter, paintCard, type Face } from './card';
import { HorseShelf } from './horse';

/** Yazılar, altlarına boya geldikten sonra belirir, sn. */
const ARRIVE = { title: 0.12, tabs: 0.16, back: 0.4, turning: 0.3, cards: 0.3, detail: 0.34, power: 0.45 }, STAGGER = 0.05, SIGN = 46, SLOTS = 4;
const CARD = { w: 104, h: 276, narrowH: 0.2, /** Ekran boyuna en büyük payı. */ most: 0.32, gap: 10 };
/** Yan tutulan telefon: kısa kart, yan yana ölçüler (ui.css `.low`). */
const LOW = { below: 520, w: 70, h: 0.33 };
const HELD_STAR = 17;
/** Kahramanın ayağındaki dönme çizgisi. */
const TURN = { w: 380, h: 74, narrow: 0.62 };

interface Tab { id: Shelf; button: HTMLButtonElement; star: Sheet }
interface Card { tier: GearTier; button: HTMLButtonElement; sheet: Sheet; face: Face }

export class BagScreen extends Page {
  private readonly tabs: Tab[]; private readonly cards: Card[] = [];
  private readonly list: HTMLElement; private readonly shelves: HTMLElement; private readonly choice: HTMLElement; private readonly row: HTMLElement; private readonly gear: HTMLElement; private readonly horse: HorseShelf; private readonly turning: Sheet;
  private readonly detail: Written; private readonly name: HTMLElement; private readonly line: HTMLElement; private readonly habit: HTMLElement; private readonly power: HTMLElement; private readonly meters: { row: HTMLElement; sheet: Sheet }[];
  private readonly rows: Written;
  private shelf: Shelf = 'sword'; private tier = 1; private measured = 1; private dragged = -1; private dragX = 0; private wheel = 0;
  private readonly keys = new AbortController();

  constructor(shell: Shell) {
    super(shell, 'gear');
    const { text } = shell;
    this.turning = new Sheet(this.el, 'turning'); this.write(this.turning.el, ARRIVE.turning);
    this.shelves = h('div', 'shelves', '', this.el);
    this.write(h('h2', 'display chalky screen-title', text(TEXT.gear), this.shelves), ARRIVE.title);
    this.list = h('div', 'tabs', '', this.shelves); this.list.setAttribute('role', 'tablist');
    this.tabs = SHELVES.map(({ id, name, sign }, i) => {
      const button = this.write(h('button', 'tab', '', this.list), ARRIVE.tabs + i * STAGGER), icon = new Sheet(button, 'icon');
      button.dataset.key = `shelf-${id}`; button.setAttribute('role', 'tab');
      icon.fit(SIGN, SIGN); pen.glyph(glyph(sign), SIGN / 2, SIGN / 2, SIGN * 0.76, 2.2); pen.ink(icon.clear());
      h('span', 'display', text(name), button);
      const star = new Sheet(button, 'held'); star.fit(HELD_STAR + 6, HELD_STAR + 6); pen.glyph(glyph(SIGNS.star), star.w / 2, star.h / 2, HELD_STAR, 2.2); pen.ink(star.clear());
      button.onclick = () => this.browse(id);
      // Fareyle üstünden geçmek raf açmaz; klavye ve kol gezerken açar.
      button.onfocus = () => { if (!button.matches(':hover')) this.browse(id); };
      return { id, button, star };
    });
    const back = this.write(h('button', 'back', text(TEXT.back), this.shelves), ARRIVE.back);
    back.dataset.key = 'back'; back.onclick = shell.back;

    this.choice = h('div', 'choice', '', this.el);
    this.gear = h('div', '', '', this.choice); this.horse = new HorseShelf(shell, this.choice);
    this.row = h('div', 'row cards', '', this.gear); this.row.setAttribute('role', 'radiogroup'); this.rows = new Written(this.row, 0.3);
    for (let tier = 1 as GearTier; tier <= SLOTS; tier++) this.addCard(tier);
    const detail = h('div', 'detail', '', this.gear); this.detail = new Written(detail, 0.3);
    this.name = h('h3', 'display', '', detail); this.line = h('p', 'line', '', detail); this.habit = h('p', 'habit', '', detail);
    const measures = h('div', 'measures', '', detail);
    this.meters = MEASURE_NAMES.map((name) => { const row = h('div', 'measure', '', measures); h('span', '', text(name), row); return { row, sheet: new Sheet(row, '') }; });
    this.power = this.write(h('p', 'power', text(TEXT.power), this.gear), ARRIVE.power);
    this.listen();
  }
  dispose(): void { this.keys.abort(); }

  protected compose(v: View): void {
    this.list.classList.toggle('row', v.narrow);
    for (const el of [this.shelves, this.choice]) el.classList.toggle('wing', !v.narrow);
    const low = !v.narrow && v.h < LOW.below; this.el.classList.toggle('low', low);
    const w = v.narrow ? Math.min(CARD.w, (v.w - 32 - CARD.gap * (SLOTS - 1)) / SLOTS) : low ? LOW.w : CARD.w * v.k, tall = v.narrow ? v.h * CARD.narrowH : low ? v.h * LOW.h : Math.min(CARD.h * v.k, v.h * CARD.most);
    for (const { sheet } of this.cards) sheet.fit(Math.round(w), Math.round(tall));
    this.horse.compose(v, low, Math.round(tall));
    for (const { sheet } of this.meters) sheet.fit(v.narrow ? METER.narrow : low ? METER.low : METER.w, METER.h);
    this.measured = 0;
    this.drawTurning(v.narrow || low ? TURN.narrow : v.k);
    if (this.shell.model.screen === 'gear') this.repaint();
  }
  protected override opened(): void { this.shelf = 'horse'; this.browse(this.shell.model.weapon); this.wheel = 0; this.foresee(); }
  /** Öteki silahların resimleri açık raftan sonra sıraya girer; raf değişince hazır olsunlar. */
  private foresee(): void { const { bag } = this.shell.model.actions; for (const w of ARMS) if (w !== this.shelf) for (const { tier } of this.cards) bag.picture(w, tier).catch(() => undefined); }
  protected override tick(dt: number): void {
    const { model } = this.shell;
    this.horse.tick(dt, this.age);
    this.rows.shown = this.age > ARRIVE.cards; this.rows.update(dt); this.detail.shown = this.age > ARRIVE.detail; this.detail.update(dt);
    if (this.wheel) model.actions.bag.wheel(this.wheel);
    if (this.measured < 1 && this.shelf !== 'cape' && this.shelf !== 'horse') {
      this.measured = model.settings.reducedMotion ? 1 : approach(this.measured, 1, dt, METER.draw);
      const values = MEASURES[this.shelf]; this.meters.forEach(({ sheet }, i) => drawMeter(sheet, values[i]! * smooth(this.measured), i));
    }
  }

  private addCard(tier: GearTier): void {
    const button = h('button', 'card', '', this.row), sheet = new Sheet(button, '');
    button.dataset.key = `card-${tier}`; button.setAttribute('role', 'radio');
    button.onfocus = () => this.look(tier);
    button.onclick = () => { this.look(tier); this.take(tier); };
    this.cards.push({ tier, button, sheet, face: { tier, held: false, worn: false, picture: null, drawing: SIGNS.star } });
  }

  /** Raf açılır; eldeki silah değişmez. */
  private browse(shelf: Shelf): void {
    const { model, text } = this.shell;
    if (model.screen !== 'gear' || shelf === this.shelf) return;
    this.shelf = shelf;
    for (const { id, button } of this.tabs) button.setAttribute('aria-selected', String(id === shelf));
    this.gear.hidden = shelf === 'horse'; this.el.classList.toggle('stabled', shelf === 'horse');
    if (shelf === 'horse') { this.horse.open(); return; }
    this.horse.close();
    const count = countOf(shelf); this.cards.forEach(({ button }, i) => { button.hidden = i >= count; });
    this.habit.textContent = text(HABIT[shelf]); this.habit.hidden = shelf === 'cape'; this.power.textContent = text(shelf === 'cape' ? HABIT.cape : TEXT.power);
    this.measured = 0; this.rows.restart();
    for (const m of this.meters) m.row.hidden = shelf === 'cape';
    for (const card of this.cards.slice(0, count)) {
      card.face = { tier: card.tier, held: false, worn: false, picture: null, drawing: drawingOf(shelf, card.tier) };
      // Kazanılmamış kıyafet tebeşir çizimidir; dosyası boşuna inmesin.
      if (shelf !== 'cape' || card.tier <= heldOf(model, shelf)) void model.actions.bag.picture(shelf, card.tier).then((picture) => { if (this.shelf === shelf) { card.face.picture = picture; paintCard(card.sheet, card.face); } }, () => undefined);
    }
    this.repaint(); this.tier = 0; this.look(wornOf(model, shelf));
    model.actions.bag.pose(shelf);
  }
  /** Kart anlatılır. */
  private look(tier: GearTier): void {
    const { shelf, shell: { model, text } } = this;
    if (shelf === 'horse' || tier === this.tier) return;
    this.tier = tier; const words = wordsOf(shelf, tier), held = tier <= heldOf(model, shelf);
    this.name.textContent = text(words.name);
    this.line.textContent = held ? text(words.line) : `${text(TEXT.origin)} ${text(originOf(model, shelf, tier))}.`;
    this.line.classList.toggle('origin', !held);
    this.detail.restart();
  }
  private take(tier: GearTier): void {
    const { shelf, shell: { model, ctx } } = this;
    if (shelf === 'horse' || !model.actions.bag.equip(shelf, tier)) return;
    if (shelf !== 'cape') model.weapon = shelf;
    ctx.audio.play('weapon_swap'); this.repaint();
  }
  private repaint(): void {
    const { shelf, shell: { model, text } } = this;
    for (const { id, star } of this.tabs) star.el.style.visibility = id === model.weapon ? 'visible' : 'hidden';
    if (shelf === 'horse') return;
    const held = heldOf(model, shelf), worn = wornOf(model, shelf);
    for (const { tier, face, button, sheet } of this.cards.slice(0, countOf(shelf))) {
      face.held = tier <= held; face.worn = face.held && tier === worn;
      button.setAttribute('aria-checked', String(face.worn)); button.classList.toggle('locked', !face.held);
      button.setAttribute('aria-label', `${text(wordsOf(shelf, tier).name)}${face.held ? '' : `, ${text(TEXT.notYours)}`}`);
      paintCard(sheet, face);
    }
  }

  /** Orta alan sürüklenince kahraman döner; silah değiştirme ve konuşma tuşları da çevirir. */
  private listen(): void {
    const { el, shell: { model } } = this, { bag } = model.actions, options = { signal: this.keys.signal };
    el.addEventListener('pointerdown', (e) => { if (e.target !== el || this.dragged >= 0) return; e.preventDefault(); this.dragged = e.pointerId; this.dragX = e.clientX; el.setPointerCapture(e.pointerId); });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.dragged) { bag.turn(e.clientX - this.dragX); this.dragX = e.clientX; }
      else if (e.pointerType === 'mouse') { const r = el.getBoundingClientRect(); bag.glance(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2); }
    });
    const drop = (e: PointerEvent): void => { if (e.pointerId === this.dragged) this.dragged = -1; };
    el.addEventListener('pointerup', drop); el.addEventListener('pointercancel', drop);
    // Basılan yer odağı götürmesin; klavye kaldığı karttan sürer.
    el.addEventListener('mousedown', (e) => { if (!(e.target as Element).closest('button')) e.preventDefault(); });
    const spin = (e: KeyboardEvent, down: number): void => { const c = bindings.commandOf(e.code); if (model.screen === 'gear' && (c === 'swap' || c === 'interact')) this.wheel = down * (c === 'swap' ? -1 : 1); };
    addEventListener('keydown', (e) => spin(e, 1), options); addEventListener('keyup', (e) => spin(e, 0), options); addEventListener('blur', () => { this.wheel = 0; }, options);
  }
  /** Ayağın çevresinde iki ucu oklu yarım halka. */
  private drawTurning(k: number): void {
    const s = this.turning; s.fit(Math.round(TURN.w * k), Math.round(TURN.h * k)); const c = s.clear(), cx = s.w / 2, rx = s.w * 0.44, ry = s.h * 0.62, from = Math.PI * 0.09, x = Math.cos(from) * rx, y = Math.sin(from) * ry + 6;
    pen.arc(cx, 6, rx, ry, from, Math.PI * 0.39, 2.2, 4, 1.2); pen.arc(cx, 6, rx, ry, Math.PI - from, Math.PI * 0.61, 2.2, 9, 1.2);
    for (const side of [-1, 1]) { pen.line(cx + side * x, y, cx + side * (x - 15 * k), y - 1, 2, 3, 0.4); pen.line(cx + side * x, y, cx + side * (x + 3), y + 14 * k, 2, 5, 0.4); }
    pen.ink(c, CHALK, 0.72);
  }
}
