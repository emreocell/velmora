/** Oyunun logosu: tebeşir dokulu ad ve arkasındaki yarım kalmış çember. Açılış çemberi, afiş adı buradan çizer. */
import { GAME } from '../config';
import { CHALK, TAU, grainTile, h, pen, smooth } from './ink';

/** Çemberin başladığı açı ve taradığı pay. */ export const FROM = (104 / 360) * TAU, SWEEP = (212 / 360) * TAU;
/** Çember harflerin arkasından geçerken bırakılan boşluk, harf boyuna pay. */ const GAP = 0.2;
/** Çember üstündeki düğümler: yayın neresinde ve ne büyüklükte. */
const NODES = [[0.09, 8], [0.36, 12], [0.6, 9], [0.785, 17], [0.93, 7]] as const;
/** Adın yazısı; ui.css `.display` ile aynı. */ const WEIGHT = 500, SPACING = 0.01;
/** 1080 yüksekliğindeki açılışta adın boyu, px; tebeşir dokusu ve gölge bu boya göre ölçeklenir. */ const FULL = 236;
type Ctx = CanvasRenderingContext2D;

/** Çember `m, m` ortalı, `r` yarıçaplı; `p` çizilmiş payı. */
export function drawRing(c: Ctx, m: number, r: number, p: number): void {
  const end = FROM + SWEEP * p, thin = r / 350;
  const until = (a0: number, a1: number, radius: number, width: number, seed: number): void => { const to = Math.min(a1, end); if (to > a0 + 0.01) pen.arc(m, m, radius, radius, a0, to, width, seed, 1.6); };
  for (let i = 0; i < 46; i++) { const a = FROM + SWEEP + ((i + 0.5) / 46) * (TAU - SWEEP); pen.arc(m, m, r, r, a, a + 0.012, 1.5, i, 0); }
  pen.ink(c, CHALK, 0.42, 0.5);

  until(FROM, FROM + SWEEP, r, 3.4, 2); until(FROM + 0.02, FROM + SWEEP - 0.06, r - 2.5, 1.4, 12); until(FROM + 0.16, FROM + SWEEP - 0.3, r - 13 * thin, 2, 3);
  until(FROM + 0.5, FROM + SWEEP - 0.9, r + 15 * thin, 1.5, 4); until(FROM + SWEEP * 0.62, FROM + SWEEP + 0.16, r + 30 * thin, 1.2, 5);
  pen.ink(c);
  for (let i = 0; i < 90; i++) {
    const u = 0.17 + (i / 90) * 0.55, a = FROM + SWEEP * u, long = i % 9 === 0 ? 15 : i % 3 === 0 ? 8 : 5;
    if (u < p) pen.line(m + Math.cos(a) * (r + 2), m + Math.sin(a) * (r + 2), m + Math.cos(a) * (r + 2 + long * thin), m + Math.sin(a) * (r + 2 + long * thin), 1.4, i, 0);
  }
  pen.ink(c, CHALK, 0.85, 0.7);
  for (const [u, size] of NODES) if (u < p) node(c, m, r, FROM + SWEEP * u, size * Math.max(0.7, thin), smooth((p - u) * 9));
}
function node(c: Ctx, m: number, r: number, a: number, size: number, grown: number): void {
  const x = m + Math.cos(a) * r, y = m + Math.sin(a) * r, cos = Math.cos(a), sin = Math.sin(a), arm = size * 2.7 * grown;
  pen.circle(x, y, size * grown + 0.5, 2, Math.round(size)); pen.circle(x, y, size * 0.45 * grown + 0.5, 1.6, Math.round(size) + 3);
  pen.line(x - cos * arm, y - sin * arm, x + cos * arm, y + sin * arm, 1.8, 3, 0); pen.line(x + sin * arm, y - cos * arm, x - sin * arm, y + cos * arm, 1.8, 4, 0);
  pen.ink(c);
}

/** Adın yazısını kurar; sonraki `fillText` logonun harflerini basar. */
export function setName(c: Ctx, size: number): void {
  c.font = `${WEIGHT} ${size}px "Grenze Gotisch"`; c.letterSpacing = `${size * SPACING}px`; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.lineJoin = 'round';
}
/** Çember harflerin arkasından geçerken kesilir; ad temiz okunur. */
export function clearBehindName(c: Ctx, size: number, x: number, baseline: number): void {
  c.save(); setName(c, size);
  c.globalCompositeOperation = 'destination-out'; c.lineWidth = size * GAP; c.strokeText(GAME.name, x, baseline); c.fillText(GAME.name, x, baseline);
  c.restore();
}

/** Adın gölgesi: aşağı kayma, yayılma (px, `FULL` boyda) ve koyuluk; yazi.css'teki başlık gölgesi. */
const HALO = [[5, 44, 0.6], [3, 16, 0.7], [1, 5, 0.75]] as const;

/** Açılıştaki ad, tuvalde: `x` ortası, `y` taban çizgisi, `wide` eni. */
export function drawName(c: Ctx, x: number, y: number, wide: number): void {
  const el = h('canvas'), ink = el.getContext('2d')!; el.width = c.canvas.width; el.height = c.canvas.height;
  setName(ink, FULL);
  const k = wide / ink.measureText(GAME.name).width; setName(ink, FULL * k);
  ink.fillStyle = CHALK;
  for (const [drop, blur, alpha] of HALO) { ink.shadowOffsetY = drop * k; ink.shadowBlur = blur * k; ink.shadowColor = `rgb(43 49 88 / ${alpha})`; ink.fillText(GAME.name, x, y); }
  // Doku gölgeyi de keser; CSS maskesi de öyle yapar. Yoksa çizikler lekeye döner.
  const grain = ink.createPattern(grainTile(), 'repeat')!; grain.setTransform(new DOMMatrix([k, 0, 0, k, x - wide / 2, y - FULL * k]));
  ink.shadowColor = 'transparent'; ink.globalCompositeOperation = 'destination-in'; ink.fillStyle = grain; ink.fillRect(0, 0, el.width, el.height);
  c.drawImage(el, 0, 0);
}
