/** Ayar satırları: solda ad ve kısa açıklama, sağda sürgü, seçenek ya da anahtar. */
import type { Localized } from '../../contracts';
import type { Settings, Shell } from '..';
import { SIGNS, glyph } from '../glyphs';
import { CHALK, Sheet, TAU, approach, h, pen } from '../ink';

const SLIDER_W = 250, SLIDER_H = 36, SLIDER_PAD = 12, TOGGLE = 40;

/** Çizgi üstünde düğüm; gerçek `input` görünmez olarak üstünde durur. */
export function slider(parent: Element, key: string, name: string, value: number, set: (v: number) => void): HTMLInputElement {
  const box = h('div', 'slider', '', parent), sheet = new Sheet(box, ''), input = h('input', '', '', box);
  Object.assign(input, { type: 'range', min: '0', max: '1', step: '0.05', value: String(value) });
  input.dataset.key = key; input.setAttribute('aria-label', name);
  sheet.fit(SLIDER_W, SLIDER_H);
  const draw = (): void => {
    const c = sheet.clear(), v = Number(input.value), y = SLIDER_H / 2, x = SLIDER_PAD + v * (SLIDER_W - SLIDER_PAD * 2);
    for (let d = x + 14; d < SLIDER_W - SLIDER_PAD; d += 9) pen.line(d, y, d + 3, y, 1.8, d | 0, 0);
    pen.ink(c, CHALK, 0.7);
    if (x > SLIDER_PAD + 9) { pen.line(2, y + 1, x - 7, y, 3, 5, 1.6); pen.line(8, y + 5, x - 16, y + 4, 1.3, 9, 1); }
    pen.circle(x, y, 7, 2.2, 3); pen.circle(x, y, 1.8, 2, 4); pen.ink(c);
  };
  input.oninput = () => { draw(); set(Number(input.value)); };
  draw();
  return input;
}

type Levels = 'music' | 'effects' | 'ambience' | 'mouse';
type Flags = 'shake' | 'reducedMotion' | 'numbers' | 'tiring' | 'slowHold' | 'stats';

export class Controls {
  private readonly toggles: { sheet: Sheet; value: () => boolean; p: number }[] = [];
  constructor(private readonly shell: Shell) {}

  range(parent: Element, key: Levels, name: Localized, hint?: Localized): void {
    const { settings } = this.shell.model, { el, label } = this.row(parent, name, hint);
    slider(el, key, label, settings[key], (v) => { settings[key] = v; this.shell.apply(); });
  }
  choice<T extends string>(parent: Element, key: string, name: Localized, options: readonly (readonly [T, string])[], value: T, set: (v: T) => void, hint?: Localized): void {
    const { el } = this.row(parent, name, hint), box = h('div', 'options', '', el), buttons: HTMLButtonElement[] = [];
    el.setAttribute('role', 'radiogroup');
    for (const [id, text] of options) {
      const b = h('button', '', text, box); b.dataset.key = `${key}-${id}`; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(id === value));
      const star = new Sheet(b, 'star'); star.fit(20, 20); pen.glyph(glyph(SIGNS.star), 10, 10, 15, 2); pen.ink(star.clear());
      b.onclick = () => { for (const o of buttons) o.setAttribute('aria-checked', String(o === b)); set(id); this.shell.apply(); };
      buttons.push(b);
    }
  }
  toggle(parent: Element, key: Flags, name: Localized, hint?: Localized): void {
    const settings: Settings = this.shell.model.settings, value = (): boolean => settings[key] ?? true, { el, label } = this.row(parent, name, hint), b = h('button', 'toggle', '', el), sheet = new Sheet(b, '');
    sheet.fit(TOGGLE, TOGGLE); b.dataset.key = key; b.setAttribute('role', 'switch'); b.setAttribute('aria-label', label); b.setAttribute('aria-checked', String(value()));
    b.onclick = () => { settings[key] = !value(); b.setAttribute('aria-checked', String(value())); this.shell.apply(); };
    this.toggles.push({ sheet, value, p: 0 });
  }
  /** Çemberler baştan çizilsin. */
  redraw(): void { for (const t of this.toggles) t.p = 0; }
  update(dt: number): void {
    for (const t of this.toggles) { const to = t.value() ? 1 : 0.62; if (t.p !== to) { t.p = approach(t.p, to, dt, 0.4); this.draw(t.sheet, t.p, t.value()); } }
  }

  private row(parent: Element, name: Localized, hint?: Localized): { el: HTMLElement; label: string } {
    const { text } = this.shell, label = text(name), el = h('div', 'row', '', parent), words = h('div', 'label', '', el);
    el.setAttribute('role', 'group'); el.setAttribute('aria-label', label);
    h('span', '', label, words); if (hint) h('small', '', text(hint), words);
    return { el, label };
  }
  /** Açık: kapanmış çember ve yıldız. Kapalı: yarım kalmış çember. */
  private draw(sheet: Sheet, p: number, on: boolean): void {
    const c = sheet.clear(), m = TOGGLE / 2, start = -TAU * 0.1;
    pen.arc(m, m, 13, 13, start, start - TAU * p * 1.02, 2.3, 6, 0.8); if (on) pen.glyph(glyph(SIGNS.star), m, m, 15, 2.2, p); pen.ink(c, CHALK, on ? 1 : 0.75);
  }
}
