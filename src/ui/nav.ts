/** Klavye ve oyun koluyla gezinme; seçili öğenin altına tebeşir çizgisi çeker. Gezilebilir öğeler `data-key` taşır. */
import { bindings, type Command } from '../core/bindings';
import type { Panel, Screen, Shell } from '.';
import { capture } from './capture';
import { Sheet, approach, pen, smooth } from './ink';

const REPEAT_FIRST = 0.38, REPEAT = 0.13, STICK = 0.55, MARK_H = 18, MARK_PAD = 14, DRAW = 0.22;
const PAD = { a: 0, b: 1, photo: 8, start: 9, up: 12, down: 13, left: 14, right: 15 } as const;
type Step = 'up' | 'down' | 'left' | 'right';
const ARROWS: Record<string, Step> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }, MOVES: Partial<Record<Command, Step>> = { forward: 'up', back: 'down', left: 'left', right: 'right' };
/** Bunlar yürümeye verilse de menüde kendi işini yapar. */
const PRESSES = new Set(['Enter', 'Space', 'Tab']);
/** Yürüyüş tuşları menüde de gezdirir. */
const stepOf = (code: string): Step | undefined => { const c = PRESSES.has(code) ? undefined : bindings.commandOf(code); return ARROWS[code] ?? (c && MOVES[c]); };

export interface Box { left: number; top: number; right: number; bottom: number }
/** Yana kaymanın bedeli: aynı hizadaki uzak öğe, çaprazdaki yakın öğeden önce gelir. */
const ASIDE = 3;
const EDGE = 4;
/** Serbest dizilişte o yöndeki en yakın öğenin sırası; yoksa -1. */
export function nearest(from: Box, all: readonly Box[], step: Step): number {
  const across = step === 'left' || step === 'right', sign = step === 'left' || step === 'up' ? -1 : 1, mid = (b: Box, x: boolean): number => (x ? b.left + b.right : b.top + b.bottom) / 2;
  let best = -1, least = Infinity;
  all.forEach((to, i) => {
    const ahead = (mid(to, across) - mid(from, across)) * sign; if (ahead < 4) return;
    const apart = across ? Math.max(0, to.top - from.bottom, from.top - to.bottom) + Math.abs(mid(to, false) - mid(from, false)) : Math.max(0, to.left - from.right, from.left - to.right) + Math.abs(to.left - from.left) * 0.2;
    if (across && (to.bottom <= from.top || to.top >= from.bottom)) return;
    const cost = ahead + apart * ASIDE; if (cost < least) { least = cost; best = i; }
  });
  return best;
}

/** Kayan alanda, görünen kısmın içinde mi. */
function within(el: HTMLElement): boolean {
  const box = el.closest('.body')?.getBoundingClientRect(); if (!box) return true;
  const { top, bottom } = el.getBoundingClientRect(); return top >= box.top - EDGE && bottom <= box.bottom + EDGE;
}

export class Nav {
  private last: Element | null = null;
  /** Odaklanacak öğe; boş dize ilk öğe demektir. */ private wanted: string | null = null;
  private from: Screen = 'title'; private held: Step | null = null; private wait = 0; private readonly was = new Set<number>(); private pad = false;

  constructor(private readonly shell: Shell) {
    shell.root.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse' && !capture.on) (e.target as Element).closest<HTMLElement>('[data-key]')?.focus({ preventScroll: true }); });
    shell.root.addEventListener('focusin', (e) => { if (this.last && this.last !== e.target) shell.ctx.audio.play('ui_move'); this.last = e.target as Element; });
    shell.root.addEventListener('click', (e) => { if ((e.target as Element).closest('[data-key]')) shell.ctx.audio.play('ui_select'); });
    addEventListener('gamepadconnected', () => { this.pad = true; }, { once: true });
  }

