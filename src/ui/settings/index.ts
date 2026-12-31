/** Ayarlar: solda üç bölüm, sağda yalnız seçili bölümün içi. Hikâye ve düello aynı ekranı açar. */
import type { Quality } from '../../contracts';
import type { Command } from '../../core/bindings';
import type { Settings, Shell, View } from '..';
import { capture } from '../capture';
import { gaugeOf } from '../gauge';
import { SIGNS, glyph } from '../glyphs';
import { CHALK, Sheet, Written, h, pen } from '../ink';
import { LANGUAGE_NAMES, QUALITY_NAMES, TEXT } from '../metin';
import { Page, wash } from '../page';
import { Controls } from './controls';
import { KeysPane } from './keys';
import { GAUGE, GAUGE_NAMES, HINTS, SECTIONS, STATS, TEXT_SIZE, TEXT_SIZE_NAMES, type Section } from './text';

export { slider } from './controls';

/** Ekranı açan oyunda olmayanlar ve ona özgü uyarı. */
export interface Scope { commands: ReadonlySet<Command>; rows: ReadonlySet<keyof Settings>; /** Boşsa yazılmaz. */ note(): string }
const EVERYTHING: Scope = { commands: new Set(), rows: new Set(), note: () => '' };
const STAGGER = 0.045, STAR = 20, RULE_W = 14, RULE_H = 630, /** Bundan alçak pencerede (yatay telefon) tuşlar kayar. */ LOW = 560;
/** Zeminin fırça yoğunluğu, ortada ve kenarda; altında düz mürekkep durur (ui.css). */
const COVER = 0.62, EDGE = 0.12;

/** Dil değişince ekran yeniden kurulur; açık bölüm akılda kalır. */
let section: Section = 'game';

export class SettingsScreen extends Page {
  private readonly back = new Sheet(this.el, 'wash');
  private readonly side: HTMLElement; private readonly tabs: HTMLElement; private readonly rule: Sheet; private readonly body: HTMLElement; private readonly note: HTMLElement;
  private readonly buttons = new Map<Section, HTMLButtonElement>(); private readonly panes = new Map<Section, HTMLElement>();
  private readonly controls: Controls; private readonly keys: KeysPane; private readonly shown: Written;

  constructor(shell: Shell, private readonly scope: Scope = EVERYTHING) {
    super(shell, 'settings');
    const { text } = shell;
    this.side = h('div', 'side', '', this.el);
    this.write(h('h2', 'display chalky screen-title', text(TEXT.settings), this.side), 0.03);
    this.tabs = h('div', 'tabs', '', this.side); this.tabs.setAttribute('role', 'tablist');
    SECTIONS.forEach(([id, name], i) => {
      const b = this.write(h('button', 'tab display', '', this.tabs), 0.08 + i * STAGGER), star = new Sheet(b, 'star'); h('span', '', text(name), b);
      star.fit(STAR, STAR); pen.glyph(glyph(SIGNS.star), STAR / 2, STAR / 2, 15, 2); pen.ink(star.clear());
      b.dataset.key = `section-${id}`; b.setAttribute('role', 'tab'); b.onclick = () => this.turn(id);
      // Fareyle üstünden geçmek bölüm açmaz; klavye ve kol gezerken açar.
      b.onfocus = () => { if (!b.matches(':hover')) this.turn(id); };
      this.buttons.set(id, b);
    });
    const back = this.write(h('button', 'back', text(TEXT.back), this.side), 0.3);
    back.dataset.key = 'back'; back.onclick = shell.back;

    this.rule = new Sheet(this.el, 'rule');
    this.body = h('div', 'body', '', this.el); this.shown = new Written(this.body, 0.3);
    this.note = h('p', 'note', '', this.body); this.note.setAttribute('role', 'status'); this.note.hidden = true;
    this.controls = new Controls(shell);
    this.fillGame(this.pane('game')); this.fillLook(this.pane('look'));
    this.keys = new KeysPane(shell, this.pane('keys'), scope.commands);
    this.show(); this.enlarge();
  }
  dispose(): void { this.keys.leave(); }
  /** Sınıf burada kurulur: düello da aynı ekranı açar. */
  private enlarge(): void { this.shell.root.classList.toggle('big', this.shell.model.settings.textSize === 'large'); }

