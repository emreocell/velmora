/** Dünyanın elle çizilmiş haritası: arazinin kendisinden taranan yamaçlar ve kıyılar. Gidilen yer mürekkeplenir. */
import type { RegionId, Terrain } from '../contracts';
import { REGION_NAMES } from '../story/quests';
import { WORLD_HALF as HALF } from '../world/layout';
import type { Keeper } from '../game/returns';
import type { Shell, View } from '.';
import { LANDMARKS, MARKS, SIGNS, glyph } from './glyphs';
import { REGIONS, REGION_CENTERS } from './horizon';
import { CHALK, InkLayer, Sheet, TAU, approach, clamp01, dab, h, hash, label, mix, noise, pen, sequence, smooth, SMEARS, smear } from './ink';
import { textScale } from './view';
import { writeKeys } from './keys';
import { AGAIN_TEXT, COMPASS, TEXT } from './metin';
import { Page, wash } from './page';

const WORLD = HALF * 2, GRID = 64, CELL = WORLD / GRID, SIGHT = 210, EDGE = 90;
export const newVisited = (): Uint8Array => new Uint8Array(GRID * GRID);
/** Oyuncunun çevresini görülmüş sayar; kenara doğru solar. */
export function markVisited(cells: Uint8Array, x: number, z: number): void {
  const gx = (x + HALF) / CELL - 0.5, gz = (z + HALF) / CELL - 0.5, r = SIGHT / CELL;
  for (let j = Math.max(0, Math.ceil(gz - r)); j <= Math.min(GRID - 1, gz + r); j++) for (let i = Math.max(0, Math.ceil(gx - r)); i <= Math.min(GRID - 1, gx + r); i++) {
    const seen = clamp01((SIGHT - Math.hypot(i - gx, j - gz) * CELL) / EDGE) * 255, at = j * GRID + i;
    if (seen > cells[at]!) cells[at] = seen;
  }
}

/** Bölgenin boya lekesi; tasarım paletinden. */
const PIGMENT: Record<RegionId, string> = {
  observatory: '#8FA35C', goldenfield: '#E3B34A', mirrorcove: '#2FA7A0', windteeth: '#A79F8F', rootlibrary: '#6F8F3C', froststrait: '#8FB7D6', ashcrown: '#A5532E',
};
const WATER = '#4C8FB0', COAST_CELLS = 170, HATCH_STEP = 19, STEEP = 0.3, BATCH = 400, SYMBOLS = 44, KEEP_CLEAR = 105, SPREAD = 290, FAINT = 0.45, FAINT_TINT = 0.24, UNSEEN = 0.6, /** Gidilmemiş yerin adı da okunur. */ NAMED = 0.85, PLATE_COATS = 2, /** Adlar haritayla büyüyüp küçülür; tam boy bu endedir, piksel. */ FULL_MAP = 660, LEAST_NAME = 0.75, MOST_NAME = 1.25, REVEAL = 0.9;
/** Uyanan koruyucunun işareti: rengi ve bekleyeninin soluğu. */
const AWAKE = '#FFB04A', WAITING = 0.78;
/** Bölge simgesine binen işaret sağ üstüne kayar; birim simge boyudur. */
const BESIDE = { near: 0.8, x: 0.86, y: -0.42 };

export class WorldMap extends Page {
  private readonly back = new Sheet(this.el, 'wash');
  private readonly board = h('div', 'board', '', this.el);
  private readonly sheet = new Sheet(this.board, ''); private readonly over = new Sheet(this.board, 'over');
  private readonly lines = new Sheet(this.board, 'hidden'); private readonly tint = new Sheet(this.board, 'hidden');
  private readonly paper = new InkLayer();
  private readonly goal: HTMLElement; private readonly goalTitle: HTMLElement; private readonly goalText: HTMLElement;
  private small = false; private s = 1; private mid = 0; private drawn = 0; private time = 0;

