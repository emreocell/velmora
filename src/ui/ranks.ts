/** Ustalığın büyü yuvasındaki çizimi: ince halka, beş çentik, üst yeteneğin küçük mührü ve basamak anının parıltısı. */
import { HOLD_RANK, TOP_RANK } from '../combat/mastery';
import { SIGNS, glyph } from './glyphs';
import { CHALK, TAU, dab, pen, smooth, type Glyph } from './ink';

const NOTCHES = TOP_RANK, START = -TAU / 4, THIN = 1.5;
/** Halkanın mühürden açıklığı; dolum halkasıyla aynı yerdedir, dolarken ona bırakır. */
const GAP = 7;
/** Çentiğin yarı boyu: açılan uzun, bekleyen kısa. */
const LONG = 4.2, SHORT = 1.6;
/** Üst yetenek dördüncü basamakta açılır; o güne dek soluk durur. */
const HIGH_SIZE = 9, HIGH_GAP = 12, DIM = 0.42;
/** Basamak anında açılan halkanın ve ışınların uzandığı yer, yarıçapın katı. */
const BURST = 1.1, RAYS = 12;

export interface Spot { x: number; y: number; r: number }

/** Kazanılan yol halkada yürür; beşinci basamakta halka kapanır. */
export function rankRing(c: CanvasRenderingContext2D, { x, y, r }: Spot, rank: number, share: number, color: string, alpha: number): void {
  if (alpha <= 0) return;
  const at = r + GAP, done = rank >= NOTCHES, end = done ? TAU : ((rank - 1 + share) / NOTCHES) * TAU;
  pen.arc(x, y, at, at, START, START + TAU, THIN * 0.7, 71, 0.4); pen.ink(c, CHALK, 0.34 * alpha, 0.5);
  if (end > 0.05) { pen.arc(x, y, at, at, START, START + end, THIN * (done ? 1.7 : 1.4), 72, 0.4); pen.ink(c, color, alpha, 0.8); }
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < NOTCHES; i++) {
      const on = i < rank; if (on !== (pass === 1)) continue;
      const a = START + (i / NOTCHES) * TAU, half = on ? LONG : SHORT, cos = Math.cos(a), sin = Math.sin(a);
      pen.line(x + cos * (at - half), y + sin * (at - half), x + cos * (at + half), y + sin * (at + half), on ? 2.6 : 1.8, 73 + i, 0);
    }
    pen.ink(c, CHALK, (pass ? 1 : 0.6) * alpha, 0.8);
  }
}

/** Üst yeteneğin yuvası, mühürle Büyük Mühür arasında: kapalıyken soluk bir yıldız, açılınca elementin renginde. */
export function highSeal(c: CanvasRenderingContext2D, { x, y, r }: Spot, cx: number, cy: number, rank: number, color: string, alpha: number): void {
  const far = Math.hypot(cx - x, cy - y) || 1, reach = r + GAP + HIGH_GAP, px = x + ((cx - x) / far) * reach, py = y + ((cy - y) / far) * reach, open = rank >= HOLD_RANK[2], star = glyph(SIGNS.star);
  dab(c, px, py, HIGH_SIZE + 2, (open ? 0.95 : 0.6) * alpha, 2);
  pen.circle(px, py, HIGH_SIZE, open ? 1.5 : 1, 81); pen.glyph(star, px, py, HIGH_SIZE * 1.7, open ? 2.2 : 1.4); if (open) pen.glyph(star, px, py, HIGH_SIZE * 0.8, 2.4);
  pen.ink(c, open ? color : CHALK, (open ? 1 : DIM) * alpha, open ? 1 : 0.5);
}

/** Basamak anı: mühür parlar, halka açılır, ışınlar çekilir. `f` 1'den 0'a söner. */
export function rankBurst(c: CanvasRenderingContext2D, seal: Glyph, { x, y, r }: Spot, color: string, f: number): void {
  if (f <= 0) return;
  const q = 1 - f, open = smooth(q * 1.6), wide = r + GAP + open * r * BURST, bright = Math.min(1, f * 1.8), glow = c.createRadialGradient(x, y, r * 0.2, x, y, r * 2.1);
  glow.addColorStop(0, color); glow.addColorStop(1, `${color}00`); c.globalAlpha = 0.75 * bright; c.fillStyle = glow; c.beginPath(); c.arc(x, y, r * 2.1, 0, TAU); c.fill(); c.globalAlpha = 1;
  for (let i = 0; i < RAYS; i++) {
    const a = START + ((i + 0.5) / RAYS) * TAU, cos = Math.cos(a), sin = Math.sin(a), from = r + GAP + 4 + open * r * 0.45, long = (i % 2 ? 0.32 : 0.6) * r * f;
    pen.line(x + cos * from, y + sin * from, x + cos * (from + long), y + sin * (from + long), 2.6, 90 + i, 0);
  }
  pen.circle(x, y, wide, 3.2 * f + 0.4, 91); pen.ink(c, color, bright, 0.5);
  pen.glyph(seal, x, y, r * (1.3 + 0.22 * Math.sin(Math.min(1, q * 2.4) * Math.PI)), 4.4); pen.ink(c, CHALK, bright, 0);
}
