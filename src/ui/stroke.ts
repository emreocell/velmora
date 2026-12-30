/** Fırçayla çekilmiş çubuk: mürekkep zemini, sıcaktan soğuğa kayan boya, ucu sivrilen hamle ve geride kalan açık iz. */
import { CHALK, SHADE, clamp01, h, hash, mix, noise, pen, sequence, smooth } from './ink';

/** Uç biçimi; renk seçilmese de çubuğu tanıtır: bıçak ağzı, damla, tel tel rüzgâr. */
export type Tip = 'blade' | 'drop' | 'wisp';
export interface Paint { /** Baştan uca: sıcak, asıl, soğuk. */ readonly hues: readonly [string, string, string]; readonly tip: Tip; readonly seed: number }
export interface Stroke { x: number; /** Orta çizgi. */ y: number; w: number; h: number; paint: Paint; /** 0..1 */ value: number; /** Geride kalan izin ucu, 0..1. */ trail?: number; /** Boyanın akışı, piksel. */ flow?: number; /** Boyanın parlaklığı 0..1; nabız ve soluk. */ glow?: number }

export const PAINTS = {
  life: { hues: ['#FFB061', '#E2493A', '#8E2A63'], tip: 'blade', seed: 3 },
  mana: { hues: ['#B5EFDD', '#3F97DE', '#4B3FA8'], tip: 'drop', seed: 5 },
  breath: { hues: ['#FFF6D8', '#D9E8BE', '#8CC9CF'], tip: 'wisp', seed: 7 },
  foe: { hues: ['#FFC27A', '#DE5138', '#7F2B62'], tip: 'blade', seed: 11 },
  keeper: { hues: ['#FFD98A', '#E8683A', '#74347F'], tip: 'blade', seed: 13 },
} as const satisfies Record<string, Paint>;

const TEX_W = 512, TEX_H = 64, DABS = 1500, STEP = 3;
/** Ucun boyu, çubuk kalınlığının katı. */
const REACH: Record<Tip, number> = { blade: 2.6, drop: 0.75, wisp: 5 };
/** Boyanın başı: küt ama köşesiz. */ const HEEL = 0.7;
/** Zeminin boyadan taşması, piksel ve kalınlığın payı. */ const SPILL = 3, SPILL_SHARE = 0.16, AFTER = 9;
const GROUND = 0.84, TRAIL = '#FFE9BE', STREAKS = 7, STREAK_ALPHA = 0.34, FLOW_WRAP = 60, /** Kısalan hamlede renk geçişi de kısalır; bu pay yerinde kalır. */ UNROLLED = 0.25;

type Rgb = readonly [number, number, number];
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as unknown as Rgb;
const between = (a: Rgb, b: Rgb, t: number): Rgb => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const css = (c: Rgb): string => `rgb(${c.map(Math.round).join()})`;

/** Yan yana binlerce kısa hamleyle doldurulmuş boya; soldan sağa ve üstten alta sıcaktan soğuğa döner. */
function makePaint({ hues, seed }: Paint): HTMLCanvasElement {
  const el = h('canvas'); el.width = TEX_W; el.height = TEX_H;
  const c = el.getContext('2d')!, next = sequence(seed * 31), [warm, body, cool] = hues.map(rgb) as [Rgb, Rgb, Rgb], ink = rgb(SHADE), light = rgb(CHALK);
  const at = (t: number): Rgb => (t < 0.42 ? between(warm, body, smooth(t / 0.42)) : between(body, cool, smooth((t - 0.42) / 0.58)));
  for (let i = 0; i < DABS; i++) {
    const fill = i < DABS / 3, u = next(), v = next(), t = clamp01(u * 0.66 + v * 0.46 - 0.08 + (next() - 0.5) * 0.26), long = 14 + next() ** 2 * 80;
    let tone = at(t);
    if (v < 0.34) tone = between(tone, light, (0.34 - v) * 1.7 * next()); else if (v > 0.66) tone = between(tone, ink, (v - 0.66) * 1.5);
    c.strokeStyle = css(tone); c.lineCap = 'round'; c.globalAlpha = fill ? 1 : 0.25 + next() * 0.5; c.lineWidth = fill ? 9 : 1 + next() * 4.5;
    c.beginPath(); c.moveTo(u * TEX_W - long / 2, v * TEX_H); c.quadraticCurveTo(u * TEX_W, v * TEX_H + (next() - 0.5) * 6, u * TEX_W + long / 2, v * TEX_H + (next() - 0.5) * 4); c.stroke();
  }
  return el;
}
const textures = new Map<Paint, HTMLCanvasElement>();
const textureOf = (p: Paint): HTMLCanvasElement => { let el = textures.get(p); if (!el) textures.set(p, (el = makePaint(p))); return el; };
/** Boyalar yükleme ekranında hazırlanır. */
export function preparePaints(): void { Object.values(PAINTS).forEach(textureOf); }

