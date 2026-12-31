/** Final afişi: kahramanın buğday tarlasındaki gerçek fotoğrafı. Oyuncunun son çizgisi, silahının ucundan göğe ince bir ışık mührü olarak açılır. Aynı çizgi hep aynı mührü verir. */
import { GAME, fill } from '../config';
import type { Element, Lang } from '../contracts';
import { QUESTS, REGION_NAMES } from '../story/quests';
import type { Finale } from '.';
import { ELEMENT_COLOR, TAU, h, sequence, smooth } from './ink';
import { drawName } from './logo';
import { TEXT } from './metin';

export const POSTER_W = 1080, POSTER_H = 1350;
type Picture = HTMLCanvasElement | HTMLImageElement;
/** Oyunun çektiği resim. `sky`: göğün göründüğü yer beyaz, önünü kapatan her şey siyah. `tip`: silahın ucu, 0..1. */
export interface Portrait { picture: Picture; sky: Picture; tip: { x: number; y: number } }
type Ctx = CanvasRenderingContext2D;
type Point = { x: number; y: number };

/** Çizgiyi kendi ana yönüne yatırır: u 0..1 boyunca, v aynı ölçekte enine. */
export function straighten(line: readonly Point[]): { u: number; v: number }[] {
  const n = line.length, mx = line.reduce((a, p) => a + p.x, 0) / n, my = line.reduce((a, p) => a + p.y, 0) / n;
  let xx = 0, yy = 0, xy = 0;
  for (const p of line) { xx += (p.x - mx) ** 2; yy += (p.y - my) ** 2; xy += (p.x - mx) * (p.y - my); }
  const a = 0.5 * Math.atan2(2 * xy, xx - yy), cos = Math.cos(a), sin = Math.sin(a);
  const turned = line.map((p) => ({ u: (p.x - mx) * cos + (p.y - my) * sin, v: (p.y - my) * cos - (p.x - mx) * sin }));
  const low = Math.min(...turned.map((p) => p.u)), span = Math.max(...turned.map((p) => p.u)) - low || 1;
  return turned.map((p) => ({ u: (p.u - low) / span, v: p.v / span }));
}
const seedOf = (line: readonly Point[]): number => straighten(line).reduce((s, p) => (Math.imul(s, 31) + Math.round(p.u * 400) + Math.round(p.v * 400) * 7) >>> 0, 17) % 100000;

/** Mührün göğe asıldığı yer ve yarıçapı; yaprak sayısı ve en çok açıldığı pay. */
const SEAL = { x: 540, y: 618, r: 300, folds: 6, spread: 4, wide: 0.3 };
/** Adın taban çizgisi ve eni. */
const NAME = { y: 283, wide: 700 };
const GLOW = '#FFCF7A';

function star(c: Ctx, x: number, y: number, r: number, color: string, alpha = 1): void {
  const halo = c.createRadialGradient(x, y, 0, x, y, r * 2.4);
  halo.addColorStop(0, `${color}aa`); halo.addColorStop(0.3, `${color}33`); halo.addColorStop(1, `${color}00`);
  c.globalAlpha = alpha; c.fillStyle = halo; c.beginPath(); c.arc(x, y, r * 2.4, 0, TAU); c.fill();
  c.fillStyle = '#FFFDF2'; c.beginPath();
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, d = i % 2 ? r * 0.1 : r * (i % 4 ? 0.6 : 1); c[i ? 'lineTo' : 'moveTo'](x + Math.sin(a) * d, y - Math.cos(a) * d); }
  c.fill();
}

