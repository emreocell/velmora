/** Çantanın at rafı: beş hâlinin kartları, yolu ve verdikleri. Karta basmak yalnız görünüşünü seçer; gücü hep en yeni hâlinden gelir. */
import type { Shell, View } from '..';
import type { Localized } from '../../contracts';
import { CALMED_METRES, PATHS, STRIDE_STEPS, metresTo } from '../../game/strides';
import { TIERS } from '../../player/steed/tuning';
import { t } from '../../story/types';
import { SIGNS } from '../glyphs';
import { Sheet, Written, approach, h, smooth } from '../ink';
import { writeKeys } from '../keys';
import { PATH_LINES, TEXT } from '../metin';
import { METER, drawMeter, paintCard, type Face } from './card';

const STEED = PATHS.indexOf('steed'), FULL = STRIDE_STEPS.steed.length, GAP = 10, KILOMETRE = 1000;
/** Kartlar ve yazılar boyadan sonra belirir, sn. */
const ARRIVE = { cards: 0.3, detail: 0.34, power: 0.45 };
/** Beş kartın sığdığı en, piksel: geniş, kısa ve dar ekranda kenar payı (ui.css). */
const WIDTH = { wide: 446, low: 312, margin: 32 };

/** Hâllerin adı ve sözü, sırayla. */
const LOOKS: readonly { name: Localized; line: Localized }[] = [
  { name: t('Doru', 'Bay'), line: t('Tozlu yolların sabırlı dostu.', 'A patient friend of dusty roads.') },
  { name: t('Filiz', 'Sprig'), line: t('Göğsünde ilk altın filizler açar.', 'The first gold sprigs open on his chest.') },
  { name: t('Bahar', 'Blossom'), line: t('Yelesinde yapraklar, bastığı yerde çiçekler.', 'Leaves in his mane, flowers where he steps.') },
  { name: t('Gece Çizgisi', 'Nightline'), line: t('Yarısı beyaz. Yıldızları daha tamamlanmadı.', 'Half of him is white. His stars are not finished yet.') },
  { name: t('Tan', 'Daybreak'), line: t('Koştuğu yerde gün ağarır.', 'Where he runs, the day breaks.') },
];
const MEASURES: readonly { name: Localized; of(look: number): number }[] = [
  { name: t('Hız', 'Speed'), of: (look) => TIERS.gallop[look - 1]! / TIERS.gallop[FULL - 1]! },
  // Sıçrayışın yüksekliği hızın karesiyle büyür.
  { name: t('Sıçrayış', 'Leap'), of: (look) => (TIERS.leap[look - 1]! / TIERS.leap[FULL - 1]!) ** 2 },
];
const WORDS = {
  ahead: t('Önünde {yol} yol var.', '{yol} of road to go.'),
  next: t('Sonraki hâline {yol} kaldı. Yatışan her koruyucu {ders} sayılır.', '{yol} to his next look. Every calmed guardian counts for {ders}.'),
  whole: t('Bütün hâlleri açık.', 'All of his looks are open.'),
  only: t('Burada yalnız görünüşünü seçersin, gücü hep en yeni hâlinden gelir.', 'You only choose his look here. His strength always comes from his newest one.'),
  road: t('Yol', 'Road'),
};
const CALL: [Localized, Localized] = [t('{{key:steed}} atını çağır', '{{key:steed}} call your horse'), t('Oyunda at işaretine dokun: atın gelir', 'Tap the horse sign in the game to call him')];

interface Card { look: number; button: HTMLButtonElement; sheet: Sheet; face: Face }

export class HorseShelf {
  readonly el: HTMLElement;
  private readonly cards: Card[]; private readonly rows: Written;
  private readonly detail: Written; private readonly name: HTMLElement; private readonly line: HTMLElement; private readonly gift: HTMLElement;
  private readonly meters: { row: HTMLElement; sheet: Sheet; of(look: number): number }[];
  private readonly power: Written; private readonly road: HTMLElement; private readonly call: HTMLElement;
  private look = 0; private measured = 1; private on = false;

  constructor(private readonly shell: Shell, parent: HTMLElement) {
    const { text } = shell;
    this.el = h('div', 'horse', '', parent);
    const row = h('div', 'row cards', '', this.el); row.setAttribute('role', 'radiogroup'); this.rows = new Written(row, 0.3);
    this.cards = LOOKS.map((_, i) => this.card(row, i + 1));
    const detail = h('div', 'detail', '', this.el); this.detail = new Written(detail, 0.3);
    this.name = h('h3', 'display', '', detail); this.line = h('p', 'line', '', detail); this.gift = h('p', 'habit', '', detail);
    const measures = h('div', 'measures', '', detail);
    this.meters = [...MEASURES, { name: WORDS.road, of: (look: number) => this.walked(look) }].map(({ name, of }) => { const el = h('div', 'measure', '', measures); h('span', '', text(name), el); return { row: el, sheet: new Sheet(el, ''), of }; });
    const power = h('div', 'power', '', this.el); this.power = new Written(power, 0.3);
    this.road = h('p', '', '', power); h('p', '', text(WORDS.only), power); this.call = h('p', 'call', '', power);
    this.el.hidden = true;
  }

