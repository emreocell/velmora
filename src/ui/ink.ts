/** Tebeşir çizgisi: titrek, uçları incelen dolgu ve altında yumuşak gölge. Arayüzdeki her çizim buradan geçer. */
import type { Element } from '../contracts';
import type { Path } from '../game/strides';

export const CHALK = '#FFF3C9';
export const SHADE = '#2B3158';
export const ELEMENTS: readonly Element[] = ['fire', 'frost', 'wind', 'storm'];
export const ELEMENT_COLOR: Record<Element, string> = { fire: '#E8743B', frost: '#8FD3E8', wind: '#BFD8A0', storm: '#B9A2F2' };
/** Atın ve uçuşun rengi: yaban çiçeği ve gün ışığı. */
export const PATH_COLOR: Record<Path, string> = { steed: '#F4A9BC', flight: '#FFD98A' };
export const TAU = Math.PI * 2;

export const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
export const smooth = (v: number): number => { const t = clamp01(v); return t * t * (3 - 2 * t); };
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Hedefe sabit hızla yaklaşır; `seconds` 0'dan 1'e geçiş süresi. */
export const approach = (v: number, to: number, dt: number, seconds: number): number =>
  v < to ? Math.min(to, v + dt / seconds) : Math.max(to, v - dt / seconds);

