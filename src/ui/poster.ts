/** Final afişi: oyuncunun son çizgisi kişisel mühre döner, fırça fırça boyanmış göğe asılır. Aynı çizgi hep aynı afişi verir. */
import { GAME, fill } from '../config';
import type { Element, Lang, Weapon } from '../contracts';
import { QUESTS, REGION_NAMES } from '../story/quests';
import type { Finale } from '.';
import { SIGNS, SPELLS, glyph } from './glyphs';
import { CHALK, ELEMENT_COLOR, SHADE, TAU, clamp01, dab, hash, label, mix, noise, pen, sequence, smooth } from './ink';
import { TEXT } from './metin';

export const POSTER_W = 1080, POSTER_H = 1350;
const CX = 540, CY = 468, R = 352, HORIZON = 868, SUN_X = 800, HERO_X = 452, HERO_H = 158;
type Ctx = CanvasRenderingContext2D;
type Point = { x: number; y: number };
type Rgb = [number, number, number];

const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const blendRgb = (a: Rgb, b: Rgb, t: number): Rgb => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const css = ([r, g, b]: Rgb, light = 1): string => `rgb(${Math.min(255, r * light) | 0} ${Math.min(255, g * light) | 0} ${Math.min(255, b * light) | 0})`;
const ramp = (stops: [number, string][]): ((t: number) => Rgb) => {
  const list = stops.map(([at, hex]) => [at, rgb(hex)] as const);
  return (t) => {
    const i = Math.max(1, list.findIndex(([at]) => at >= t)), [a, from] = list[i - 1]!, [b, to] = list[i]!;
    return blendRgb(from, to, clamp01((t - a) / (b - a)));
  };
};
const SKY = ramp([[0, '#1D2350'], [0.3, '#30376F'], [0.52, '#5C4C86'], [0.7, '#A9687F'], [0.84, '#EDA268'], [1, '#FFE2A3'], [2, '#FFE2A3']]);
const FIELD = ramp([[0, '#F2C766'], [0.1, '#C98F3C'], [0.3, '#6E5248'], [0.6, '#3A3560'], [1, '#262C55'], [2, '#262C55']]);
const RIDGES = [{ y: 806, tall: 84, far: '#9C7FA6', seed: 3 }, { y: 838, tall: 74, far: '#6D659B', seed: 8 }, { y: 872, tall: 52, far: '#474C86', seed: 14 }];
const HAIRS = 5;

/** Kıllı fırça darbesi: yan yana ince, hafif farklı tonda çizgiler. */
function stroke(c: Ctx, x: number, y: number, angle: number, length: number, width: number, color: Rgb, bend: number, next: () => number): void {
  const dx = Math.cos(angle), dy = Math.sin(angle), hair = width / HAIRS;
  c.lineWidth = hair * 1.5;
  for (let i = 0; i < HAIRS; i++) {
    const off = (i - (HAIRS - 1) / 2) * hair, a = -length / 2 + next() * length * 0.22, b = length / 2 - next() * length * 0.22;
    c.strokeStyle = css(color, 0.93 + next() * 0.14);
    c.beginPath();
    c.moveTo(x + dx * a - dy * off, y + dy * a + dx * off);
    c.quadraticCurveTo(x - dy * (off + bend), y + dx * (off + bend), x + dx * b - dy * off, y + dy * b + dx * off);
    c.stroke();
  }
}

const skyAt = (x: number, y: number): Rgb => SKY(y / HORIZON + noise(x / 170, 3) * 0.05 + noise(y / 60, 5) * 0.03 + 0.14 * Math.exp(-(((x - SUN_X) / 330) ** 2)) * smooth(y / HORIZON - 0.2));

/** Gök, mührün çevresinde dönen darbelerle boyanır; ufka yaklaştıkça yatışır. */
function sky(c: Ctx, next: () => number): void {
  for (const [count, long, wide] of [[1500, 190, 40], [5200, 96, 15], [3000, 58, 7]] as const) for (let i = 0; i < count; i++) {
    const x = next() * (POSTER_W + 80) - 40, y = next() * (HORIZON + 40), d = Math.hypot(x - CX, y - CY), calm = smooth((y - 560) / 240);
    const around = Math.atan2(y - CY, x - CX) + TAU / 4 + (next() - 0.5) * 0.3, turn = Math.sin(around) * (1 - calm), angle = Math.atan2(turn, Math.cos(around) * (1 - calm) + (Math.cos(around) < 0 ? -calm : calm));
    const light = 1 + 0.2 * Math.exp(-(((d - R) / 90) ** 2)) + (next() - 0.5) * 0.16;
    c.globalAlpha = 0.5 + next() * 0.4;
    const color = skyAt(x + (next() - 0.5) * 60, y + (next() - 0.5) * 60);
    stroke(c, x, y, angle, long * (0.6 + next() * 0.7), wide * (0.6 + next() * 0.6), [color[0] * light, color[1] * light, color[2] * light], ((-long * long) / (8 * Math.max(120, d))) * (1 - calm), next);
  }
  c.globalAlpha = 1;
}

