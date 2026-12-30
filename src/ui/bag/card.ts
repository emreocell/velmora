/** Raftaki kart: dikey kuru fırça şeridi üstünde parçanın küçük resmi. Kazanılmamış parça gölge ve tebeşir çizgisidir. */
import { SIGNS, glyph } from '../glyphs';
import { CHALK, SHADE, pen, sequence, type Drawing, type Sheet } from '../ink';

export interface Face { tier: number; held: boolean; worn: boolean; /** Gelene dek tebeşir çizimi durur. */ picture: HTMLCanvasElement | null; /** Resim kadrajdan taşar; kenarı seyrelerek biter. */ bust?: boolean; drawing: Drawing }

/** Şeridin renkleri: kuşanılan sıcak, eldeki gece mavisi, kazanılmamış soluk. */
const STRIP = { worn: ['#C98D3C', '#A0603A', '#6B4A5C'], held: ['#4A5488', '#333B6B', '#5C5178'], locked: ['#2B3158', '#3A3F6B', '#2B3158'] } as const;
const STRIP_ALPHA = { worn: 0.42, held: 0.4, locked: 0.24 } as const, HAIRS = 46;
/** Resmin ve yıldızların kart boyuna payları; çerçevenin iç payı, piksel. */
const PICTURE = 0.84, TOP = 0.03, STARS = 0.935, INSET = 5;
const STAR = 17, STAR_GAP = 18, SIGN = 0.78;
const RIM = 2.2, RIM_STEPS = 12;

const shades = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
const tinted = (picture: HTMLCanvasElement, color: string): HTMLCanvasElement => {
  const el = document.createElement('canvas'), c = el.getContext('2d')!;
  el.width = picture.width; el.height = picture.height;
  c.drawImage(picture, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = color; c.fillRect(0, 0, el.width, el.height);
  return el;
};
/** Silüet: tebeşir kenarlı koyu gölge. */
function silhouette(picture: HTMLCanvasElement): HTMLCanvasElement {
  let el = shades.get(picture);
  if (el) return el;
  shades.set(picture, (el = document.createElement('canvas')));
  el.width = picture.width; el.height = picture.height;
  const c = el.getContext('2d')!, chalk = tinted(picture, CHALK), dark = tinted(picture, SHADE);
  for (let i = 0; i < RIM_STEPS; i++) { const a = (i / RIM_STEPS) * Math.PI * 2; c.drawImage(chalk, Math.cos(a) * RIM, Math.sin(a) * RIM); }
  c.globalCompositeOperation = 'destination-out'; c.drawImage(dark, 0, 0); c.globalCompositeOperation = 'source-over';
  c.globalAlpha = 0.72; c.drawImage(dark, 0, 0);
  return el;
}
/** Kadrajı dolduran resmin altı kuru fırça gibi seyrelir: kıl sayısı, başladığı ve bittiği yer, boyuna pay; yanının eridiği yer, enine pay. */
const FRAY = { hairs: 58, from: 0.6, spread: 0.2, fade: 0.16, edge: 0.74 };
const frays = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
function frayed(picture: HTMLCanvasElement): HTMLCanvasElement {
  const made = frays.get(picture);
  if (made) return made;
  const el = document.createElement('canvas'), c = el.getContext('2d')!, w = el.width = picture.width, tall = el.height = picture.height, next = sequence(FRAY.hairs), wide = w / FRAY.hairs;
  const wipe = (x: number, y: number, toX: number, toY: number, span: number): void => {
    const wash = c.createLinearGradient(x, y, toX, toY); wash.addColorStop(0, 'transparent'); wash.addColorStop(1, 'black');
    c.fillStyle = wash; c.fillRect(x, y, span, tall - y);
  };
  c.drawImage(picture, 0, 0); c.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < FRAY.hairs; i++) { const x = Math.floor(i * wide), from = tall * (FRAY.from + next() * FRAY.spread); wipe(x, from, x, from + tall * FRAY.fade, Math.ceil(wide)); }
  wipe(w * FRAY.edge, 0, w, 0, w);
  frays.set(picture, el);
  return el;
}

export function paintCard(sheet: Sheet, { tier, held, worn, picture, bust, drawing }: Face): void {
  const c = sheet.clear(), { w, h } = sheet, kind = worn ? 'worn' : held ? 'held' : 'locked', next = sequence(tier * 31 + w), colors = STRIP[kind];
  for (let i = 0; i < HAIRS; i++) {
    const x = INSET + 6 + next() * (w - INSET * 2 - 12), from = INSET + next() * h * 0.22, to = h - INSET - next() * h * 0.2;
    pen.line(x, from, x + (next() - 0.5) * 7, to, 6 + next() * 12, i, 3); pen.ink(c, colors[i % 3], STRIP_ALPHA[kind], 0);
  }
  if (picture) {
    const tall = h * PICTURE, wide = (tall * picture.width) / picture.height, shown = held ? picture : silhouette(picture);
    c.globalAlpha = held ? 1 : 0.8; c.drawImage(bust ? frayed(shown) : shown, (w - wide) / 2, h * TOP, wide, tall); c.globalAlpha = 1;
  } else { pen.glyph(glyph(drawing), w / 2, h * 0.45, w * SIGN, 2.2); pen.ink(c, CHALK, held ? 1 : 0.5); }
  const gap = Math.min(STAR_GAP, (w - INSET * 6) / 4), left = w / 2 - ((tier - 1) * gap) / 2;
  for (let i = 0; i < tier; i++) { if (held) pen.glyph(glyph(SIGNS.star), left + i * gap, h * STARS, (STAR * gap) / STAR_GAP, 1.9); else pen.circle(left + i * gap, h * STARS, 2.6, 1.3, i); }
  pen.ink(c, CHALK, held ? 1 : 0.7);
  if (worn) frame(c, w, h);
}
/** Ölçü çizgisinin boyları ekran türüne göre, piksel; çizilme süresi, sn. */
export const METER = { w: 150, narrow: 104, low: 92, h: 20, draw: 0.5 };
/** Kısa fırça çizgisi; kalan pay noktalıdır. */
export function drawMeter(sheet: Sheet, value: number, seed: number): void {
  const c = sheet.clear(), y = METER.h / 2, end = 4 + value * (sheet.w - 8);
  for (let x = end + 9; x < sheet.w - 4; x += 9) pen.line(x, y, x + 3, y, 1.7, x | 0, 0);
  pen.ink(c, CHALK, 0.5);
  pen.line(4, y + 1, end, y - 0.5, 5.4, seed + 2, 1.4); pen.line(8, y + 4, end - 8, y + 3, 1.6, seed + 6, 1); pen.ink(c);
}
/** Elle çekilmiş çerçeve; köşelerde çizgiler taşar. */
function frame(c: CanvasRenderingContext2D, w: number, h: number): void {
  const a = INSET, r = w - INSET, b = h - INSET;
  pen.line(a - 3, a + 2, r + 3, a, 2.4, 3, 1.6); pen.line(r, a - 3, r - 1, b + 3, 2.4, 7, 1.8); pen.line(r + 3, b, a - 3, b - 1, 2.4, 11, 1.6); pen.line(a, b + 3, a + 1, a - 3, 2.4, 13, 1.8);
  pen.ink(c);
}