/** Tam sayıdan 0..1; aynı sayı hep aynı değeri verir. */
export function hash(n: number): number {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Tohumlu sayı dizisi. */
export const sequence = (seed: number): (() => number) => { let i = seed * 7919; return () => hash(i++); };
/** Yumuşak 1B gürültü, -1..1. */
export function noise(x: number, seed = 0): number {
  const i = Math.floor(x), k = i + seed * 1013;
  return mix(hash(k), hash(k + 1), smooth(x - i)) * 2 - 1;
}

/** Her mühür eşit sayıda parça ve noktaya bölünür; böylece herhangi biri diğerine akabilir. */
const PIECES = 12, PER_PIECE = 22, POINTS = PIECES * PER_PIECE;
const STRIDE = 4;
/** x, y (0..100 kutusu), basınç, çizilme anı 0..1. */
export type Glyph = Float32Array;
/** SVG yolu; alt yollar mutlak `M` ile başlar. `spin` yolu merkez çevresinde çoğaltır. */
export interface Drawing { path: string; spin?: string; times?: number }

const WOBBLE = 0.9, TAPER_UNITS = 16;
const taper = (t: number, length: number, reach: number): number => 0.22 + 0.78 * smooth((Math.min(t, 1 - t) * length) / reach);

interface Span { path: SVGPathElement; length: number; turn: number; parts: number }

export function sample(d: Drawing): Glyph {
  const spans: Span[] = [];
  const add = (source: string, turn: number): void => {
    for (const part of source.split(/(?=M)/)) {
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', part);
      spans.push({ path, length: path.getTotalLength(), turn, parts: 1 });
    }
  };
  if (d.path) add(d.path, 0);
  for (let i = 0; d.spin && i < (d.times ?? 1); i++) add(d.spin, (i / d.times!) * TAU);
  if (spans.length > PIECES) throw new Error(`mühürde ${spans.length} çizgi var, en çok ${PIECES}`);
  for (let n = spans.length; n < PIECES; n++) spans.reduce((a, b) => (b.length / b.parts > a.length / a.parts ? b : a)).parts++;

  const out = new Float32Array(POINTS * STRIDE), total = spans.reduce((a, s) => a + s.length, 0);
  let o = 0, before = 0;
  spans.forEach((s, seed) => {
    const cos = Math.cos(s.turn), sin = Math.sin(s.turn);
    for (let part = 0; part < s.parts; part++) for (let i = 0; i < PER_PIECE; i++, o += STRIDE) {
      const t = (part + i / (PER_PIECE - 1)) / s.parts, at = t * s.length, p = s.path.getPointAtLength(at);
      const x = p.x - 50 + noise(at / 14, seed + 1) * WOBBLE, y = p.y - 50 + noise(at / 14, seed + 40) * WOBBLE;
      out[o] = x * cos - y * sin + 50; out[o + 1] = x * sin + y * cos + 50;
      out[o + 2] = taper(t, s.length, TAPER_UNITS) * (0.92 + 0.14 * noise(at / 9, seed + 80));
      out[o + 3] = (before + at) / total;
    }
    before += s.length;
  });
  return out;
}

export function blend(a: Glyph, b: Glyph, t: number, out: Glyph): Glyph {
  for (let i = 0; i < out.length; i++) out[i] = mix(a[i]!, b[i]!, t);
  return out;
}

const CAPACITY = 60000, MAX_STROKES = 6000, TAPER_PX = 26, STEP_PX = 2.5;
/** Çizgi bu kalınlığın altına incelince gölgesi de incelir. */ const FULL_SHADOW = 1.2;
/** Gölge katmanları: genişleme pikseli ve yoğunluk. */
const SHADOW_GROW = [11, 6.5, 3], SHADOW_ALPHA = [0.09, 0.17, 0.42];
const normals = new Float32Array(CAPACITY * 2);
const buffer = new Float32Array(CAPACITY * 3), ends = new Int32Array(MAX_STROKES);

/** Çizgileri biriktirir, `ink` ile tek seferde boyar. Tek örnek yeter: `pen`. */
class Pen {
  private n = 0; private strokes = 0;

  to(x: number, y: number, width: number): void {
    if (this.n >= CAPACITY) return;
    const o = this.n * 3;
    buffer[o] = x; buffer[o + 1] = y; buffer[o + 2] = width * (0.84 + 0.32 * hash(this.n));
    this.n++;
  }
  lift(): void {
    const start = this.strokes ? ends[this.strokes - 1]! : 0;
    if (this.n - start < 2 || this.strokes >= MAX_STROKES) { this.n = start; return; }
    ends[this.strokes++] = this.n;
  }

  line(x0: number, y0: number, x1: number, y1: number, width: number, seed = 1, wobble = 1): void {
    const length = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.ceil(length / STEP_PX)), nx = -(y1 - y0) / (length || 1), ny = (x1 - x0) / (length || 1);
    for (let i = 0; i <= n; i++) {
      const t = i / n, off = noise((t * length) / 34, seed) * wobble;
      this.to(mix(x0, x1, t) + nx * off, mix(y0, y1, t) + ny * off, width * taper(t, length, Math.min(TAPER_PX, length * 0.4)));
    }
    this.lift();
  }
  arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, width: number, seed = 1, wobble = 1): void {
    const length = Math.abs(a1 - a0) * Math.max(rx, ry), n = Math.max(3, Math.ceil(length / STEP_PX));
    for (let i = 0; i <= n; i++) {
      const t = i / n, a = mix(a0, a1, t), off = noise((t * length) / 40, seed) * wobble;
      this.to(cx + Math.cos(a) * (rx + off), cy + Math.sin(a) * (ry + off), width * taper(t, length, Math.min(TAPER_PX, length * 0.4)));
    }
    this.lift();
  }
  /** Uçları üst üste binen, elle kapanmış çember. */
  circle(cx: number, cy: number, r: number, width: number, seed = 1): void {
    const start = hash(seed) * TAU;
    this.arc(cx, cy, r, r, start, start + TAU + Math.min(0.5, 9 / r), width, seed, Math.min(1, r / 24));
  }
  glyph(g: Glyph, cx: number, cy: number, size: number, width: number, to = 1): void {
    const k = size / 100;
    for (let p = 0; p < PIECES; p++) {
      for (let i = p * PER_PIECE; i < (p + 1) * PER_PIECE; i++) {
        const o = i * STRIDE;
        if (g[o + 3]! > to) break;
        this.to(cx + (g[o]! - 50) * k, cy + (g[o + 1]! - 50) * k, width * g[o + 2]!);
      }
      this.lift();
    }
  }

  ink(c: CanvasRenderingContext2D, color: string = CHALK, alpha = 1, shade = 1): void {
    // İki kenar ve üç gölge aynı birim normali kullanır.
    for (let s = 0, start = 0; s < this.strokes; start = ends[s++]!) {
      const end = ends[s]!;
      for (let i = start; i < end; i++) {
        const a = Math.max(start, i - 1) * 3, b = Math.min(end - 1, i + 1) * 3;
        const dx = buffer[b]! - buffer[a]!, dy = buffer[b + 1]! - buffer[a + 1]!, l = Math.sqrt(dx * dx + dy * dy) || 1;
        normals[i * 2] = -dy / l; normals[i * 2 + 1] = dx / l;
      }
    }
    if (shade > 0) {
      c.fillStyle = SHADE;
      for (let i = 0; i < SHADOW_GROW.length; i++) { c.globalAlpha = alpha * shade * SHADOW_ALPHA[i]!; this.outline(c, SHADOW_GROW[i]!); c.fill(); }
    }
    c.fillStyle = color; c.globalAlpha = alpha; this.outline(c, 0); c.fill();
    c.globalAlpha = 1; this.n = this.strokes = 0;
  }

  private outline(c: CanvasRenderingContext2D, grow: number): void {
    c.beginPath();
    for (let s = 0, start = 0; s < this.strokes; start = ends[s++]!) {
      const end = ends[s]!;
      for (let i = start; i < end; i++) this.side(c, i, start, grow, 1);
      for (let i = end - 1; i >= start; i--) this.side(c, i, start, grow, -1);
      c.closePath();
    }
  }
  private side(c: CanvasRenderingContext2D, i: number, start: number, grow: number, sign: number): void {
    const o = i * 3;
    const width = buffer[o + 2]!, half = ((width + grow * Math.min(1, width / FULL_SHADOW) ** 2) / 2) * sign, x = buffer[o]! + normals[i * 2]! * half, y = buffer[o + 1]! + normals[i * 2 + 1]! * half;
    if (i === start && sign > 0) c.moveTo(x, y); else c.lineTo(x, y);
  }
}
export const pen = new Pen();