  constructor(shell: Shell) {
    super(shell, 'map');
    this.goal = this.write(h('div', 'aside', '', this.el), 0.35);
    this.goalTitle = h('h2', 'display', '', this.goal); this.goalText = h('p', '', '', this.goal);
    const back = h('button', '', shell.text(TEXT.back), this.goal); back.dataset.key = 'back'; back.onclick = shell.back;
  }

  protected compose(v: View): void {
    const size = Math.floor(Math.min(v.h * 0.95, v.w - 8));
    this.mid = size / 2; this.s = (size / 2 - (v.narrow ? 22 : 34)) / HALF;
    this.back.fit(v.w, v.h);
    wash(this.back.clear(), v.w, v.h, 23, (x, y) => mix(1.05, 0.42, smooth((Math.hypot((x - 0.5) * v.w, (y - 0.5) * v.h) - this.mid) / (this.mid * 0.7))));
    for (const sheet of [this.sheet, this.over, this.lines, this.tint]) sheet.fit(size, size);
    this.small = v.narrow; this.sketch(this.shell.ctx.terrain, v.narrow);
    this.drawn = 0; this.paper.dirty = true;
  }
  protected override opened(): void {
    const { model: { objective }, text } = this.shell;
    this.drawn = 0; this.paper.dirty = true;
    if (objective) { this.goalTitle.textContent = text(objective.title); writeKeys(this.goalText, text(objective.goal), this.shell.model); }
  }
  protected override tick(dt: number): void {
    this.time = this.shell.model.settings.reducedMotion ? 0 : this.time + dt;
    if (this.drawn < 1) { this.drawn = approach(this.drawn, 1, dt, REVEAL); this.reveal(smooth(this.drawn)); }
    this.markers();
  }

  private px(world: number): number { return this.mid + world * this.s; }

  /** Merkezden dışa açılan çizim; görülen yerler boyalı ve parlak, ötesi soluk taslak. */
  private reveal(p: number): void {
    const { sheet, paper, mid } = this, c = sheet.clear();
    if (paper.dirty) this.composePaper(paper.begin(c));
    paper.stamp(c);
    c.save();
    c.globalCompositeOperation = 'destination-in'; c.beginPath(); c.arc(mid, mid, mid * Math.max(0.02, p * 1.42), 0, TAU); c.fill();
    c.restore();
  }

  /** Keşif maskesi harita açıkken değişmez. Yalnız açılan daire hareket eder. */
  private composePaper(c: CanvasRenderingContext2D): void {
    const { mid, sheet: { w: size } } = this;
    c.save();
    c.drawImage(this.tint.el, 0, 0, size, size); c.drawImage(this.lines.el, 0, 0, size, size);
    c.globalCompositeOperation = 'destination-in';
    c.drawImage(this.mask(), mid - HALF * this.s, mid - HALF * this.s, WORLD * this.s, WORLD * this.s);
    c.globalCompositeOperation = 'destination-over'; c.globalAlpha = FAINT; c.drawImage(this.lines.el, 0, 0, size, size);
    c.globalAlpha = FAINT_TINT; c.drawImage(this.tint.el, 0, 0, size, size);
    c.globalCompositeOperation = 'source-over';
    for (const id of REGIONS) this.place(c, id);
    c.restore();
  }
  /** Bölgenin silueti ve adı; gidilmemişse soluk. */
  private place(c: CanvasRenderingContext2D, id: RegionId): void {
    const { x, z } = REGION_CENTERS[id], cell = Math.floor((z + HALF) / CELL) * GRID + Math.floor((x + HALF) / CELL), alpha = this.shell.model.visited[cell]! > 0 ? 1 : UNSEEN, { small } = this;
    dab(c, this.px(x), this.px(z), small ? 24 : 46, 0.75 * alpha, 1);
    pen.glyph(glyph(LANDMARKS[id]), this.px(x), this.px(z), small ? 40 : 74, small ? 1.6 : 2.3); pen.ink(c, CHALK, alpha, 1.3);
    this.named(c, this.shell.text(REGION_NAMES[id]), this.px(x), this.px(z) + (small ? 32 : 55), small ? 20 : 31 * Math.max(LEAST_NAME, Math.min(MOST_NAME, this.sheet.w / FULL_MAP)), '500', 'Grenze Gotisch', Math.max(NAMED, alpha));
  }
  /** Harita yazısı: çizgilerin üstünde okunsun diye altında mürekkep lekesi. */
  private named(c: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, weight: string, family: string, alpha: number): void {
    const px = Math.round(size * textScale(1, this.shell.model.settings.textSize)), font = `${weight} ${px}px "${family}"`;
    c.font = font;
    const wide = c.measureText(text).width + px * 1.4;
    c.globalAlpha = alpha;
    for (let i = 0; i < PLATE_COATS; i++) smear(c, x - wide / 2, y - px * 0.7, wide, px * 1.4, SMEARS.cue);
    label(c, text, x, y, font, 'center', alpha);
  }
  private mask(): HTMLCanvasElement {
    const el = h('canvas'); el.width = el.height = GRID;
    const c = el.getContext('2d')!, image = c.createImageData(GRID, GRID);
    this.shell.model.visited.forEach((v, i) => { image.data[i * 4 + 3] = v * (0.86 + 0.14 * hash(i)); });
    c.putImageData(image, 0, 0);
    return el;
  }