/** Çizgi ve aynadaki eşi bir yaprak olur, yapraklar ortadan açılır. Siyah üstüne ışık olarak çizilir; resme perde kipinde eklenince parlak bulutun arkasında kalmış gibi erir. */
function seal(c: Ctx, finale: Finale, tip: Point | null): void {
  const seed = seedOf(finale.line), next = sequence(seed + 1), folds = SEAL.folds + (seed % SEAL.spread), { r: R } = SEAL, line = straighten(finale.line);
  // Yaprağın iki ucu eksene oturur ki eşiyle buluşsun.
  const first = line[0]!, last = line[line.length - 1]!, run = last.u - first.u || 1, petal = line.map((p) => ({ u: p.u, v: p.v - first.v - ((last.v - first.v) * (p.u - first.u)) / run }));
  const wide = Math.min(1.6, SEAL.wide / Math.max(0.05, ...petal.map((p) => Math.abs(p.v))));
  const trace = (turn: number, mirror: 1 | -1, scale: number): void => {
    const cos = Math.cos(turn), sin = Math.sin(turn);
    petal.forEach((p, i) => { const u = p.u * R * scale, v = p.v * mirror * wide * R * scale; c[i ? 'lineTo' : 'moveTo'](cos * u - sin * v, sin * u + cos * v); });
  };
  const all = (mirror: 1 | -1, scale: number, off = 0): void => { for (let k = 0; k < folds; k++) trace(-TAU / 4 + ((k + off) / folds) * TAU, mirror, scale); };
  const ray = c.createRadialGradient(0, 0, 0, 0, 0, R); ray.addColorStop(0, '#FFF3C9'); ray.addColorStop(0.45, '#FFE9B8a0'); ray.addColorStop(1, '#FFF8E0');
  const ink = (width: number, alpha: number, blur: number, path: () => void): void => {
    c.globalAlpha = alpha; c.lineWidth = width; c.strokeStyle = ray; c.shadowColor = GLOW; c.shadowBlur = blur; c.beginPath(); path(); c.stroke();
  };
  c.save(); c.translate(SEAL.x, SEAL.y); c.lineJoin = c.lineCap = 'round'; c.globalCompositeOperation = 'lighter';
  const haze = c.createRadialGradient(0, 0, 0, 0, 0, R * 1.25); haze.addColorStop(0, '#FFCF7A40'); haze.addColorStop(0.6, '#FFCF7A16'); haze.addColorStop(1, '#FFCF7A00');
  c.fillStyle = haze; c.fillRect(-R * 1.3, -R * 1.3, R * 2.6, R * 2.6);
  ink(5, 0.16, 34, () => { all(1, 1); all(-1, 1); });
  ink(1.1, 0.5, 5, () => { all(1, 0.6, 0.5); all(-1, 0.6, 0.5); });
  ink(1.5, 0.75, 8, () => all(-1, 1));
  ink(2.1, 1, 12, () => all(1, 1));
  // Uçları bağlayan ince yaylar yıldız haritası gibi yer yer kesiktir.
  ink(1.1, 0.55, 5, () => { for (let k = 0; k < folds; k++) { const a = -TAU / 4 + (k / folds) * TAU, open = 0.1 + next() * 0.12; c.moveTo(Math.cos(a + open) * R, Math.sin(a + open) * R); c.arc(0, 0, R, a + open, a + TAU / folds - 0.1 - next() * 0.12); } });
  // Silahın ucundan mührün ortasına giden iplik: çizgiyi o çekmiştir.
  const x = (tip?.x ?? 0) - SEAL.x, y = (tip?.y ?? 0) - SEAL.y;
  if (tip) ink(1.8, 0.9, 12, () => { c.moveTo(x, y); c.quadraticCurveTo(x * 0.62 + y * 0.3, y * 0.62 - x * 0.3 - 40, 0, 0); });
  c.shadowBlur = 0;
  // En çok kullanılan büyüler: yaprak uçlarında elementinin renginde birer yıldız.
  for (let k = 0; k < folds; k++) {
    const a = -TAU / 4 + (k / folds) * TAU, element = finale.spells[k]?.split('.')[1] as Element | undefined;
    star(c, Math.cos(a) * R, Math.sin(a) * R, element ? 24 : 13, element ? ELEMENT_COLOR[element] : GLOW);
  }
  for (let i = 0; i < 54; i++) { const a = next() * TAU, d = R * (0.2 + next() * 1.35); star(c, Math.cos(a) * d, Math.sin(a) * d, 2 + next() ** 5 * 11, GLOW, 0.9); }
  star(c, 0, 0, 20, GLOW);
  c.restore();
}

