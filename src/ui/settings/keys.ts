/** Tuşlar: üstte büyüler, altta üç küme. Basılan satır yeni tuşunu bekler; tuş başka bir işinse ikisi yer değiştirir ve birlikte yanar. */
import { bindings, refusal, DEFAULT_CODES, type Command } from '../../core/bindings';
import { keyName, keyNames, keysVersion, padName } from '../../core/keyNames';
import type { Localized } from '../../contracts';
import type { Shell, View } from '..';
import { capture } from '../capture';
import { GRAND, SIGNS, SPELLS, glyph } from '../glyphs';
import { CHALK, ELEMENTS, ELEMENT_COLOR, Sheet, dab, h, pen } from '../ink';
import { COMMAND_TEXT, GROUPS, KEY_TEXT, REFUSALS } from './text';

const SEAL = 84, SEAL_SMALL = 58, UNDO = 24, GLOW_SECONDS = 1.8, /** Beklerken yanıp sönme hızı, rad/sn. */ PULSE = 4.5;
interface Item { command: Command; button: HTMLButtonElement; key: HTMLElement; pad: HTMLElement; undo: HTMLButtonElement; seal: Sheet | null }

export class KeysPane {
  readonly el: HTMLElement;
  private readonly items: Item[] = [];
  private readonly said: HTMLElement; private readonly all: HTMLButtonElement;
  private waiting: Command | null = null; private lit: readonly Command[] = []; private glow = 0; private age = 0; private shown = -1; private padId = '';

  constructor(private readonly shell: Shell, parent: Element, absent: ReadonlySet<Command>) {
    const { text } = shell;
    this.el = h('div', 'keys free', '', parent);
    this.said = h('p', 'said', '', this.el); this.said.setAttribute('role', 'status');
    const spells = h('section', 'spells-keys', '', this.el), head = h('h3', 'display', text(KEY_TEXT.spells), spells);
    h('small', '', text(KEY_TEXT.hold), head);
    const row = h('div', 'seals', '', spells);
    for (const c of [...ELEMENTS, 'seal'] as const) this.add(row, c, true);
    const groups = h('div', 'groups', '', this.el);
    for (const { name, commands } of GROUPS) {
      const box = h('section', '', '', groups); h('h3', 'display', text(name), box);
      for (const c of commands) if (!absent.has(c)) this.add(box, c, false);
      if (box.childElementCount === 1) box.remove();
      else if (commands.includes('attack')) { const wheel = h('p', 'binding fixed', '', box); h('span', 'what', text(KEY_TEXT.zoom), wheel); h('kbd', '', text(KEY_TEXT.wheel), wheel); }
    }
    this.all = h('button', 'all', text(KEY_TEXT.all), this.el); this.all.dataset.key = 'keys-all';
    this.all.onclick = () => { bindings.reset(); this.store([]); this.say(text(KEY_TEXT.restored)); };
  }

  compose(v: View): void {
    const size = v.narrow || v.h < 560 ? SEAL_SMALL : Math.round(SEAL * Math.max(0.9, v.k)), { weapon } = this.shell.model;
    for (const { command, seal } of this.items) {
      if (!seal) continue;
      const m = size / 2, element = ELEMENTS.find((e) => e === command);
      seal.fit(size, size); const c = seal.clear();
      dab(c, m, m, m * 0.94, 0.8, command.length); pen.circle(m, m, m * 0.86, 1.8, command.length + 3); pen.ink(c);
      pen.glyph(glyph(element ? SPELLS[weapon][element] : GRAND[weapon]), m, m, size * 0.56, 2.7); pen.ink(c, element ? ELEMENT_COLOR[element] : CHALK);
    }
    this.shown = -1;
  }
  open(): void { void keyNames.read(); this.quiet(); }
  /** Ekran kapandı ya da bölüm değişti. */
  leave(): void { if (this.waiting) capture.cancel(); this.glow = 0; this.paint(); }

  update(dt: number): void {
    this.age += dt;
    const id = navigator.getGamepads?.().find((p) => p)?.id ?? '';
    if (id !== this.padId || keysVersion() !== this.shown) { this.padId = id; this.shown = keysVersion(); this.spell(); }
    if (this.glow > 0) { this.glow = Math.max(0, this.glow - dt / GLOW_SECONDS); this.paint(); }
    if (this.waiting) this.itemOf(this.waiting).key.style.opacity = this.shell.model.settings.reducedMotion ? '1' : (0.72 + 0.28 * Math.sin(this.age * PULSE)).toFixed(2);
  }

