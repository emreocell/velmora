/** Ustalık: solda dört element, at ve uçuş; sağda dünyada dönen kahraman. Seçilenin açtıkları ve sıradaki altta okunur. */
import { HOLD_RANK } from '../combat/mastery';
import type { Element, Localized } from '../contracts';
import { PATHS, STRIDE_STEPS, type Path } from '../game/strides';
import type { Shell, View } from '.';
import { PATH_SIGNS, SIGNS, SPELLS, glyph } from './glyphs';
import { CHALK, ELEMENTS, ELEMENT_COLOR, PATH_COLOR, Sheet, Written, approach, h, pen, smooth } from './ink';
import { PATH_LINES, RANK_LINES, ROMAN, TEXT, heldName, pathName, rankName } from './metin';
import { Page } from './page';
import { sideWash } from './pause';

const STAGGER = 0.06, ICON = 46, TRACK_W = 216, TRACK_H = 44, NODE_GAP = 45, NODE_X = 18;
/** Basamaklar bir takımyıldız gibi dizilir, piksel. */
const NODE_Y = [28, 17, 27, 14, 24];
const DRAW = 1;
/** Dar ekranda üstte kahramana açık kalan pay. */
const HERO_SHARE = 0.3;

/** Element ya da yol: basamak sayısı, rengi ve sözleri. */
interface Craft { element?: Element; path?: Path; color: string; lines: readonly Localized[]; name(rank: number): Localized }
interface Item { craft: Craft; button: HTMLButtonElement; icon: Sheet; name: HTMLElement; track: Sheet }

const CRAFTS: readonly Craft[] = [
  ...ELEMENTS.map((element): Craft => ({ element, color: ELEMENT_COLOR[element], lines: RANK_LINES[element], name: (rank) => rankName(element, rank) })),
  ...PATHS.map((path): Craft => ({ path, color: PATH_COLOR[path], lines: PATH_LINES[path].slice(0, STRIDE_STEPS[path].length), name: (rank) => pathName(path, rank) })),
];

export class MasteryScreen extends Page {
  private readonly back = new Sheet(this.el, 'wash');
  private readonly how: HTMLElement; private readonly items: Item[];
  private readonly detail: Written; private readonly rows: HTMLElement[]; private readonly next: HTMLElement;
  private drawn = 0; private picked = 0;

  constructor(shell: Shell) {
    super(shell, 'mastery');
    const { text } = shell, column = h('div', 'column', '', this.el);
    this.write(h('h2', 'display chalky screen-title', text(TEXT.mastery), column), 0.05);
    this.how = this.write(h('p', 'how', '', column), 0.1);
    const list = h('div', 'pieces', '', column);
    this.items = CRAFTS.map((craft, i) => {
      const button = this.write(h('button', 'piece', '', list), 0.14 + i * STAGGER), icon = new Sheet(button, '');
      button.dataset.key = `mastery-${craft.element ?? craft.path}`; button.onfocus = button.onclick = () => this.pick(i);
      icon.fit(ICON, ICON);
      const name = h('span', 'display', '', button), track = new Sheet(button, 'track'); track.fit(TRACK_W, TRACK_H);
      return { craft, button, icon, name, track };
    });
    const detail = h('div', 'detail', '', column), ladder = h('ol', 'ladder', '', detail);
    this.rows = ROMAN.map((n) => { const row = h('li', '', '', ladder); h('b', '', n, row); h('span', '', '', row); return row; });
    this.next = h('p', 'next', '', detail); this.detail = new Written(detail);
    const back = this.write(h('button', 'back', text(TEXT.back), column), 0.5);
    back.dataset.key = 'back'; back.onclick = shell.back;
  }