const DUST_SPREAD = 26, DUST_RISE = 16;
/** Bir toz zerresi yolu ekler; `q` 0..1 dağılma. */
export function mote(c: CanvasRenderingContext2D, x: number, y: number, q: number, seed: number): void {
  const a = hash(seed) * TAU, far = hash(seed + 1) * DUST_SPREAD * q, r = (0.5 + hash(seed + 2) * 1.3) * (1 - q * 0.6);
  c.rect(x + Math.cos(a) * far + q * 6, y + Math.sin(a) * far - DUST_RISE * q * q, r, r);
}
export function dust(c: CanvasRenderingContext2D, g: Glyph, cx: number, cy: number, size: number, q: number, color: string = CHALK): void {
  const k = size / 100;
  c.beginPath();
  for (let i = 0; i < POINTS; i++) mote(c, cx + (g[i * STRIDE]! - 50) * k, cy + (g[i * STRIDE + 1]! - 50) * k, q, i * 3);
  c.fillStyle = color; c.globalAlpha = 1 - q; c.fill(); c.globalAlpha = 1;
}

/** Tuvale yazı: altında aynı yumuşak gölge. */
export function label(c: CanvasRenderingContext2D, text: string, x: number, y: number, font: string, align: CanvasTextAlign = 'center', alpha = 1): void {
  c.font = font; c.textAlign = align; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.strokeStyle = SHADE;
  for (let i = 0; i < SHADOW_GROW.length; i++) { c.globalAlpha = alpha * SHADOW_ALPHA[i]!; c.lineWidth = SHADOW_GROW[i]! * 1.1; c.strokeText(text, x, y); }
  c.globalAlpha = alpha; c.fillStyle = CHALK; c.fillText(text, x, y); c.globalAlpha = 1;
}