  private add(parent: Element, command: Command, large: boolean): void {
    const { text } = this.shell, [name, more] = COMMAND_TEXT[command], row = h('div', large ? 'binding seal' : 'binding', '', parent), button = h('button', 'bind', '', row);
    button.dataset.key = `key-${command}`;
    const seal = large ? new Sheet(button, '') : null, what = h('span', 'what', '', button);
    h('span', '', text(name), what); if (more) h('small', '', text(more), what);
    const caps = h('span', 'caps', '', button), pad = h('small', 'pad', '', caps), key = h('kbd', '', '', caps);
    if (large && command !== 'seal') row.style.setProperty('--hue', ELEMENT_COLOR[command as (typeof ELEMENTS)[number]]);
    button.onclick = () => this.wait(command);
    const undo = h('button', 'undo', '', row), arrow = new Sheet(undo, ''); undo.dataset.key = `undo-${command}`; undo.title = text(KEY_TEXT.back); undo.setAttribute('aria-label', `${text(name)}: ${text(KEY_TEXT.back)}`);
    arrow.fit(UNDO, UNDO); pen.glyph(glyph(SIGNS.undo), UNDO / 2, UNDO / 2, UNDO * 0.8, 2); pen.ink(arrow.clear());
    undo.onclick = () => { this.give(command, DEFAULT_CODES[command]); button.focus({ preventScroll: true }); };
    this.items.push({ command, button, key, pad, undo, seal });
  }

  private wait(command: Command): void {
    capture.listen({
      take: (code) => { const no = refusal(code); if (no) { this.say(this.shell.text(REFUSALS[no]), true); return false; } this.give(command, code); return true; },
      done: () => { this.waiting = null; this.itemOf(command).key.style.opacity = ''; this.el.classList.remove('waiting'); if (this.said.dataset.wait) this.quiet(); this.shown = -1; },
    });
    this.waiting = command; this.age = 0; this.shown = -1; this.el.classList.add('waiting');
    this.say(this.fill(KEY_TEXT.waiting, { iş: this.name(command) })); this.said.dataset.wait = '1';
  }
  private give(command: Command, code: string): void {
    const same = bindings.codeOf(command) === code, other = bindings.assign(command, code), { lang } = this.shell.model.settings, tuş = keyName(command, lang), iş = this.name(command);
    this.store(other ? [command, other] : [command]);
    this.say(same ? this.fill(KEY_TEXT.same, { iş, tuş }) : other ? this.fill(KEY_TEXT.swapped, { iş, tuş, öteki: this.name(other), eski: keyName(other, lang) }) : this.fill(KEY_TEXT.given, { iş, tuş }));
  }
  private store(lit: readonly Command[]): void {
    const { settings } = this.shell.model;
    settings.keys = bindings.save(); settings.keyNames = keyNames.save();
    this.lit = lit; this.glow = lit.length ? 1 : 0; this.paint(); this.shell.apply();
  }

  private itemOf(c: Command): Item { return this.items.find((i) => i.command === c)!; }
  private name(c: Command): string { return this.shell.text(COMMAND_TEXT[c][0]); }
  private fill(l: Localized, words: Record<string, string>): string { return this.shell.text(l).replace(/\{([^}]+)\}/g, (_, k: string) => words[k] ?? ''); }
  private say(line: string, warn = false): void { this.said.textContent = line; this.said.classList.toggle('warn', warn); delete this.said.dataset.wait; if (warn) this.said.dataset.wait = '1'; }
  private quiet(): void { const { model, text } = this.shell; this.say(text(model.touch ? KEY_TEXT.phone : KEY_TEXT.start)); }
  /** Tuş adlarını, kol düğmelerini ve dönüş oklarını yazar. */
  private spell(): void {
    const { text, model: { settings: { lang } } } = this.shell;
    for (const { command, key, pad, undo, button } of this.items) {
      const wait = command === this.waiting, name = keyName(command, lang);
      key.textContent = wait ? text(KEY_TEXT.press) : name; button.classList.toggle('wait', wait); button.setAttribute('aria-label', `${this.name(command)}: ${name}`);
      pad.textContent = this.padId ? padName(command, this.padId) : ''; undo.classList.toggle('off', bindings.isDefault(command)); undo.disabled = bindings.isDefault(command);
    }
    this.all.classList.toggle('off', bindings.untouched); this.all.disabled = bindings.untouched;
  }
  private paint(): void { for (const { command, button } of this.items) button.style.setProperty('--lit', this.lit.includes(command) ? this.glow.toFixed(2) : '0'); }
}