  private sketch(terrain: Terrain, small: boolean): void {
    const c = this.lines.clear();
    this.paint(this.tint.clear());
    this.waters(c, terrain); this.coast(c, terrain); this.slopes(c, terrain); this.wilds(c, terrain, small); this.paths(c);
    for (const id of REGIONS) this.symbols(c, id, terrain, small);
    this.frame(c, small);
  }

  /** Bölge lekeleri: üst üste binen soluk fırça damlaları. */
  private paint(c: CanvasRenderingContext2D): void {
    REGIONS.forEach((id, seed) => {
      const { x, z } = REGION_CENTERS[id], next = sequence(seed + 60);
      c.fillStyle = PIGMENT[id];
      for (let i = 0; i < 150; i++) {
        const a = next() * TAU, d = Math.sqrt(next()) * 300, r = 26 + next() * 62;
        c.globalAlpha = 0.07 + 0.11 * next();
        c.beginPath(); c.ellipse(this.px(x + Math.cos(a) * d), this.px(z + Math.sin(a) * d * 0.85), r * 1.7 * this.s, r * 0.6 * this.s, -0.35 + next() * 0.5, 0, TAU); c.fill();
      }
    });
    c.globalAlpha = 1;
  }

  /** Suların mavi yıkaması. */
  private waters(c: CanvasRenderingContext2D, t: Terrain): void {
    const next = sequence(91);
    c.fillStyle = WATER;
    for (let i = 0; i < 5200; i++) {
      const x = (next() * 2 - 1) * HALF, z = (next() * 2 - 1) * HALF;
      if (Math.hypot(x, z) > HALF - 40 || t.heightAt(x, z) > t.waterAt(x, z) - 3) continue;
      c.globalAlpha = 0.07 + 0.13 * next();
      c.beginPath(); c.ellipse(this.px(x), this.px(z), (22 + next() * 40) * this.s, (7 + next() * 10) * this.s, (next() - 0.5) * 0.3, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
  }

  /** Bölgelerin arasındaki düzlükler: seyrek tepecik ve ot. */
  private wilds(c: CanvasRenderingContext2D, t: Terrain, small: boolean): void {
    const next = sequence(53), k = small ? 0.6 : 1;
    for (let i = 0; i < 420; i++) {
      const x = (next() * 2 - 1) * HALF, z = (next() * 2 - 1) * HALF, hill = next() < 0.3, size = (hill ? 11 + next() * 9 : 4 + next() * 3) * k;
      if (Math.hypot(x, z) > HALF - 70 || t.heightAt(x, z) < t.waterAt(x, z) + 4 || REGIONS.some((id) => Math.hypot(x - REGION_CENTERS[id].x, z - REGION_CENTERS[id].z) < SPREAD)) continue;
      const px = this.px(x), py = this.px(z);
      if (hill) { pen.arc(px, py, size, size * 0.55, Math.PI * 1.04, TAU * 0.98, 1.6, i, 0.5); pen.arc(px + size * 0.3, py + 3 * k, size * 0.62, size * 0.36, Math.PI * 1.3, TAU * 0.97, 1.1, i, 0.3); }
      else for (const s of [-1, 0, 1]) pen.line(px + s * 2 * k, py, px + s * size * 0.8, py - size * (s ? 0.9 : 1.3), 1.2, i, 0);
    }
    pen.ink(c, CHALK, 0.8, 0);
  }

  /** Su kenarı ve ona koşut iki dalga çizgisi. */
  private coast(c: CanvasRenderingContext2D, t: Terrain): void {
    const n = COAST_CELLS, step = WORLD / n, f = new Float32Array((n + 1) ** 2);
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const x = i * step - HALF, z = j * step - HALF;
      f[j * (n + 1) + i] = Math.max(-40, Math.min(40, t.heightAt(x, z) - t.waterAt(x, z)));
    }
    c.lineCap = 'round'; c.strokeStyle = CHALK;
    for (const [level, width, alpha] of [[0, 2.3, 1], [-7, 1.1, 0.6], [-16, 0.9, 0.36]] as const) {
      c.beginPath();
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) this.cell(c, f, i, j, n, step, level);
      c.lineWidth = width; c.globalAlpha = alpha; c.stroke();
    }
    c.globalAlpha = 1;
  }
  private cell(c: CanvasRenderingContext2D, f: Float32Array, i: number, j: number, n: number, step: number, level: number): void {
    if (Math.hypot((i + 0.5) * step - HALF, (j + 0.5) * step - HALF) > HALF - 14) return;
    const at = j * (n + 1) + i, v = [f[at]! - level, f[at + 1]! - level, f[at + n + 2]! - level, f[at + n + 1]! - level], corners = [[0, 0], [1, 0], [1, 1], [0, 1]];
    let open = false;
    for (let e = 0; e < 4; e++) {
      const a = v[e]!, b = v[(e + 1) % 4]!;
      if (a > 0 === b > 0) continue;
      const k = a / (a - b), [x0, z0] = corners[e]!, [x1, z1] = corners[(e + 1) % 4]!;
      const x = this.px((i + mix(x0!, x1!, k)) * step - HALF) + noise((i + j) * 0.7, 5) * 0.8, y = this.px((j + mix(z0!, z1!, k)) * step - HALF) + noise((i - j) * 0.7, 6) * 0.8;
      if (open) c.lineTo(x, y); else c.moveTo(x, y);
      open = !open;
    }
  }