const MAX_DPR = 2;
const DAB = 256, DAB_KINDS = 4, DAB_TILT = -0.42;
const dabs: HTMLCanvasElement[] = [];
/** Birkaç kuru fırça hamlesiyle doldurulmuş yuvarlak leke. */
const makeDab = (seed: number): HTMLCanvasElement => {
  const el = h('canvas'); el.width = el.height = DAB;
  const c = el.getContext('2d')!, next = sequence(seed + 200), r = DAB * 0.4;
  c.translate(DAB / 2, DAB / 2); c.rotate(DAB_TILT + seed); c.strokeStyle = SHADE; c.lineCap = 'round';
  for (let i = 0; i < 420; i++) {
    const v = next() * 2 - 1, half = Math.sqrt(1 - v * v) * r * (0.82 + next() * 0.32), from = -half + next() * half * 0.5, to = half - next() * half * 0.5;
    c.globalAlpha = 0.1 + next() * 0.3; c.lineWidth = 1.5 + next() * 6;
    c.beginPath(); c.moveTo(from, v * r); c.quadraticCurveTo(0, v * r + (next() - 0.5) * 9, to, v * r + (next() - 0.5) * 5); c.stroke();
  }
  return el;
};
/** Mührün altındaki koyu fırça lekesi; `r` lekenin görünen yarıçapı. */
export function dab(c: CanvasRenderingContext2D, x: number, y: number, r: number, alpha: number, seed = 0): void {
  const kind = seed % DAB_KINDS, half = r * 1.25;
  c.globalAlpha = alpha; c.drawImage((dabs[kind] ??= makeDab(kind)), x - half, y - half, half * 2, half * 2); c.globalAlpha = 1;
}

const SMEAR_STROKES = 5.5, SMEAR_ALPHA = 0.06;
const SMEAR_W = 760, SMEAR_H = 130, SMEAR_PAD = 10;
/** Alt yazının ve istemin lekesi; bir kez boyanır, sonra gerilerek basılır. */
export const SMEARS = { talk: 31, cue: 47 } as const;
const smears = new Map<number, HTMLCanvasElement>();
/** Ortası yarı saydam, uçlara doğru seyrelen ince yatay fırça hamleleri. */
function makeSmear(seed: number): HTMLCanvasElement {
  const el = h('canvas'), c = el.getContext('2d')!, w = SMEAR_W, tall = SMEAR_H, next = sequence(seed), strokes = Math.round(tall * SMEAR_STROKES);
  el.width = (w + SMEAR_PAD * 2) * MAX_DPR; el.height = (tall + SMEAR_PAD * 2) * MAX_DPR;
  c.scale(MAX_DPR, MAX_DPR); c.translate(SMEAR_PAD, SMEAR_PAD); c.strokeStyle = SHADE; c.lineCap = 'round';
  for (let i = 0; i < strokes; i++) {
    const v = next() + next() - 1, room = (w / 2) * Math.sqrt(1 - v * v), reach = room * (0.16 + 0.5 * next() ** 1.5), mid = w / 2 + (next() + next() - 1) * (room - reach), at = (tall / 2) * (1 + v * 0.95);
    c.globalAlpha = SMEAR_ALPHA * (0.3 + next()); c.lineWidth = 2 + 15 * next() ** 2;
    c.beginPath(); c.moveTo(mid - reach, at); c.quadraticCurveTo(mid, at + (next() - 0.5) * 14, mid + reach, at + (next() - 0.5) * 7); c.stroke();
  }
  return el;
}
const smearOf = (seed: number): HTMLCanvasElement => { let el = smears.get(seed); if (!el) smears.set(seed, el = makeSmear(seed)); return el; };
/** Yazının altındaki gölge. */
export function smear(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, seed: number): void {
  const padX = (SMEAR_PAD * w) / SMEAR_W, padY = (SMEAR_PAD * h) / SMEAR_H;
  c.drawImage(smearOf(seed), x - padX, y - padY, w + padX * 2, h + padY * 2);
}
/** Lekeler yükleme ekranında boyanır; ilk istemde oyun takılmaz. */
export function prepareInk(): void { for (let i = 0; i < DAB_KINDS; i++) dabs[i] ??= makeDab(i); Object.values(SMEARS).forEach(smearOf); }

/** Boyu CSS pikseliyle verilen küçük tuval. */
export class Sheet {
  readonly el = document.createElement('canvas');
  readonly c = this.el.getContext('2d')!;
  w = 0; h = 0;
  constructor(parent: ParentNode, className: string) { this.el.className = className; this.el.setAttribute('aria-hidden', 'true'); parent.append(this.el); }
  /** Boy değiştiyse true. */
  fit(w: number, h: number): boolean {
    if (w === this.w && h === this.h) return false;
    this.w = w; this.h = h;
    const dpr = Math.min(MAX_DPR, devicePixelRatio);
    this.el.width = Math.round(w * dpr); this.el.height = Math.round(h * dpr);
    this.el.style.width = `${w}px`; this.el.style.height = `${h}px`;
    this.c.setTransform(dpr, 0, 0, dpr, 0, 0);
    return true;
  }
  clear(): CanvasRenderingContext2D { this.c.clearRect(0, 0, this.w, this.h); return this.c; }
}