const LIT = rgb('#FFE9BC'), WARM = rgb('#E79A7C'), DUSK = rgb('#6A5289');
/** Bulut kümesi: güneşe bakan yanı aydınlık, altı mor. */
function cloud(c: Ctx, x: number, y: number, size: number, next: () => number): void {
  const toSun = Math.sign(SUN_X - x) || 1;
  for (let i = 0; i < 17; i++) {
    const u = next() * 2 - 1, r = size * (0.2 + 0.26 * next()) * (1.1 - Math.abs(u) * 0.7), px = x + u * size * 1.35, py = y - (1 - u * u) * size * 0.42 * next();
    for (let j = 0; j < 46; j++) {
      const a = next() * TAU, d = Math.sqrt(next()) * r, sx = px + Math.cos(a) * d, sy = py + Math.sin(a) * d * 0.62, facing = (Math.cos(a) * toSun * 0.75 - Math.sin(a) * 0.6) * (d / r);
      const color = facing > 0 ? blendRgb(WARM, LIT, clamp01(facing * 1.5)) : blendRgb(WARM, DUSK, clamp01(-facing * 1.7));
      c.globalAlpha = 0.34 + next() * 0.3;
      stroke(c, sx, sy, a + TAU / 4, r * 0.62, r * 0.17, color, -r * 0.09, next);
    }
  }
  c.globalAlpha = 1;
}

function ridge(c: Ctx, { y, tall, far, seed }: (typeof RIDGES)[number], next: () => number): void {
  const body = rgb(far), top = (x: number): number => y - tall * (0.55 + 0.7 * noise(x / 150, seed) + 0.28 * noise(x / 47, seed + 1) + 0.09 * noise(x / 13, seed + 2));
  c.beginPath(); c.moveTo(0, POSTER_H);
  for (let x = 0; x <= POSTER_W; x += 3) c.lineTo(x, top(x));
  c.lineTo(POSTER_W, POSTER_H); c.fillStyle = far; c.fill();
  c.save(); c.clip();
  for (let i = 0; i < 1500; i++) {
    const x = next() * POSTER_W, slope = top(x + 9) - top(x - 9), lit = slope * Math.sign(SUN_X - x) > 0, depth = next() ** 1.6;
    c.globalAlpha = (1 - depth) * 0.55;
    stroke(c, x, top(x) + depth * 120, Math.atan2(slope, 18) + (lit ? 0.5 : -0.5), 34, 8, lit ? blendRgb(body, LIT, 0.42) : blendRgb(body, rgb(SHADE), 0.4), 2, next);
  }
  c.restore(); c.globalAlpha = 1;
}

const hill = (x: number): number => 906 - 46 * Math.exp(-(((x - HERO_X) / 250) ** 2)) + noise(x / 120, 21) * 9 + (x / POSTER_W) * 16;
/** Başak tepesi; yazının durduğu yere doğru koyulaşır. */
function field(c: Ctx, next: () => number): void {
  c.beginPath(); c.moveTo(0, POSTER_H);
  for (let x = 0; x <= POSTER_W; x += 4) c.lineTo(x, hill(x));
  c.lineTo(POSTER_W, POSTER_H); c.fillStyle = css(FIELD(0.5)); c.fill();
  const rows = 9000;
  for (let i = 0; i < rows; i++) {
    const depth = i / rows, x = next() * POSTER_W, y = hill(x) + depth * (POSTER_H - 880) + 8, sway = noise(x / 90 + depth * 6, 31) * 0.35, tall = 16 + depth * 50;
    const sun = Math.exp(-(((x - SUN_X) / 380) ** 2)), color = FIELD(clamp01(depth * 1.25 + (1 - sun) * 0.07 + (next() - 0.5) * 0.12));
    c.globalAlpha = 0.75; c.lineWidth = 1.5 + depth * 4.5; c.strokeStyle = css(color, 0.85 + next() * 0.35);
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + sway * tall * 0.3, y - tall * 0.6, x + sway * tall + (next() - 0.5) * 8, y - tall); c.stroke();
  }
  c.globalAlpha = 1;
}