/** Resmi, oranını bozmadan kâğıdı dolduracak kadar büyütür. */
function cover(c: Ctx, from: Picture): void {
  const { width: w, height: t } = from, k = Math.max(POSTER_W / w, POSTER_H / t);
  c.drawImage(from, (POSTER_W - w * k) / 2, (POSTER_H - t * k) / 2, w * k, t * k);
}
const CREAM = '#FFF6DC', DUSK = '38 22 44';
/** Yazının altında başakların karardığı yer, yukarıdan pay. */
const SHADE_FROM = 0.72;

/** `portrait` yoksa kâğıtta yalnız akşam göğü kalır; mühür ve yazı yine basılır. */
export function drawPoster(canvas: HTMLCanvasElement, finale: Finale, lang: Lang, portrait: Portrait | null): void {
  canvas.width = POSTER_W; canvas.height = POSTER_H;
  const c = canvas.getContext('2d')!, light = h('canvas'); light.width = POSTER_W; light.height = POSTER_H;
  c.imageSmoothingQuality = 'high';
  if (portrait) cover(c, portrait.picture);
  else { const sky = c.createLinearGradient(0, 0, 0, POSTER_H); ['#5660C4', '#9C86CC', '#E9A9A6', '#E3B34A'].forEach((s, i) => sky.addColorStop(i / 3, s)); c.fillStyle = sky; c.fillRect(0, 0, POSTER_W, POSTER_H); }

  const l = light.getContext('2d')!; l.fillStyle = '#000'; l.fillRect(0, 0, POSTER_W, POSTER_H);
  const tip = portrait && { x: portrait.tip.x * POSTER_W, y: portrait.tip.y * POSTER_H };
  seal(l, finale, tip);
  if (portrait) { l.globalCompositeOperation = 'multiply'; cover(l, portrait.sky); }
  // Silahın ucundaki yıldız dağların önündedir; maske onu kesmez.
  if (tip) { l.globalCompositeOperation = 'lighter'; star(l, tip.x, tip.y, 40, GLOW); l.globalAlpha = 1; }
  c.globalCompositeOperation = 'screen'; c.drawImage(light, 0, 0); c.globalCompositeOperation = 'source-over';

  const dusk = c.createLinearGradient(0, POSTER_H * SHADE_FROM, 0, POSTER_H);
  for (let i = 0; i <= 8; i++) dusk.addColorStop(i / 8, `rgb(${DUSK} / ${(smooth(i / 8) * 0.84).toFixed(3)})`);
  c.fillStyle = dusk; c.fillRect(0, 0, POSTER_W, POSTER_H);

  const say = (text: string, y: number, font: string, alpha = 1): void => { c.font = font; c.globalAlpha = alpha; c.fillText(text, POSTER_W / 2, y); };
  drawName(c, POSTER_W / 2, NAME.y, NAME.wide);
  c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = CREAM;
  c.shadowColor = `rgb(${DUSK} / 0.7)`; c.shadowBlur = 24;
  const at = QUESTS.find((q) => q.id === finale.firstLine), minutes = Math.max(1, Math.round(finale.seconds / 60));
  const facts = [new Intl.DateTimeFormat(lang, { dateStyle: 'long' }).format(finale.date), `${minutes} ${TEXT.minutes[lang]}`, at && `${TEXT.firstPath[lang]}: ${REGION_NAMES[at.region][lang]}`];
  say(TEXT.posterClaim[lang], 1214, '500 70px "Grenze Gotisch"');
  say(facts.filter(Boolean).join('  ·  '), 1264, '500 27px "Alegreya Sans"', 0.9);
  say(`${fill('{{author}}')}  ·  ${GAME.authorUrl.replace('https://', '')}`, 1310, '500 22px "Alegreya Sans"', 0.72);
  c.globalAlpha = 1; c.shadowBlur = 0;
}

/** Oyun çizemediğinde basılan hazır fotoğraf ve silahın onun içindeki yeri. */
const STOCK = { picture: 'afis', sky: 'afis-gok', tip: { x: 0.722, y: 0.404 } };
export async function stockPortrait(): Promise<Portrait | null> {
  const load = async (name: string): Promise<HTMLImageElement> => { const img = new Image(); img.src = `${import.meta.env.BASE_URL}img/perde/${name}.avif`; await img.decode(); return img; };
  try { const [picture, sky] = await Promise.all([load(STOCK.picture), load(STOCK.sky)]); return { picture, sky, tip: STOCK.tip }; } catch { return null; }
}