  /** Ekran değişti: ilk seçeneğe geç. */
  enter(): void {
    const { screen } = this.shell.model;
    if (screen !== 'settings') this.from = screen;
    // Oyuna dönünce açık bir seçimin hiçbir seçeneği öne çıkmaz.
    this.wanted = screen === 'play' ? null : ''; this.last = null;
  }
  memory(): string | undefined { return (document.activeElement as HTMLElement | null)?.dataset?.key; }
  restore(key: string | undefined): void { this.wanted = key ?? ''; }

  key(e: KeyboardEvent): void {
    // Fotoğrafta WASD kamerayı gezdirir.
    const step = this.shell.model.screen === 'photo' && !e.code.startsWith('Arrow') ? undefined : stepOf(e.code);
    if (e.code === 'Escape') this.back();
    else if (step && !(e.target instanceof HTMLInputElement && (step === 'left' || step === 'right') && e.code.startsWith('Arrow'))) { e.preventDefault(); this.move(step); }
  }
  back(): void {
    const { screen } = this.shell.model;
    if (screen !== 'play') this.shell.ctx.audio.play('ui_back');
    if (screen === 'settings') this.shell.go(this.from);
    else if (screen === 'mastery') this.shell.go('pause');
    else if (screen !== 'title' && screen !== 'play') this.shell.go('play');
  }

  update(dt: number): void {
    // Menü henüz inert. Her karede offsetParent okumak yerleşimi zorlar.
    if (this.shell.model.screen === 'title' && this.shell.model.loading < 1) return;
    if (this.wanted !== null) {
      const all = this.focusables(), checked = all[0]?.closest('.row, .tabs')?.querySelector<HTMLElement>('[aria-checked="true"], [aria-selected="true"]');
      const target = all.find((e) => e.dataset.key === this.wanted) ?? checked ?? all[0];
      target?.focus({ preventScroll: true });
      // Henüz yazılmamış öğe odak almaz; belirene dek yeniden dener.
      if (!target || document.activeElement === target) this.wanted = null;
    }
    if (!this.pad) return;
    const pad = navigator.getGamepads?.().find((p) => p);
    if (!pad) return;
    // Tuş beklenirken koldan yalnız vazgeçilir.
    if (capture.on) { const no = [this.pressed(pad, PAD.b), this.pressed(pad, PAD.start), this.pressed(pad, PAD.a)]; if (no[0] || no[1]) capture.cancel(); return; }
    const { model, asking } = this.shell, talking = model.talk && !model.talk.murmur, menu = model.screen !== 'play';
    // Açılıştan yalnız menü seçimiyle çıkılır.
    if (this.pressed(pad, PAD.start) && model.screen !== 'title') this.shell.go(menu ? 'play' : 'pause');
    if (this.pressed(pad, PAD.photo) && !menu && !talking) this.shell.go('photo');
    const a = this.pressed(pad, PAD.a), b = this.pressed(pad, PAD.b);
    if (talking && a && !asking) this.shell.root.dispatchEvent(new CustomEvent('advance'));
    if (!menu && !asking) { this.held = null; return; }
    if (a) (document.activeElement as HTMLElement | null)?.click();
    if (b && menu) this.back();
    const [x = 0, y = 0] = pad.axes, on = (i: number): boolean => pad.buttons[i]?.pressed ?? false;
    const step: Step | null = on(PAD.up) || y < -STICK ? 'up' : on(PAD.down) || y > STICK ? 'down' : on(PAD.left) || x < -STICK ? 'left' : on(PAD.right) || x > STICK ? 'right' : null;
    this.wait = step === this.held ? this.wait - dt : 0;
    if (step && this.wait <= 0) { this.move(step); this.wait = step === this.held ? REPEAT : REPEAT_FIRST; }
    this.held = step;
  }
  private pressed(pad: Gamepad, i: number): boolean {
    const down = pad.buttons[i]?.pressed ?? false, fresh = down && !this.was.has(i);
    if (down) this.was.add(i); else this.was.delete(i);
    return fresh;
  }

  private focusables(): HTMLElement[] { return [...this.shell.root.querySelectorAll<HTMLElement>(this.shell.asking ? '.talk [data-key]' : `.page.${this.shell.model.screen} [data-key]`)].filter((e) => e.offsetParent && !(e as HTMLButtonElement).disabled); }