/** Sırtı dönük kahraman; güneş yanından ince ışık. Kutu 100 birim boy, ayak y=0. */
const FIGURE: [path: string, color: string][] = [
  ['M-8 -36 L-11 -2 L-13 1 L-4 1 L-2 -34 Z M1 -34 L5 -1 L4 1 L14 1 L11 -3 L10 -36 Z', '#2A2348'],
  ['M-13 -70 C-20 -58 -23 -48 -20 -38 L-16 -38 C-16 -48 -13 -56 -8 -64 Z', '#5A4038'],
  ['M-11 -74 C-15 -58 -15 -46 -13 -32 L13 -31 C15 -46 15 -60 11 -74 Z', '#6B4A34'],
  ['M-5 -81 C-14 -77 -17 -66 -19 -47 C-12 -42 -4 -45 3 -41 C13 -36 23 -41 33 -35 C25 -50 17 -72 7 -80 Z', '#31573A'],
  ['M-7 -92 C-9 -103 8 -105 10 -93 C12 -87 9 -80 4 -79 C-2 -78 -7 -82 -7 -92 Z', '#3B2A34'],
];
function figure(c: Ctx): Point {
  const k = HERO_H / 100, x = HERO_X, y = hill(HERO_X) + 10;
  c.save(); c.translate(x, y); c.scale(k, k);
  for (const [d, color] of FIGURE) {
    const path = new Path2D(d);
    c.fillStyle = color; c.fill(path);
    c.save(); c.clip(path); c.translate(-1.5, 1); c.strokeStyle = '#FFD890'; c.lineWidth = 2.4; c.globalAlpha = 0.85; c.stroke(path);
    c.translate(-7, 3); c.strokeStyle = color; c.globalAlpha = 0.9; c.lineWidth = 11; c.stroke(path); c.restore();
  }
  c.lineCap = 'round'; c.lineWidth = 2.6; c.strokeStyle = '#2E2136'; c.beginPath(); c.moveTo(-19, 2); c.quadraticCurveTo(-22, -50, -18, -104); c.stroke();
  c.lineWidth = 0.9; c.strokeStyle = '#FFD890'; c.beginPath(); c.moveTo(-18, 0); c.quadraticCurveTo(-21, -50, -17.4, -102); c.stroke();
  c.lineWidth = 3; c.strokeStyle = CHALK; c.shadowColor = CHALK; c.shadowBlur = 26; c.beginPath(); c.arc(-17, -114, 9.5, 2, 6.4); c.stroke();
  c.restore();
  return { x: x - 17 * k, y: y - 116 * k };
}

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

