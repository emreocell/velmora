/** Arena seçimi: oyundan çekilmiş dört küçük resim, adları ve seçilenin sözü. Resimler oda açılınca iner. */
import type { Shell } from '../../ui';
import { CHALK, Sheet, h, pen } from '../../ui/ink';
import { SIGNS, glyph } from '../../ui/glyphs';
import { ARENAS, alwaysFlies, type ArenaId, type Terms } from '../terms';
import { GOLD } from './front';
import { ARENA_SAID, RULES } from './text';

/** Çerçevenin tuvali, px; resimle birlikte küçülür. */
const FRAME = { w: 124, h: 74, edge: 4 }, STAR = 20;
const pictureOf = (id: ArenaId): string => `${import.meta.env.BASE_URL}img/arena/${id}.avif`;

/** Tebeşirle çekilmiş dört kenar; köşelerde uçlar birbirini hafifçe geçer. */
function frame(sheet: Sheet, color: string, weight: number, seed: number): void {
  const { w, h: tall, edge } = FRAME, r = w - edge, b = tall - edge, c = sheet.clear();
  pen.line(1, edge, w - 2, edge, weight, seed, 0.8); pen.line(r, 1, r, tall - 2, weight, seed + 1, 0.8); pen.line(w - 1, b, 2, b, weight, seed + 2, 0.8); pen.line(edge, tall - 1, edge, 2, weight, seed + 3, 0.8);
  pen.ink(c, color);
}

export class ArenaPicker {
  /** Özet satırındaki resim: konuk da robotla oynayan da kuralları açmadan nerede olduğunu görür. */ private readonly here: HTMLImageElement | null = null;
  private readonly said: HTMLElement;
  private readonly picks: { id: ArenaId; button: HTMLButtonElement; picture: HTMLImageElement; edge: Sheet; star: Sheet }[];

  constructor(pane: Element, private readonly shell: Shell, private readonly key: string, pick: (id: ArenaId) => void, summary?: Element) {
    const { text } = shell; if (summary) { this.here = h('img', 'here'); this.here.alt = ''; summary.insertBefore(this.here, summary.querySelector('.sum')); }
    const row = h('div', 'row picks arenas', '', pane), label = text(RULES.arena.label); row.setAttribute('role', 'radiogroup'); row.setAttribute('aria-label', label); h('span', 'label', label, row); const shelf = h('div', 'shelf', '', row);
    this.picks = ARENAS.map((id, i) => {
      const button = h('button', 'pick arena', '', shelf), view = h('span', 'view', '', button), picture = h('img', '', '', view); picture.alt = ''; button.setAttribute('role', 'radio');
      const edge = new Sheet(view, 'edge'), star = new Sheet(view, 'star'); edge.fit(FRAME.w, FRAME.h); star.fit(STAR, STAR); pen.glyph(glyph(SIGNS.star), STAR / 2, STAR / 2, STAR * 0.75, 2); pen.ink(star.clear(), GOLD);
      h('span', 'name', text(RULES.arena.said[i]![0]), button); button.onclick = () => pick(id); return { id, button, picture, edge, star };
    });
    this.said = h('p', 'line said', '', pane);
  }
  /** Oda açıldı. */
  load(): void { for (const { id, picture } of this.picks) if (!picture.src) picture.src = pictureOf(id); }
  show({ arena }: Terms, owner: boolean): void {
    if (this.here) this.here.src = pictureOf(arena); this.said.textContent = this.shell.text(ARENA_SAID[arena]);
    this.picks.forEach(({ id, button, edge }, i) => {
      const chosen = id === arena; button.setAttribute('aria-checked', String(chosen)); button.disabled = !owner; if (owner) button.dataset.key = `${this.key}-${id}`; else delete button.dataset.key;
      frame(edge, chosen ? GOLD : CHALK, chosen ? 3 : 1.6, i * 5 + 2);
    });
  }
}
/** Kural satırı bu arenada seçilebilir mi? */
export const settles = (key: keyof Terms, { arena }: Terms): boolean => key !== 'fly' || !alwaysFlies(arena);