/** Hamlenin `s` pikselindeki yarı kalınlığı, 0..1. */
export function swell(s: number, w: number, tall: number, tip: Tip): number {
  const heel = Math.min(tall * HEEL, w * 0.4), reach = Math.min(tall * REACH[tip], w * 0.85), left = clamp01(s / heel), right = clamp01((w - s) / reach);
  const nose = tip === 'drop' ? Math.sqrt(1 - (1 - right) ** 2) : right ** (tip === 'wisp' ? 0.9 : 0.62);
  return (0.35 + 0.65 * Math.sqrt(1 - (1 - left) ** 2)) * nose;
}
/** Kenarı titrek hamlenin yolu. */
function trace(c: CanvasRenderingContext2D, x: number, y: number, w: number, tall: number, tip: Tip, seed: number): void {
  const n = Math.max(2, Math.ceil(w / STEP)), rough = Math.min(1.5, tall * 0.09);
  c.beginPath();
  for (let side = -1; side <= 1; side += 2) for (let i = 0; i <= n; i++) {
    const k = side < 0 ? i : n - i, s = (k / n) * w, half = (tall / 2) * swell(s, w, tall, tip);
    const bow = noise((x + s) / 70, seed) * tall * 0.07 - (tip === 'blade' ? smooth((s - w + tall * 2) / (tall * 2)) * tall * 0.2 : 0);
    c.lineTo(x + s, y + bow + side * half + noise((x + s) / 6.5, seed + side + 3) * rough * Math.min(1, half));
  }
  c.closePath();
}
/** Hamlenin ucunda kuruyan birkaç kıl izi. */
function hairs(c: CanvasRenderingContext2D, x: number, y: number, tall: number, long: number, color: string, alpha: number, seed: number): void {
  for (let i = 0; i < 5; i++) { const v = (i / 4 - 0.5) * tall * 0.62, from = x - long * (0.7 + hash(seed + i) * 0.6); pen.line(from, y + v, x + long * (hash(seed + i + 9) - 0.25), y + v * 0.8 - 1, 1.5, seed + i, 0.4); }
  pen.ink(c, color, alpha, 0);
}

/** Mürekkep zemini: açık gökte de karda da boyayı taşır. */
export function ground(c: CanvasRenderingContext2D, x: number, y: number, w: number, tall: number, seed: number, alpha = 1): void {
  const spill = SPILL + tall * SPILL_SHARE, deep = tall + spill * 2;
  c.fillStyle = SHADE;
  c.globalAlpha = 0.24 * alpha; trace(c, x - spill * 2.2, y + 1, w + spill * 3.6 + AFTER, deep + spill * 1.5, 'blade', seed + 2); c.fill();
  c.globalAlpha = GROUND * alpha; trace(c, x - spill, y, w + spill + AFTER, deep, 'blade', seed + 1); c.fill();
  hairs(c, x + w + AFTER, y, deep, 12, SHADE, 0.7 * alpha, seed + 20); hairs(c, x - spill, y, deep, 7, SHADE, 0.6 * alpha, seed + 40);
  c.globalAlpha = 1;
}

/** Zeminin çevresinde tek renk hamle; az canın uyarısı. */
export function rim(c: CanvasRenderingContext2D, x: number, y: number, w: number, tall: number, seed: number, color: string, alpha: number): void {
  const spill = SPILL + tall * SPILL_SHARE;
  trace(c, x - spill, y, w + spill + AFTER, (tall + spill * 2) * 1.06, 'blade', seed + 1);
  c.strokeStyle = color; c.lineJoin = 'round'; c.globalAlpha = alpha * 0.35; c.lineWidth = 5; c.stroke(); c.globalAlpha = alpha; c.lineWidth = 1.8; c.stroke(); c.globalAlpha = 1;
}

/** İz ve boya; zemini `ground` çeker. */
export function stroke(c: CanvasRenderingContext2D, o: Stroke): void {
  const { x, y, w, h: tall, paint, value } = o, { tip, seed } = paint, glow = o.glow ?? 1, long = w * clamp01(value), trail = w * clamp01(o.trail ?? 0);
  if (trail > long + 0.5) { c.fillStyle = TRAIL; c.globalAlpha = 0.92; trace(c, x, y, trail, tall * 0.86, tip, seed + 4); c.fill(); hairs(c, x + trail, y, tall * 0.7, 7, TRAIL, 0.8, seed + 60); }
  if (long < 1) { c.globalAlpha = 1; return; }
  c.save();
  trace(c, x, y, long, tall, tip, seed); c.clip();
  c.globalAlpha = 1; c.drawImage(textureOf(paint), x, y - tall * 0.62, mix(long, w, UNROLLED), tall * 1.24);
  // Akan boya: hamle boyunca kayan ince ışık telleri.
  c.strokeStyle = CHALK; c.lineCap = 'round';
  for (let i = 0; i < Math.min(STREAKS, tall * 0.5); i++) {
    const at = (hash(seed + i * 3) * (w + FLOW_WRAP) + (o.flow ?? 0) * (0.6 + hash(seed + i))) % (w + FLOW_WRAP) - FLOW_WRAP, lane = y + (hash(seed + i * 3 + 1) - 0.62) * tall * 0.7;
    c.globalAlpha = STREAK_ALPHA * (0.4 + 0.6 * hash(seed + i * 3 + 2)); c.lineWidth = Math.max(0.8, tall * 0.075);
    c.beginPath(); c.moveTo(at, lane); c.quadraticCurveTo(at + 18, lane - 1, at + FLOW_WRAP * (0.4 + 0.5 * hash(seed + i)), lane + 0.6); c.stroke();
  }
  if (glow < 1) { c.globalAlpha = (1 - glow) * 0.62; c.fillStyle = SHADE; c.fillRect(x, y - tall, long, tall * 2); }
  c.restore();
  if (tip === 'wisp') for (const v of [-1, 1]) { pen.line(x + long * 0.35, y + v * tall * 0.75, x + long * (v < 0 ? 0.86 : 0.7), y + v * tall * 0.62, 1.4, seed + v, 1.2); }
  if (tip === 'wisp') pen.ink(c, paint.hues[0], 0.7 * glow, 0.4);
}