  /** Yamaç tarama: eğim arttıkça uzayan ve kalınlaşan çizgiler. */
  private slopes(c: CanvasRenderingContext2D, t: Terrain): void {
    const next = sequence(77), n = Math.floor(WORLD / HATCH_STEP), D = 8;
    let count = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = (i + next()) * HATCH_STEP - HALF, z = (j + next()) * HATCH_STEP - HALF;
      if (Math.hypot(x, z) > HALF - 40 || t.heightAt(x, z) < t.waterAt(x, z) + 1) continue;
      if (REGIONS.some((id) => { const r = REGION_CENTERS[id]; return Math.abs(x - r.x) < 135 && z - r.z > -95 && z - r.z < 165; })) continue;
      const gx = (t.heightAt(x - D, z) - t.heightAt(x + D, z)) / (2 * D), gz = (t.heightAt(x, z - D) - t.heightAt(x, z + D)) / (2 * D), steep = Math.hypot(gx, gz);
      if (steep < STEEP) continue;
      const long = (12 + 34 * Math.min(1, steep)) * this.s / steep, x0 = this.px(x), y0 = this.px(z);
      pen.line(x0, y0, x0 + gx * long, y0 + gz * long, 0.9 + Math.min(1.3, steep * 1.5), i + j, 0.6);
      if (++count % BATCH === 0) pen.ink(c, CHALK, 0.72, 0);
    }
    pen.ink(c, CHALK, 0.72, 0);
  }

  /** Gözlemevinden bölgelere kesikli yollar. */
  private paths(c: CanvasRenderingContext2D): void {
    REGIONS.forEach((id, seed) => {
      const { x, z } = REGION_CENTERS[id], d = Math.hypot(x, z), steps = Math.floor(d / 26);
      for (let i = 4; i < steps - 4; i++) {
        const at = (u: number): [number, number] => { const bend = Math.sin(u * Math.PI) * noise(u * 3, seed + 9) * 70; return [this.px(x * u - (z / d) * bend), this.px(z * u + (x / d) * bend)]; };
        const [x0, y0] = at(i / steps), [x1, y1] = at((i + 0.5) / steps);
        pen.line(x0, y0, x1, y1, 1.6, i, 0);
      }
    });
    pen.ink(c, CHALK, 0.85, 0.5);
  }

  private symbols(c: CanvasRenderingContext2D, id: RegionId, t: Terrain, small: boolean): void {
    const center = REGION_CENTERS[id], next = sequence(id.length * 31 + 7), k = small ? 0.55 : 1;
    if (id === 'observatory') { for (const r of [118, 150, 196]) for (let i = 0; i < 26; i++) pen.arc(this.px(0), this.px(0), r * this.s, r * this.s * 0.94, (i / 26) * TAU, (i / 26) * TAU + 0.13, 1.4, i, 0); pen.ink(c, CHALK, 0.75, 0); return; }
    for (let i = 0; i < SYMBOLS; i++) {
      const a = next() * TAU, d = mix(KEEP_CLEAR, SPREAD, Math.sqrt(next())), wx = center.x + Math.cos(a) * d, wz = center.z + Math.sin(a) * d * 0.9, wet = t.heightAt(wx, wz) < t.waterAt(wx, wz), seed = next();
      if (Math.abs(wx - center.x) < 140 && wz > center.z - 40 && wz < center.z + 130) continue;
      const x = this.px(wx), y = this.px(wz);
      if (id === 'goldenfield') for (const s of [-1, 0, 1]) pen.line(x + s * 4 * k, y + 6 * k, x + s * 7 * k, y - 7 * k, 1.5, i, 0);
      else if (wet) { if (id === 'froststrait') { pen.line(x - 9 * k, y + 3, x + (seed - 0.5) * 9, y - 4 * k, 1.3, i, 0); pen.line(x + (seed - 0.5) * 9, y - 4 * k, x + 10 * k, y + 5 * k, 1.3, i, 0); } else { pen.arc(x - 5 * k, y, 5 * k, 3 * k, Math.PI, TAU, 1.3, i, 0); pen.arc(x + 5 * k, y, 5 * k, 3 * k, Math.PI, TAU, 1.3, i, 0); } }
      else if (id === 'rootlibrary') { pen.circle(x, y - 5 * k, (4 + seed * 4) * k, 1.4, i); pen.line(x, y, x, y + 7 * k, 1.5, i, 0); }
      else if (id === 'mirrorcove') { pen.line(x - 7 * k, y, x, y - 7 * k, 1.5, i, 0); pen.line(x, y - 7 * k, x + 7 * k, y, 1.5, i, 0); pen.line(x - 5 * k, y, x - 5 * k, y + 6 * k, 1.3, i, 0); pen.line(x + 5 * k, y, x + 5 * k, y + 6 * k, 1.3, i, 0); }
      else { const tall = (9 + seed * 13) * k; pen.line(x - tall * 0.6, y, x, y - tall, 1.6, i, 0.4); pen.line(x, y - tall, x + tall * 0.6, y, 1.6, i + 1, 0.4); if (id !== 'froststrait') pen.line(x, y - tall, x + tall * 0.12, y - tall * 0.2, 1.2, i, 0.4); }
    }
    pen.ink(c, CHALK, 0.9, 0);
  }

  private frame(c: CanvasRenderingContext2D, small: boolean): void {
    const { mid } = this, r = HALF * this.s;
    pen.circle(mid, mid, r, 2.6, 2); pen.circle(mid, mid, r - 7, 1.2, 9);
    for (let i = 0; i < 144; i++) {
      const a = (i / 144) * TAU, long = i % 12 === 0 ? 11 : 5;
      if (i % 36 > 2 && i % 36 < 34) pen.line(mid + Math.cos(a) * r, mid + Math.sin(a) * r, mid + Math.cos(a) * (r + long), mid + Math.sin(a) * (r + long), 1.4, i, 0);
    }
    pen.ink(c);
    [...this.shell.text(COMPASS)].forEach((letter, i) => { const a = (i / 4) * TAU - TAU / 4, d = r + (small ? 9 : 14); label(c, letter, mid + Math.cos(a) * d, mid + Math.sin(a) * d, `700 ${small ? 16 : 21}px "Alegreya Sans"`); });
  }

  /** Yatıştırılmış koruyucunun yeri: uyanıksa yanan mühür, değilse kalan dakika. */
  private keeper(c: CanvasRenderingContext2D, { x, z, left }: Keeper, beat: number, shown: number): void {
    const { small } = this, { text } = this.shell, mark = small ? 40 : 74, ready = left === 0, size = (small ? 20 : 32) + (ready ? beat * 3 : 0);
    let px = this.px(x), py = this.px(z);
    for (const id of REGIONS) {
      const cx = this.px(REGION_CENTERS[id].x), cy = this.px(REGION_CENTERS[id].z);
      if (Math.hypot(px - cx, py - cy) < mark * BESIDE.near) { px = cx + mark * BESIDE.x; py = cy + mark * BESIDE.y; break; }
    }
    dab(c, px, py, size * 0.8, 0.85, 5);
    pen.glyph(glyph(MARKS.guardian), px, py, size, small ? 1.8 : 2.6, shown); pen.ink(c, ready ? AWAKE : CHALK, ready ? 1 : WAITING, 1.1);
    this.named(c, ready ? text(AGAIN_TEXT.ready) : `${Math.ceil(left / 60)} ${text(AGAIN_TEXT.minutes)}`, px, py + size * 0.5 + (small ? 10 : 14), small ? 15 : 19, '700', 'Alegreya Sans', shown * (ready ? 1 : 0.9));
  }
  private markers(): void {
    const c = this.over.clear(), { player, goalAt } = this.shell.model, beat = 0.5 + 0.5 * Math.sin(this.time * 2.4), shown = smooth(this.drawn * 2 - 1);
    if (shown === 0) return;
    for (const k of this.shell.model.keepers ?? []) this.keeper(c, k, beat, shown);
    if (goalAt) {
      const x = this.px(goalAt.x), y = this.px(goalAt.z) - 46;
      pen.glyph(glyph(SIGNS.star), x, y, 28 + beat * 4, 3, shown); pen.circle(x, y, 3, 2.4, 1); pen.ink(c);
    }
    const x = this.px(player.x), y = this.px(player.z);
    c.save(); c.translate(x, y); c.rotate(player.heading);
    pen.glyph(glyph(SIGNS.traveller), 0, 0, 24, 3.4, shown); pen.ink(c);
    c.restore();
    pen.circle(x, y, 19 + beat * 3, 1.6, 7); pen.ink(c, CHALK, 0.9);
  }
}
