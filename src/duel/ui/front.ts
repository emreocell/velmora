/** Düello ekranlarının oyundan gördüğü ve istediği. */
import type { Screen, View } from '../../ui';
import { CHALK, Sheet, h, pen } from '../../ui/ink';
import { SIGNS, glyph } from '../../ui/glyphs';
import type { Drawing } from '../../ui/ink';
import type { Bout } from '../bout';
import type { Meetup } from '../meet';
import type { Gear } from '../protocol';
import type { Session } from '../session';
import type { Terms } from '../terms';

export interface Profile { name: string; gear: Gear; /** Açtığım odaların kuralları. */ terms: Terms }
export interface Front {
  readonly session: Session;
  /** Rakip bul, açık odalar, turnuva. */ readonly meet: Meetup;
  /** Oyun kurulana dek boş. */ readonly bout: Bout | null;
  /** Yeni arena kuruluyor. */ readonly moving: boolean;
  readonly profile: Profile;
  /** Arkadaşın bağlantısıyla gelen kod. */ readonly invited: string; /** Bağlantıyla çağrılan turnuvanın kodu. */ readonly summoned: string;
  /** Odanın ve turnuvanın bağlantısı. */ link(code: string): string; cupLink(code: string): string;
  /** Ad ya da donanım değişti: saklanır, giyilir. */ keep(): void;
  /** Odayı kuran kural değiştirdi: saklanır, sunucuya gider. */ rule(terms: Terms): void;
  /** Hazırlığın yazısı soldan ekranın bu payını kaplar; kahramanlar gerisinde durur. */ clear(text: number): void;
  /** Ağaç açık: bakış göğe kalkar. */ sky(on: boolean): void;
  /** Hikâyenin ana ekranına döner. */ home(): void;
}

/** Düellonun kendi ekranları; ortak `Screen` türüne eklenmeden onun yerine geçer. */
export const DUEL = { entry: 'duel' as Screen, room: 'duel-room' as Screen, end: 'duel-end' as Screen, vow: 'duel-vow' as Screen, find: 'duel-find' as Screen, rooms: 'duel-rooms' as Screen, cups: 'duel-cups' as Screen, cup: 'duel-cup' as Screen };

const SIGN = 34;
export const GOLD = '#FFD45C';

/** Seçim satırı: işaret (varsa), ad ve seçilenin yanında tebeşir yıldızı. `value` birden çok seçiliyse dizidir; `open` değilse satır yalnız okunur. */
export function picks<T extends string>(parent: Element, key: string, label: string, options: readonly { id: T; name: string; sign?: Drawing }[], value: () => T | readonly T[], pick: (id: T) => void, open: () => boolean = () => true): { el: HTMLElement; show(): void } {
  const el = h('div', options.some((o) => o.sign) ? 'row picks' : 'row picks short', '', parent); const many = Array.isArray(value()); el.setAttribute('role', many ? 'group' : 'radiogroup'); el.setAttribute('aria-label', label); h('span', 'label', label, el);
  const buttons = options.map(({ id, name, sign }) => {
    const b = h('button', 'pick', '', el), star = new Sheet(b, 'star'); b.setAttribute('role', many ? 'checkbox' : 'radio');
    if (sign) { const icon = new Sheet(b, 'icon'); icon.fit(SIGN, SIGN); pen.glyph(glyph(sign), SIGN / 2, SIGN / 2, SIGN * 0.8, 1.9); pen.ink(icon.clear()); }
    h('span', '', name, b); star.fit(20, 20); pen.glyph(glyph(SIGNS.star), 10, 10, 15, 2); pen.ink(star.clear(), GOLD);
    b.onclick = () => { pick(id); show(); }; return { b, id, at: `${key}-${id}` };
  });
  const show = (): void => {
    const now = value(), free = open(); el.classList.toggle('read', !free);
    for (const { b, id, at } of buttons) { b.setAttribute('aria-checked', String(Array.isArray(now) ? now.includes(id) : id === now)); if (free) b.dataset.key = at; else delete b.dataset.key; b.disabled = !free; }
  };
  show(); return { el, show };
}

/** Yazı sütununun sağ kenarı, px; dar ekranda yazı boydan boyadır, kahramanlar arkasında ortada durur. */
export const edgeOf = (column: HTMLElement, v: View): number => (v.narrow ? 0 : column.offsetLeft + column.offsetWidth);

/** Tur yıldızı: alınmışsa altın ve dolgun, alınmamışsa ince halka. */
export function tally(c: CanvasRenderingContext2D, x: number, y: number, size: number, won: number, most: number, dir: 1 | -1): void {
  for (let i = 0; i < most; i++) {
    const at = x + dir * i * size * 1.25;
    if (i < won) { pen.circle(at, y, size * 0.44, 1.5, i + 2); pen.glyph(glyph(SIGNS.star), at, y, size, 2.8); pen.ink(c, GOLD); } else { pen.circle(at, y, size * 0.32, 1.7, i + 7); pen.ink(c, CHALK, 0.7); }
  }
}

/** Metin girişi: altında kesik tebeşir çizgisi; seçilince arayüzün çizgisi üstüne çekilir. */
export function field(parent: Element, key: string, label: string, hint: string, width: number, className: string): HTMLInputElement {
  const box = h('span', `field ${className}`, '', parent), input = h('input', '', '', box), line = new Sheet(box, ''); input.dataset.key = key; input.setAttribute('aria-label', label);
  Object.assign(input, { type: 'text', placeholder: hint, autocomplete: 'off', spellcheck: false }); box.style.width = `${width}px`; line.fit(width, 10);
  for (let x = 4; x < width - 6; x += 11) pen.line(x, 5, x + 5, 5, 1.7, x, 0.4); pen.ink(line.clear(), CHALK, 0.75); return input;
}
export const typing = (at: Element | null): at is HTMLInputElement => at instanceof HTMLInputElement && at.type === 'text';
