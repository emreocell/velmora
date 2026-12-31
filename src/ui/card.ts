/** Resimli seçenek: oyundan bir resim, tebeşirle çekilmiş çerçeve ve altında adı. Seçilince çerçeve altına döner. */
import { CHALK, Sheet, h, pen } from './ink';

const GOLD = '#FFD45C', EDGE = 5, INNER = 4;
/** Çizginin kalınlığı: duran ve seçili. */
const WEIGHT = { calm: 1.8, lit: 3.2 };

/** Dört kenar; köşelerde uçlar birbirini hafifçe geçer, altta ve üstte ince bir ikinci çizgi vardır. */
export function frame(sheet: Sheet, color: string, weight: number, seed: number): void {
  const { w, h: tall } = sheet, r = w - EDGE, b = tall - EDGE, c = sheet.clear();
  pen.line(1, EDGE, w - 1, EDGE, weight, seed, 1); pen.line(r, 1, r, tall - 1, weight, seed + 1, 1); pen.line(w - 1, b, 1, b, weight, seed + 2, 1); pen.line(EDGE, tall - 1, EDGE, 1, weight, seed + 3, 1);
  pen.line(EDGE + 10, EDGE + INNER, r - 16, EDGE + INNER, 0.9, seed + 4, 0.8); pen.line(EDGE + 16, b - INNER, r - 10, b - INNER, 0.9, seed + 5, 0.8);
  pen.ink(c, color, 1, 0.6);
}

export const picture = (path: string): string => `${import.meta.env.BASE_URL}${path}`;

/** `look`: ek sınıf; `image` boşsa kart düz lacivert zemindir. */
export class Card {
  readonly el: HTMLButtonElement; readonly name: HTMLElement; readonly sub: HTMLElement;
  private readonly calm: Sheet; private readonly lit: Sheet;

  constructor(parent: Element, key: string, name: string, sub: string, image: string, act: () => void, private readonly seed: number, look = '') {
    const el = this.el = h('button', `tile ${look}`, '', parent); el.dataset.key = key; el.onclick = act;
    const view = h('span', 'view', '', el); if (image) { const img = h('img', '', '', view); img.alt = ''; img.decoding = 'async'; img.src = picture(image); }
    this.calm = new Sheet(el, 'edge'); this.lit = new Sheet(el, 'edge lit');
    const words = h('span', 'words', '', el); this.name = h('span', 'display', name, words); this.sub = h('span', 'sub', sub, words);
  }
  /** Boyu yerleşim verir; çerçeve ona göre yeniden çekilir. */
  fit(): void {
    const w = this.el.offsetWidth, tall = this.el.offsetHeight; if (!w || !this.calm.fit(w, tall)) return;
    this.lit.fit(w, tall); frame(this.calm, CHALK, WEIGHT.calm, this.seed); frame(this.lit, GOLD, WEIGHT.lit, this.seed);
  }
}