  protected compose(v: View): void {
    if (this.back.fit(v.w, v.h)) wash(this.back.clear(), v.w, v.h, 17, (u) => COVER + (EDGE - COVER) * Math.abs(u * 2 - 1));
    this.el.classList.toggle('low', v.h < LOW); this.tabs.classList.toggle('row', v.narrow); this.tabs.setAttribute('aria-orientation', v.narrow ? 'horizontal' : 'vertical');
    for (const el of [this.side, this.body]) el.classList.toggle('wing', !v.narrow);
    const tall = v.narrow ? 0 : Math.round(Math.min(v.h * 0.86, RULE_H * Math.max(0.95, v.k)));
    this.rule.el.hidden = !tall;
    if (tall && this.rule.fit(RULE_W, tall)) { pen.line(RULE_W / 2, 6, RULE_W / 2 + 1, tall - 6, 2, 4, 2.2); pen.ink(this.rule.clear(), CHALK, 0.55, 0.4); }
    this.keys.compose(v);
  }
  protected override opened(): void { this.controls.redraw(); this.keys.open(); this.body.scrollTop = 0; this.shown.restart(); }
  override update(dt: number, v: View): void {
    // Maçın sonu ekranı kendiliğinden değiştirebilir.
    if (this.shell.model.screen !== 'settings' && capture.on) capture.cancel();
    super.update(dt, v);
  }
  protected override tick(dt: number): void {
    this.shown.shown = this.age > 0.12; this.shown.update(dt);
    this.controls.update(dt); this.keys.update(dt);
    const note = this.scope.note(); if (this.note.textContent !== note) { this.note.textContent = note; this.note.hidden = !note; }
  }

  private pane(id: Section): HTMLElement { const el = h('div', `pane ${id}`, '', this.body); el.setAttribute('role', 'tabpanel'); this.panes.set(id, el); return el; }
  private turn(to: Section): void {
    if (to === section) return;
    section = to; this.keys.leave(); if (to === 'keys') this.keys.open();
    this.controls.redraw(); this.body.scrollTop = 0; this.shown.restart(); this.show();
  }
  private show(): void {
    for (const [id, el] of this.panes) el.hidden = id !== section;
    for (const [id, b] of this.buttons) b.setAttribute('aria-selected', String(id === section));
  }

  private fillGame(el: HTMLElement): void {
    const { controls, scope, shell: { model: { settings: s } } } = this;
    controls.choice(el, 'lang', TEXT.language, (['tr', 'en'] as const).map((l) => [l, LANGUAGE_NAMES[l]] as const), s.lang, (l) => { s.lang = l; });
    controls.range(el, 'mouse', TEXT.mouse);
    for (const [key, name, hint] of [['shake', TEXT.shake, HINTS.shake], ['reducedMotion', TEXT.calm, HINTS.calm], ['numbers', TEXT.numbers, HINTS.numbers], ['tiring', TEXT.tiring, HINTS.tiring], ['slowHold', TEXT.slowHold, HINTS.slowHold], ['stats', STATS, HINTS.stats]] as const) if (!scope.rows.has(key)) controls.toggle(el, key, name, hint);
  }
  private fillLook(el: HTMLElement): void {
    const { controls, shell: { text, model: { settings: s } } } = this;
    controls.choice<Quality>(el, 'quality', TEXT.quality, (['low', 'mid', 'high', 'ultra'] as const).map((q) => [q, text(QUALITY_NAMES[q])] as const), s.quality, (q) => { s.quality = q; }, HINTS.quality);
    controls.choice(el, 'gauge', GAUGE, (['off', 'fps', 'full'] as const).map((g) => [g, text(GAUGE_NAMES[g])] as const), gaugeOf(s.gauge), (g) => { s.gauge = g; }, HINTS.gauge);
    controls.choice(el, 'textSize', TEXT_SIZE, (['normal', 'large'] as const).map((z) => [z, text(TEXT_SIZE_NAMES[z])] as const), s.textSize ?? 'normal', (z) => { s.textSize = z; this.enlarge(); });
    controls.range(el, 'music', TEXT.music); controls.range(el, 'effects', TEXT.effects); controls.range(el, 'ambience', TEXT.ambience);
  }
}
