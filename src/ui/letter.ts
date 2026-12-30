/** Mektup: su görmüş, katlanmış bir kâğıt ve divit kalemle, kelime kelime dolan el yazısı. */
import { fill } from '../config';
import type { Dialogue } from '../story/types';
import type { Shell, Talk, View } from '.';
import { SIGNS, glyph } from './glyphs';
import { Sheet, TAU, Written, approach, clamp01, h, hash, noise, pen, sequence, smooth, type Drawing } from './ink';

const WIDTH = 600, MARGIN = 14, NARROW_ROOM = 34, HEIGHT = 352, HEIGHT_NARROW = 344, NEXT = 26;
/** Yazının hızı: kelime başına ve harf başına saniye. */
const WORD = 0.05, LETTER = 0.021, ENTER = 0.5, LEAVE = 0.35;
/** Kelimelerin eğriliği (derece), satırdan kayması (px) ve mürekkebin koyuluk payı. */
const LEAN = 2, DRIFT = 2.8, FAINT = 0.3, /** Kalemin yatıklığı, derece. */ SLANT = -9;
const INK = '#2F3357', PAPER = ['#EBD9AE', '#F4E7C4', '#E3CB9A', '#D9C7A6'], COOL = '#8FA0A8', WARM = '#A9753F', SHADOW = '#1E2342';