/** Saklanan boyayı tuvalle aynı piksel ızgarasında tutar. */
export class InkLayer {
  private readonly canvas = h('canvas');
  private readonly context = this.canvas.getContext('2d')!;
  dirty = true;

  begin(c: CanvasRenderingContext2D): CanvasRenderingContext2D {
    const { canvas, context } = this;
    if (canvas.width !== c.canvas.width || canvas.height !== c.canvas.height) {
      canvas.width = c.canvas.width; canvas.height = c.canvas.height;
    }
    context.resetTransform();
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.setTransform(c.getTransform());
    this.dirty = false;
    return context;
  }
  stamp(c: CanvasRenderingContext2D): void {
    c.save(); c.resetTransform(); c.globalAlpha = 1; c.drawImage(this.canvas, 0, 0); c.restore();
  }
}

const MASK_W = 1536, MASK_H = 128, GRAIN = 384, GRAIN_SLOPE = 0.45;
const toTile = (draw: (c: CanvasRenderingContext2D) => void, w: number, h: number): HTMLCanvasElement => {
  const el = document.createElement('canvas'); el.width = w; el.height = h;
  draw(el.getContext('2d')!);
  return el;
};
const toUrl = (el: HTMLCanvasElement): string => `url(${el.toDataURL()})`;
/** Yazının çizilme ve tozlaşma maskesi: solu dolu, sağı boş, ortası zerre zerre. */
export const dustMask = (): string => toUrl(toTile((c) => {
  const next = sequence(5), third = MASK_W / 3;
  c.fillRect(0, 0, third * 1.12, MASK_H);
  for (let i = 0; i < 26000; i++) {
    const t = next() ** 1.9, r = 0.8 + next() * 3.4 * (1 - t);
    c.fillRect(third * 1.1 + t * third * 0.86, next() * MASK_H, r * 1.6, r);
  }
}, MASK_W, MASK_H));
/** Büyük harflerdeki kuru tebeşir dokusu. */
export const grainTile = (): HTMLCanvasElement => toTile((c) => {
  const next = sequence(9);
  c.fillRect(0, 0, GRAIN, GRAIN);
  c.globalCompositeOperation = 'destination-out';
  c.lineCap = 'round';
  for (let i = 0; i < 3400; i++) {
    const x = next() * GRAIN, y = next() * GRAIN, long = 0.6 + next() ** 6 * 20, rise = long * (GRAIN_SLOPE + (next() - 0.5) * 0.7);
    c.globalAlpha = 0.08 + next() ** 3 * 0.8; c.lineWidth = 0.4 + next() * 0.8;
    for (const [dx, dy] of [[0, 0], [-GRAIN, 0], [0, GRAIN]] as const) { c.beginPath(); c.moveTo(x + dx, y + dy); c.lineTo(x + dx + long, y + dy - rise); c.stroke(); }
  }
}, GRAIN, GRAIN);
export const grainMask = (): string => toUrl(grainTile());

/** Soldan sağa yazılan, giderken tozlaşan öğe. Zamanı `update` sürer; aynı an hep aynı kareyi verir. */
export class Written {
  shown = false; p = 0;
  constructor(readonly el: HTMLElement, private readonly enter = 0.42, private readonly leave = 0.36) { this.write(); }
  /** Silinir; gösterilince baştan yazılır. */
  restart(): void { this.p = 0; this.write(); }
  update(dt: number): void {
    const to = this.shown ? 1 : 0;
    if (this.p === to) return;
    this.p = approach(this.p, to, dt, this.shown ? this.enter : this.leave);
    this.write();
  }
  private write(): void {
    this.el.style.setProperty('--p', this.p.toFixed(3));
    this.el.classList.toggle('writing', this.p < 1);
    this.el.classList.toggle('leaving', !this.shown && this.p > 0);
    this.el.style.visibility = this.p > 0 ? 'visible' : 'hidden';
  }
}

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '', parent?: ParentNode): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  parent?.append(el);
  return el;
}
