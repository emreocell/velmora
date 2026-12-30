/** Salonun listesi: odalar ya da turnuvalar. Şifre satırın içinde sorulur, ret de aynı satırda söylenir. */
import type { Localized } from '../../contracts';
import { PASSWORD_LENGTH, type Entry } from '../../salon/protocol';
import type { Shell } from '../../ui';
import { glyph } from '../../ui/glyphs';
import { CHALK, Sheet, h, hash, pen, type Drawing } from '../../ui/ink';
import { GOLD, field } from './front';
import { SALON } from './salonText';
import { WORDS, sumOf } from './text';

/** Listenin gösterdiği ve istediği. Şifre ve söz yalnız dokunulan satırdadır. */
export interface Stall {
  readonly entries: readonly Entry[];
  /** Dokunulan satır; yoksa boş. */ readonly picked: string;
  readonly said: Localized | null; readonly warn: boolean;
  /** Şifre soruluyor. */ readonly asks: boolean; /** Karşılık bekleniyor. */ readonly busy: boolean;
  choose(entry: Entry): void; give(password: string): void;
}

/** Işığı yanan kapı: girilebilen oda. Parmaklı kapı: boş salon. Kilit: şifreli olan. */
const LIT: Drawing = { path: 'M16 92 L16 42 A34 34 0 0 1 84 42 L84 92 M4 94 L96 94 M50 32 C52 52 56 56 72 58 C56 60 52 64 50 84 C48 64 44 60 28 58 C44 56 48 52 50 32' };
export const DOOR: Drawing = { path: 'M18 92 L18 42 A32 32 0 0 1 82 42 L82 92 M4 94 L96 94 M39 13 L39 92 M61 13 L61 92 M18 38 L82 38 M18 72 L82 72 M70 54 L70 60' };
const LOCK: Drawing = { path: 'M22 46 L78 46 L74 92 L26 92 L22 46 M34 46 L34 30 A16 16 0 0 1 66 30 L66 46 M50 60 L50 76' };
const SIGN = 40, RULE_H = 8, PASS_W = 170;

class Row {
  readonly el = h('div', 'item'); entry!: Entry;
  private readonly button = h('button', 'entry', '', this.el); private readonly sign = new Sheet(this.button, 'icon');
  private readonly name = h('span', 'display', '', this.button); private readonly seats = h('span', 'seats', '', this.button); private readonly sum = h('span', 'sum', '', this.button);
  private readonly ask = h('div', 'row pass', '', this.el); private readonly input: HTMLInputElement; private readonly enter: HTMLButtonElement;
  private readonly line = h('p', 'said', '', this.el); private readonly rule = new Sheet(this.el, 'rule');
  private stamp = ''; private drawn = '';

  constructor(private readonly shell: Shell, private readonly stall: Stall, key: string, id: string) {
    const { text } = shell; this.button.dataset.key = `${key}-${id}`; this.button.onclick = () => { stall.choose(this.entry); };
    h('span', 'label', text(SALON.password), this.ask); this.input = field(this.ask, `${key}-pass`, text(SALON.password), '', PASS_W, 'secret'); this.input.maxLength = PASSWORD_LENGTH;
    this.enter = h('button', 'display', text(WORDS.enter), this.ask); this.enter.dataset.key = `${key}-enter`; this.enter.onclick = () => this.give();
    this.input.onkeydown = (e) => { if (e.key === 'Enter') this.give(); else if (e.key === 'Escape') this.button.focus(); };
    this.line.setAttribute('role', 'status'); this.sign.fit(SIGN, SIGN);
  }
  private give(): void { if (this.input.value && !this.stall.busy) this.stall.give(this.input.value); }

  show(entry: Entry, width: number): void {
    this.entry = entry; const { shell: { text }, stall } = this, mine = stall.picked === entry.id, asks = mine && stall.asks, said = mine && stall.said ? text(stall.said) : '', off = mine && stall.busy;
    const stamp = `${entry.name}${entry.locked}${entry.taken}${entry.seats}${Object.values(entry.terms).join()}${asks}${off}${said}`; if (width !== this.rule.w) this.underline(width);
    if (stamp === this.stamp) return; this.stamp = stamp;
    this.name.textContent = entry.name; this.sum.textContent = text(sumOf(entry.terms)); this.seats.textContent = entry.seats > 2 ? `${entry.taken}/${entry.seats}` : '';
    this.button.setAttribute('aria-label', `${entry.name}${entry.locked ? `, ${text(SALON.locked)}` : ''}. ${this.seats.textContent} ${this.sum.textContent}`);
    const sign = `${entry.locked}`; if (sign !== this.drawn) { this.drawn = sign; pen.glyph(glyph(entry.locked ? LOCK : LIT), SIGN / 2, SIGN / 2, SIGN * 0.78, 2.3); pen.ink(this.sign.clear(), entry.locked ? CHALK : GOLD); }
    this.el.classList.toggle('picked', mine); this.line.textContent = said; this.line.hidden = !said; this.line.classList.toggle('warn', mine && stall.warn);
    const fresh = asks && this.ask.hidden; this.ask.hidden = !asks; this.input.disabled = this.enter.disabled = off;
    if (fresh) { this.input.value = ''; this.input.focus(); }
  }
  /** Satırın altındaki ince tebeşir çizgisi. */
  private underline(width: number): void { this.rule.fit(width, RULE_H); pen.line(2, RULE_H / 2, width - 4, RULE_H / 2, 1.5, Math.floor(hash(this.entry.name.length + this.entry.id.charCodeAt(0)) * 90), 1.2); pen.ink(this.rule.clear(), CHALK, 0.5, 0.6); }
}

export class List {
  readonly el: HTMLElement; private readonly rows = new Map<string, Row>(); private width = 0;
  constructor(parent: Element, private readonly shell: Shell, private readonly stall: Stall, private readonly key: string) { this.el = h('div', 'entries body', '', parent); }
  fit(width: number): void { this.width = width; this.el.style.width = `${width}px`; }
  /** Dokunulan satır, odası listeden düşse de sözü bitene dek kalır. */
  update(): void {
    const { rows, stall, el } = this; for (const id of rows.keys()) if (id !== stall.picked && !has(stall.entries, id)) { rows.get(id)!.el.remove(); rows.delete(id); }
    let at = 0; for (const e of stall.entries) {
      let row = rows.get(e.id); if (!row) rows.set(e.id, row = new Row(this.shell, stall, this.key, e.id)); row.show(e, this.width);
      if (!row.el.isConnected) el.insertBefore(row.el, el.children[at] ?? null); at++;
    }
    const left = rows.get(stall.picked); if (left && !has(stall.entries, stall.picked)) left.show(left.entry, this.width);
  }
  get empty(): boolean { return this.rows.size === 0; }
}
const has = (entries: readonly Entry[], id: string): boolean => { for (const e of entries) if (e.id === id) return true; return false; };