/** Kenara çizilen küçük resimler: devrilen süt, dişin kutusu, sola yatık iki çizgi, dökülen yama. */
const SKETCHES: Record<NonNullable<Talk['letter']>, Drawing> = {
  'letter.1': { path: 'M22 34 L58 20 M22 34 C18 48 26 62 38 66 M58 20 C68 26 72 40 66 54 M38 66 L66 54 M22 34 C30 40 50 34 58 20 M66 54 C78 58 92 62 96 72 C98 82 80 86 62 84 C50 82 52 74 60 68 M84 94 C84 90 88 90 88 94 C88 97 84 97 84 94' },
  'letter.4': { path: 'M16 48 L50 38 L86 48 L52 60 L16 48 M16 48 L18 78 L52 92 L84 78 L86 48 M52 60 L52 92 M44 26 C40 16 48 10 54 14 C60 8 68 14 64 24 C62 30 60 34 58 28 C56 24 52 24 50 28 C48 34 46 32 44 26' },
  'letter.8': { path: 'M30 6 C36 34 46 64 56 94 M52 8 C57 34 66 62 77 90 M12 96 C34 92 62 96 90 95' },
  'letter.12': { path: 'M30 12 C8 28 6 62 28 82 C48 98 82 88 90 60 C96 36 84 16 64 8 M44 8 L40 16 L48 20 L43 27 M56 40 L62 44 L58 50 M50 58 L55 62 M60 66 L56 73 L62 76 M48 78 L51 82' },
};
const QUOTED = /^([^"]*?)\s*"(.*)"$/;

/** Kâğıdın bir kenarı: elle yırtılmış gibi titrek. */
const edge = (t: number, seed: number): number => noise(t / 26, seed) * 3.2 + noise(t / 7, seed + 9) * 1.3;

function outline(c: CanvasRenderingContext2D, x: number, y: number, w: number, tall: number, seed: number): void {
  const step = 5;
  c.beginPath();
  for (let t = 0; t <= w; t += step) c.lineTo(x + t, y + edge(t, seed));
  for (let t = 0; t <= tall; t += step) c.lineTo(x + w + edge(t, seed + 1), y + t);
  for (let t = w; t >= 0; t -= step) c.lineTo(x + t, y + tall + edge(t, seed + 2));
  for (let t = tall; t >= 0; t -= step) c.lineTo(x + edge(t, seed + 3), y + t);
  c.closePath();
}

/** Boyanmış kâğıt: yatay fırça hamleleri, iki kat izi, deniz suyunun bıraktığı halka ve kararmış kenar. */
function paint(sheet: Sheet, seed: number): void {
  const c = sheet.clear(), next = sequence(seed * 31 + 7), x = MARGIN, y = MARGIN, w = sheet.w - MARGIN * 2, tall = sheet.h - MARGIN * 2.4;
  c.save();
  c.shadowColor = SHADOW; c.shadowBlur = 16 * devicePixelRatio; c.shadowOffsetY = 7 * devicePixelRatio; c.globalAlpha = 0.95;
  outline(c, x, y, w, tall, seed); c.fillStyle = PAPER[0]!; c.fill();
  c.restore(); c.save();
  outline(c, x, y, w, tall, seed); c.clip(); c.lineCap = 'round';
  for (let i = 0; i < 760; i++) {
    const px = x + next() * w, py = y + next() * tall, long = 30 + next() * 130;
    c.strokeStyle = PAPER[Math.floor(next() * PAPER.length)]!; c.globalAlpha = 0.06 + next() * 0.2; c.lineWidth = 1.5 + next() * 11;
    c.beginPath(); c.moveTo(px - long, py); c.quadraticCurveTo(px, py + (next() - 0.5) * 12, px + long, py + (next() - 0.5) * 8); c.stroke();
  }
  // Işık soldan sıcak, gölge sağ alttan soğuk gelir.
  const light = c.createLinearGradient(x, y, x + w, y + tall);
  light.addColorStop(0, 'rgb(255 236 186 / 0.42)'); light.addColorStop(0.55, 'rgb(255 236 186 / 0)'); light.addColorStop(1, 'rgb(92 104 132 / 0.34)');
  c.globalAlpha = 1; c.fillStyle = light; c.fillRect(0, 0, sheet.w, sheet.h);
  // Elde gezmiş kâğıt: yer yer kirli lekeler.
  for (let i = 0; i < 26; i++) {
    const px = x + next() * w, py = y + next() * tall, r = 18 + next() * 70, stain = c.createRadialGradient(px, py, 0, px, py, r), warm = next() < 0.62;
    stain.addColorStop(0, warm ? 'rgb(169 117 63 / 0.13)' : 'rgb(126 146 158 / 0.15)'); stain.addColorStop(1, warm ? 'rgb(169 117 63 / 0)' : 'rgb(126 146 158 / 0)');
    c.fillStyle = stain; c.fillRect(px - r, py - r, r * 2, r * 2);
  }
  // Suyun çekilirken bıraktığı izler.
  for (let ring = 0; ring < 3; ring++) {
    const cx = x + w * (seed % 2 ? 0.93 : 0.06), cy = y + tall * 0.98, r = w * (0.2 + ring * 0.075);
    for (const [wide, alpha] of [[17, 0.07], [6, 0.1], [1.6, 0.26]] as const) {
      c.beginPath();
      for (let a = 0; a <= 64; a++) { const at = (a / 64) * TAU, off = noise(a / 5, seed + ring * 7) * 12 * Math.sin((a / 64) * Math.PI); c.lineTo(cx + Math.cos(at) * (r + off) * 1.25, cy + Math.sin(at) * (r + off)); }
      c.strokeStyle = ring === 1 ? COOL : WARM; c.globalAlpha = alpha * (1 - ring * 0.22); c.lineWidth = wide; c.stroke();
    }
  }
  const fold = (x0: number, y0: number, x1: number, y1: number, dx: number, dy: number): void => {
    for (const [color, alpha, side, wide] of [['#6B5B4B', 0.1, 3.5, 8], ['#6B5B4B', 0.3, 0.6, 1.3], ['#FFF9E2', 0.55, -1.2, 1.6], ['#FFF9E2', 0.16, -5, 9]] as const) {
      c.beginPath();
      for (let i = 0; i <= 40; i++) { const t = i / 40, off = noise(t * 9, seed + 50) * 1.4 + side; c.lineTo(x0 + (x1 - x0) * t + dx * off, y0 + (y1 - y0) * t + dy * off); }
      c.strokeStyle = color; c.globalAlpha = alpha; c.lineWidth = wide; c.stroke();
    }
  };
  fold(x, y + tall * 0.5, x + w, y + tall * 0.49, 0, 1);
  fold(x + w * 0.5, y, x + w * 0.505, y + tall, 1, 0);
  // Mürekkep serpintisi.
  c.fillStyle = INK;
  for (let i = 0; i < 9; i++) { c.globalAlpha = 0.12 + next() * 0.3; c.beginPath(); c.arc(x + next() * w, y + next() * tall, 0.5 + next() ** 3 * 2.2, 0, TAU); c.fill(); }
  outline(c, x, y, w, tall, seed); c.strokeStyle = '#8A5E35'; c.globalAlpha = 0.16; c.lineWidth = 14; c.stroke(); c.globalAlpha = 0.42; c.lineWidth = 2; c.stroke();
  c.restore();
}

export class LetterPage {
  private readonly el: HTMLElement; private readonly paper: Sheet; private readonly sketch: Sheet; private readonly next: Sheet;
  private readonly year: HTMLElement; private readonly body: HTMLElement; private readonly box: Written;
  private readonly words: { el: HTMLElement; at: number; long: number }[] = [];
  private letter: Talk['letter']; private time = 0; private lit = 0; private drawn = 0; private nextDrawn = 0; private closing = 0; private narrow = false;

  constructor(private readonly shell: Shell) {
    this.el = h('div', 'letter', '', shell.root);
    this.paper = new Sheet(this.el, 'paper');
    this.sketch = new Sheet(this.el, 'sketch'); this.sketch.fit(104, 104);
    this.year = h('h2', 'hand', '', this.el);
    this.body = h('div', 'hand', '', this.el); this.body.setAttribute('aria-live', 'polite');
    this.next = new Sheet(this.el, 'next'); this.next.fit(NEXT, NEXT);
    this.box = new Written(this.el, ENTER, LEAVE);
  }
  /** Söz kâğıda döküldü. */
  get written(): boolean { return this.lit === this.words.length; }

  layout(v: View): void {
    const w = Math.min(WIDTH, v.w - NARROW_ROOM), tall = v.narrow ? HEIGHT_NARROW : Math.min(HEIGHT, v.h - 40);
    this.narrow = v.narrow;
    this.el.style.width = `${w}px`; this.el.style.height = `${tall}px`;
    if (this.paper.fit(w + MARGIN * 2, tall + MARGIN * 2.4) && this.letter) this.paint();
  }
  /** Mektubun `index`inci sözünü yazar; ilk söz kâğıdı da açar. */
  write(letter: NonNullable<Talk['letter']>, lines: Dialogue, index: number): void {
    if (index === 0) { this.letter = letter; this.year.replaceChildren(); this.body.replaceChildren(); this.words.length = this.lit = this.drawn = 0; this.time = -ENTER; this.paint(); this.sketch.clear(); }
    const text = fill(this.shell.text(lines[index]!.text)), [, year = '', said = text] = QUOTED.exec(text) ?? [];
    let at = Math.max(this.time, 0);
    const put = (word: string, parent: HTMLElement): void => {
      const n = this.words.length, el = h('span', '', word, parent), long = WORD + word.length * LETTER;
      parent.append(' ');
      el.style.transform = `translateY(${((hash(n * 3 + 1) - 0.5) * DRIFT).toFixed(1)}px) rotate(${((hash(n * 3 + 2) - 0.6) * LEAN).toFixed(2)}deg) skewX(${SLANT}deg)`;
      el.style.opacity = '0'; el.style.color = `color-mix(in srgb, ${INK} ${Math.round((1 - hash(n * 3 + 3) * FAINT) * 100)}%, transparent)`;
      this.words.push({ el, at, long }); at += long;
    };
    if (year) year.split(' ').forEach((word) => put(word, this.year));
    const row = h('p', '', '', this.body);
    said.split(' ').forEach((word) => put(word, row));
    this.nextDrawn = 0; this.next.clear();
    if (this.shell.model.settings.reducedMotion) this.finish();
  }
  /** Kalanı bir anda yazar. */
  finish(): void { this.time = Math.max(this.time, (this.words.at(-1)?.at ?? 0) + 1); this.reveal(); }

  update(dt: number, shown: boolean): void {
    this.box.shown = shown; this.box.update(dt);
    const p = smooth(this.box.p), still = this.shell.model.settings.reducedMotion;
    if (this.box.p !== this.closing) { this.closing = this.box.p; this.el.style.opacity = p.toFixed(3); this.el.style.transform = still ? '' : `translateY(${((1 - p) * 46).toFixed(1)}px) rotate(${(-1.4 + (1 - p) * 5).toFixed(2)}deg)`; }
    if (!shown) return;
    this.time += dt; this.reveal();
    if (this.drawn < 1 && this.letter) { this.drawn = approach(this.drawn, 1, dt, 1.8); pen.glyph(glyph(SKETCHES[this.letter]), 52, 52, this.narrow ? 74 : 88, 1.7, smooth(this.drawn)); pen.ink(this.sketch.clear(), INK, 0.72, 0); }
    if (this.written && this.nextDrawn < 1) { this.nextDrawn = approach(this.nextDrawn, 1, dt, 0.25); pen.glyph(glyph(SIGNS.next), NEXT / 2, NEXT / 2, 18, 2.4, this.nextDrawn); pen.ink(this.next.clear(), INK, 0.8, 0); }
  }

  private paint(): void { paint(this.paper, Number(this.letter!.split('.')[1])); }
  private reveal(): void {
    for (let i = this.lit; i < this.words.length; i++) {
      const { el, at, long } = this.words[i]!, p = clamp01((this.time - at) / long);
      if (p === 0) break;
      el.style.opacity = '1'; el.style.clipPath = p < 1 ? `inset(-30% ${((1 - p) * 100).toFixed(0)}% -30% -10%)` : '';
      if (p === 1 && i === this.lit) this.lit++;
    }
  }
}