  private move(step: Step): void {
    const all = this.focusables(), at = document.activeElement as HTMLElement, i = all.indexOf(at);
    if (i < 0) { all[0]?.focus(); return; }
    const row = (e: HTMLElement): Element => e.closest('.row') ?? e, side = step === 'left' ? -1 : 1;
    // Çantada sekmeler ve kartlar iki ayrı kanattır: yanlara basınca kanat değişir, yukarı aşağı kanadın içinde kalır.
    const wing = (e: HTMLElement): Element | null => e.closest('.wing'), chosen = (list: HTMLElement[]): HTMLElement | undefined => list.find((e) => e.ariaChecked === 'true' || e.ariaSelected === 'true') ?? list[0];
    const beyond = (to: number): void => { const wings = [...new Set(all.map(wing))], there = wings[wings.indexOf(wing(at)) + to]; if (there) chosen(all.filter((e) => wing(e) === there))?.focus(); };
    if (at.closest('.free')) {
      const inside = all.filter((e) => e !== at && e.closest('.free')), to = inside[nearest(at.getBoundingClientRect(), inside.map((e) => e.getBoundingClientRect()), step)];
      if (to) { to.focus({ preventScroll: true }); to.scrollIntoView({ block: 'nearest' }); return; }
      if (step === 'right' || (step !== 'left' && wing(at))) return;
    }
    if (step === 'left' || step === 'right') {
      if (at instanceof HTMLInputElement && at.type === 'range') { if (side > 0) at.stepUp(); else at.stepDown(); at.dispatchEvent(new Event('input', { bubbles: true })); return; }
      const next = all[i + side];
      if (next && row(next) === row(at)) next.focus(); else beyond(side);
      return;
    }
    const rows = [...new Set(all.filter((e) => wing(e) === wing(at)).map(row))], target = rows[(rows.indexOf(row(at)) + (step === 'up' ? -1 : 1) + rows.length) % rows.length]!, inside = all.filter((e) => row(e) === target);
    chosen(inside)!.focus();
    document.activeElement?.scrollIntoView({ block: 'nearest' });
  }

  /** Seçim çizgisi; arayüz her kurulduğunda yeniden yaratılır. */
  mark(): Panel {
    const sheet = new Sheet(this.shell.root, 'mark');
    let at: Element | null = null, p = 0, x = NaN, y = NaN, w = 0;
    return {
      layout: () => { at = null; },
      update: (dt) => {
        const el = this.shell.model.screen === 'play' ? null : document.activeElement, valid = !!el && el instanceof HTMLElement && !!el.dataset.key && !!el.offsetParent && this.shell.root.contains(el) && within(el);
        if (sheet.el.hidden === valid) sheet.el.hidden = !valid;
        if (!valid) { at = null; return; }
        const { root } = this.shell, frame = root.getBoundingClientRect(), scale = frame.width / root.clientWidth || 1, r = (el.closest('.slider') ?? el).getBoundingClientRect();
        const nx = (r.left - frame.left) / scale - MARK_PAD, ny = (r.bottom - frame.top) / scale - 6, nw = Math.round(r.width / scale) + MARK_PAD * 2;
        if (el !== at) { at = el; p = 0; }
        if (nx !== x || ny !== y) { x = nx; y = ny; sheet.el.style.transform = `translate(${x}px, ${y}px)`; }
        if (p === 1 && nw === w) return;
        p = this.shell.model.settings.reducedMotion ? 1 : approach(p, 1, dt, DRAW); w = nw;
        sheet.fit(w, MARK_H);
        const c = sheet.clear(), reach = (w - 8) * smooth(p);
        pen.line(4, 8, 4 + reach, 6.5, 3, 4, 2.4);
        if (p > 0.5) pen.line(12 + reach * 0.1, 12, 4 + reach * 0.82, 11, 1.4, 7, 1.6);
        pen.ink(c);
      },
    };
  }
}