  protected compose(v: View): void { if (this.back.fit(v.w, v.h)) sideWash(this.back, v, 0.42, HERO_SHARE); }
  protected override opened(): void {
    const { model, text } = this.shell;
    this.items.forEach(({ craft, icon, name, button }, i) => {
      name.textContent = text(craft.name(this.rank(i))); button.setAttribute('aria-label', `${name.textContent}, ${this.rank(i)}/${craft.lines.length}`);
      pen.glyph(glyph(craft.path ? PATH_SIGNS[craft.path] : SPELLS[model.weapon][craft.element!]), ICON / 2, ICON / 2, ICON * 0.8, 2.5); pen.ink(icon.clear(), craft.color);
    });
    this.drawn = 0; this.pick(this.picked);
  }
  protected override tick(dt: number): void {
    this.detail.shown = this.age > 0.3; this.detail.update(dt);
    if (this.drawn === 1) return;
    this.drawn = this.shell.model.settings.reducedMotion ? 1 : approach(this.drawn, 1, dt, DRAW);
    this.items.forEach((item, i) => this.drawTrack(item, this.rank(i), this.share(i), smooth(this.drawn)));
  }

  private rank(i: number): number { const { mastery, strides } = this.shell.model; return mastery?.ranks[i] ?? strides?.ranks[i - ELEMENTS.length] ?? 1; }
  private share(i: number): number { const { mastery, strides } = this.shell.model; return mastery?.shares[i] ?? strides?.shares[i - ELEMENTS.length] ?? 0; }

  private pick(i: number): void {
    const { model, text } = this.shell, { element, path, color, lines } = CRAFTS[i]!, rank = this.rank(i); if (model.screen !== 'mastery') return;
    this.picked = i; this.items.forEach((item, k) => item.button.classList.toggle('picked', k === i));
    this.how.textContent = text(path ? TEXT.howToRoam : TEXT.howToGrow);
    this.rows.forEach((row, k) => {
      const line = lines[k], high = element && k + 1 === HOLD_RANK[2] ? ` · ${text(heldName(model.weapon, element, 2))}` : '', first = k === rank ? `${text(TEXT.nextGift)} ` : '';
      row.hidden = !line; if (!line) return;
      row.className = k < rank ? 'open' : k === rank ? 'coming' : ''; row.lastElementChild!.textContent = first + text(line) + high;
      (row.firstElementChild as HTMLElement).style.color = k < rank ? color : '';
    });
    this.next.textContent = rank < lines.length ? '' : text(path ? TEXT.allRoamed : TEXT.allOpen);
    this.detail.p = 0;
  }

  /** Açılan basamak dolu yıldız; sıradakine giden çizgi kazanılan yol kadar uzar. */
  private drawTrack({ track, craft: { color, lines: { length: top } } }: Item, rank: number, share: number, p: number): void {
    const c = track.clear(), reach = p * (rank + share), at = (i: number): [number, number] => [NODE_X + i * NODE_GAP, NODE_Y[i]!];
    for (let i = 1; i < top; i++) { const [x, y] = at(i), [px, py] = at(i - 1); if (i >= rank) { pen.circle(x, y, 4.5, 1.6, i + 3); for (let k = 0.3; k < 0.74; k += 0.12) pen.line(px + (x - px) * k, py + (y - py) * k, px + (x - px) * (k + 0.04), py + (y - py) * (k + 0.04), 1.6, i, 0); } }
    pen.ink(c, CHALK, 0.6);
    for (let i = 1; i < top; i++) {
      const [x, y] = at(i), [px, py] = at(i - 1), on = Math.min(1, reach - i); if (on <= 0.04) break;
      const from = 0.27, to = from + (0.73 - from) * on; pen.line(px + (x - px) * from, py + (y - py) * from, px + (x - px) * to, py + (y - py) * to, 2.6, i + 5, 0.8);
    }
    pen.ink(c, color);
    for (let i = 0; i < rank; i++) {
      const [x, y] = at(i), on = Math.min(1, reach - i); if (on <= 0) break;
      const size = (i === rank - 1 ? 27 : 20) * smooth(on); pen.glyph(glyph(SIGNS.star), x, y, size, 2.4); pen.glyph(glyph(SIGNS.star), x, y, size * 0.5, 3);
    }
    pen.ink(c);
  }
}