const PETAL_FROM = 0.2, PETAL_TO = 0.9, FOLDS_MIN = 5, FOLDS_SPREAD = 4;
function seal(c: Ctx, finale: Finale, seed: number, next: () => number): void {
  const petal = straighten(finale.line), folds = FOLDS_MIN + (seed % FOLDS_SPREAD), reach = PETAL_TO - PETAL_FROM, wide = Math.min(1.25, 0.62 / Math.max(0.05, ...petal.map((p) => Math.abs(p.v))));
  const copy = (turn: number, mirror: number, scale: number, width: number): void => {
    const cos = Math.cos(turn), sin = Math.sin(turn), last = petal.length - 1;
    petal.forEach((p, i) => {
      const r = (PETAL_FROM + p.u * reach) * R * scale, v = p.v * mirror * wide * reach * R * scale;
      pen.to(CX + cos * r - sin * v, CY + sin * r + cos * v, width * (0.3 + 0.7 * smooth(Math.min(i, last - i) / (last * 0.12))));
    });
    pen.lift();
  };
  const glow = (blur: number, alpha: number, shade: number): void => { c.save(); c.shadowColor = '#FFDf9A'; c.shadowBlur = blur; pen.ink(c, CHALK, alpha, shade); c.restore(); };

  for (let i = 0; i < folds; i++) copy(-TAU / 4 + ((i + 0.5) / folds) * TAU, -1, 0.74, 1.8);
  pen.ink(c, CHALK, 0.5, 0.4);
  for (let i = 0; i < folds; i++) { copy(-TAU / 4 + (i / folds) * TAU, -1, 1, 2); }
  pen.ink(c, CHALK, 0.62, 0.5);
  for (let i = 1; i < folds; i++) copy(-TAU / 4 + (i / folds) * TAU, 1, 1, 3.4);
  glow(12, 0.95, 0.8);
  copy(-TAU / 4, 1, 1, 6.5); glow(30, 1, 1);

  pen.circle(CX, CY, R, 4.4, 3); pen.circle(CX, CY, R - 11, 1.8, 5); pen.circle(CX, CY, R + 26, 1.6, 7); pen.circle(CX, CY, R * PETAL_FROM * 0.86, 2.4, 9); pen.circle(CX, CY, R * PETAL_FROM * 0.7, 1.4, 11);
  for (let i = 0; i < folds * 24; i++) { const a = (i / (folds * 24)) * TAU, long = i % 24 === 0 ? 26 : i % 4 === 0 ? 15 : 8; pen.line(CX + Math.cos(a) * R, CY + Math.sin(a) * R, CX + Math.cos(a) * (R + long), CY + Math.sin(a) * (R + long), 1.7, i, 0); }
  pen.glyph(glyph(SIGNS.star), CX, CY, R * 0.19, 3); glow(16, 1, 0.8);

  finale.spells.forEach((id, i) => {
    const [weapon, element] = id.split('.') as [Weapon, Element], a = TAU / 8 + (i / finale.spells.length) * TAU, x = CX + Math.cos(a) * (R + 13), y = CY + Math.sin(a) * (R + 13);
    dab(c, x, y, 55, 1, i); dab(c, x, y, 48, 1, i + 1);
    pen.circle(x, y, 45, 2.8, 20 + i); pen.circle(x, y, 51, 1.3, 30 + i); pen.ink(c);
    pen.glyph(glyph(SPELLS[weapon][element]), x, y, 58, 3.6); pen.ink(c, ELEMENT_COLOR[element]);
  });
  for (let i = 0; i < 90; i++) { const x = next() * POSTER_W, y = next() * 640, far = Math.hypot(x - CX, y - CY); if (far > R + 60) pen.glyph(glyph(SIGNS.star), x, y, 6 + next() ** 4 * 34, 1.8); }
  pen.ink(c, CHALK, 0.85, 0);
}

export function drawPoster(canvas: HTMLCanvasElement, finale: Finale, lang: Lang): void {
  canvas.width = POSTER_W; canvas.height = POSTER_H;
  const c = canvas.getContext('2d')!, seed = seedOf(finale.line), next = sequence(seed + 1);
  c.lineCap = 'butt';
  sky(c, next);
  for (const [x, y, size] of [[90, 742, 120], [985, 700, 150], [330, 790, 80], [690, 800, 92], [1010, 500, 64], [40, 560, 58]] as const) cloud(c, x, y, size, next);
  for (const r of RIDGES) ridge(c, r, next);
  c.lineCap = 'round'; seal(c, finale, seed, next); c.lineCap = 'butt';
  field(c, next);
  const tip = figure(c);
  for (let i = 0; i < 60; i++) { const t = hash(seed + i), y = mix(tip.y, CY + R + 30, t); pen.circle(tip.x + noise(t * 5, 2) * 16 + (next() - 0.5) * 14, y, 0.8 + next() * 1.6, 1.2, i); }
  pen.ink(c, CHALK, 0.9, 0);

  const at = QUESTS.find((q) => q.id === finale.firstLine), minutes = Math.max(1, Math.round(finale.seconds / 60));
  const facts = [new Intl.DateTimeFormat(lang, { dateStyle: 'long' }).format(finale.date), `${minutes} ${TEXT.minutes[lang]}`, at && `${TEXT.firstPath[lang]}: ${REGION_NAMES[at.region][lang]}`];
  label(c, GAME.name, CX, 1092, '600 190px "Grenze Gotisch"');
  label(c, TEXT.posterClaim[lang], CX, 1190, '500 48px "Grenze Gotisch"');
  label(c, facts.filter(Boolean).join('   ·   '), CX, 1246, '500 27px "Alegreya Sans"');
  label(c, `${fill('{{author}}')}   ${GAME.authorUrl.replace('https://', '')}`, CX, 1313, '500 21px "Alegreya Sans"', 'center', 0.85);
}