  open(): void {
    const { model } = this.shell;
    this.on = true; this.el.hidden = false; this.look = 0;
    this.rows.restart(); this.power.restart();
    for (const { look, face, sheet } of this.cards) if (!face.picture) void model.actions.bag.steedPicture(look).then((picture) => { face.picture = picture; if (this.on) paintCard(sheet, face); }, () => undefined);
    writeKeys(this.call, this.shell.text(CALL[model.touch ? 1 : 0]), model);
    this.repaint(); this.show(model.steed?.look ?? 1);
    model.actions.bag.stable();
  }
  close(): void { this.on = false; this.el.hidden = true; }
  compose(v: View, low: boolean, tall: number): void {
    const wide = v.narrow ? Math.min(WIDTH.wide, v.w - WIDTH.margin) : low ? WIDTH.low : WIDTH.wide * v.k, w = Math.round((wide - GAP * (FULL - 1)) / FULL);
    for (const { sheet } of this.cards) sheet.fit(w, tall);
    for (const { sheet } of this.meters) sheet.fit(v.narrow ? METER.narrow : low ? METER.low : METER.w, METER.h);
    this.measured = 0;
    if (this.on) this.repaint();
  }
  /** `age` sayfanın yaşıdır. */
  tick(dt: number, age: number): void {
    if (!this.on) return;
    this.rows.shown = age > ARRIVE.cards; this.detail.shown = age > ARRIVE.detail; this.power.shown = age > ARRIVE.power;
    for (const w of [this.rows, this.detail, this.power]) w.update(dt);
    if (this.measured === 1) return;
    this.measured = this.shell.model.settings.reducedMotion ? 1 : approach(this.measured, 1, dt, METER.draw);
    this.meters.forEach(({ sheet, of }, i) => drawMeter(sheet, of(this.look) * smooth(this.measured), i));
  }

  private get rank(): number { return this.shell.model.strides?.ranks[STEED] ?? 1; }
  private get points(): number { return this.shell.model.strides?.points[STEED] ?? 0; }
  /** Hâlin istediği yolun yürünmüş payı. */
  private walked(look: number): number { return Math.min(1, this.points / (STRIDE_STEPS.steed[look - 1] || 1)); }

  private card(row: HTMLElement, look: number): Card {
    const button = h('button', 'card', '', row), sheet = new Sheet(button, '');
    button.dataset.key = `card-${look}`; button.setAttribute('role', 'radio');
    button.onfocus = () => this.show(look);
    button.onclick = () => { this.show(look); this.take(look); };
    return { look, button, sheet, face: { tier: look, held: false, worn: false, picture: null, bust: true, drawing: SIGNS.horse } };
  }
  /** Hâl anlatılır: açılmışsa sözü, açılmamışsa kalan yolu. */
  private show(look: number): void {
    if (look === this.look) return;
    const { text, model: { settings: { lang } } } = this.shell, held = look <= this.rank, { name, line } = LOOKS[look - 1]!;
    this.look = look;
    this.name.textContent = text(name);
    this.line.textContent = held ? text(line) : text(WORDS.ahead).replace('{yol}', distance(metresTo('steed', this.points, look), lang));
    this.line.classList.toggle('origin', !held);
    const gift = text(PATH_LINES.steed[look - 1]!); this.gift.textContent = `${gift.charAt(0).toLocaleUpperCase(lang)}${gift.slice(1)}.`;
    this.meters.at(-1)!.row.hidden = held;
    this.measured = 0; this.detail.restart();
  }
  private take(look: number): void {
    const { model, ctx } = this.shell;
    if (look === model.steed?.look || !model.actions.bag.saddle(look)) return;
    ctx.audio.play('weapon_swap'); this.repaint();
  }
  private repaint(): void {
    const { text, model } = this.shell, { rank } = this, worn = model.steed?.look ?? 1, { lang } = model.settings;
    for (const { look, face, button, sheet } of this.cards) {
      face.held = look <= rank; face.worn = look === worn;
      button.setAttribute('aria-checked', String(face.worn)); button.classList.toggle('locked', !face.held);
      button.setAttribute('aria-label', `${text(LOOKS[look - 1]!.name)}${face.held ? '' : `, ${text(TEXT.notYours)}`}`);
      paintCard(sheet, face);
    }
    this.road.textContent = rank >= FULL ? text(WORDS.whole) : text(WORDS.next).replace('{yol}', distance(metresTo('steed', this.points, rank + 1), lang)).replace('{ders}', distance(CALMED_METRES, lang));
  }
}
/** Kısa yol metreyle, uzunu kilometreyle: 640 m, 1,6 km. */
function distance(metres: number, lang: string): string {
  if (metres < KILOMETRE) return `${Math.max(10, Math.ceil(metres / 10) * 10)} m`;
  return `${(metres / KILOMETRE).toLocaleString(lang, { maximumFractionDigits: 1 })} km`;
}
