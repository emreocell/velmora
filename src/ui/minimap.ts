/** Sağ üstteki küçük harita: Tab basılı tutulup bırakılınca kapanır, açılır. Bakılan yön yukarıdadır; hedef dışarıdaysa yıldızı kenarda durur. */
import type { RegionId, Terrain } from '../contracts';
import { DROP, EDGE, HEART, ebbUniforms } from '../world/ebb/tide';
import { RIVER_LINES, ROAD_LINES, WORLD_HALF as HALF } from '../world/layout';
import { SITES } from '../world/settlements/data';
import type { Place } from '../world/settlements/types';
import parts from '../world/settlements/parts.json';
import type { Shell, View } from '.';
import { LANDMARKS, MARKS, SIGNS, glyph } from './glyphs';
import { REGIONS, REGION_CENTERS } from './horizon';
import { CHALK, InkLayer, Sheet, TAU, approach, clamp01, dab, h, label, mix, pen } from './ink';
import { COMPASS } from './metin';

const WORLD = HALF * 2;
/** Zemin resmi kare kare taranır: yan ölçüsü ve bir karede işlenen satır. */
const LAND = 480, ROWS = 4;
const cell = (at: number): number => Math.max(0, Math.min(LAND, Math.floor(((at + HALF) / WORLD) * LAND)));
/** Gelgitin oynadığı kare; deniz bu kadar alçalıp yükselince yeniden taranır, m. */
const BAY = { x: cell(HEART.x - EDGE), z: cell(HEART.z - EDGE), wide: cell(HEART.x + EDGE) - cell(HEART.x - EDGE), end: cell(HEART.z + EDGE) }, TIDE_STEP = 0.4;
const SIZE = 158, RING = 63, SMALL = 0.72, FADE = 0.2, EVERY = 1 / 12;
/** Görünen yarıçap, metre: yürürken ve uçarken. */
const NEAR = 105, FAR = 260, ZOOM = 1.4;
/** Basışın bu payından önce çember görünmez: kısa dokunuşta yanıp sönmesin. */
const TAP = 0.35;
/** Haritaya çatı olarak giren parça: en az bu boy ve taban alanı. */
const TALL = 3.4, WIDE = 11;
const NIGHT = '#232a55', WATER: Rgb = [70, 140, 178], SAND: Rgb = [226, 198, 138], ROAD = '#f0d6a8', ROOF = '#fff3c9', STAR = '#ffd45c', FOE = '#f0563c';
type Rgb = readonly [number, number, number];
const SOIL: Record<RegionId, Rgb> = {
  observatory: [120, 138, 84], goldenfield: [190, 150, 72], mirrorcove: [150, 142, 100], windteeth: [138, 128, 124], rootlibrary: [84, 112, 64], froststrait: [150, 180, 204], ashcrown: [122, 70, 60],
};
const WILDS: Rgb = [104, 116, 84], REACH = 420;

/** Köylerin kendi patikaları. */
const LANES = SITES.flatMap((site) => (site.paths ?? []).map(([, ...pts]) => ({ pts: pts as unknown as number[][] })));

/** Haritada bir noktanın rengi: su, denizin çekildiği yatak ya da ışıktaki ve gölgedeki bölge toprağı. */
export function toneAt(t: Pick<Terrain, 'heightAt' | 'waterAt'>, x: number, z: number, out: { [n: number]: number }, at = 0): void {
  const y = t.heightAt(x, z), deep = t.waterAt(x, z) - y;
  let tone: Rgb = WILDS, k = 1;
  if (deep > 0) { tone = WATER; k = mix(1.12, 0.72, clamp01(deep / 14)); } else {
    if (y < 0 && ebbUniforms.uEbb.value.z > 0) { tone = SAND; k = mix(1.04, 0.92, clamp01(-y / DROP)); } else {
      let best = REACH * REACH;
      for (const id of REGIONS) { const dx = x - REGION_CENTERS[id].x, dz = z - REGION_CENTERS[id].z, d = dx * dx + dz * dz; if (d < best) { best = d; tone = SOIL[id]; } }
      k = 0.92;
    }
    k += Math.max(-0.42, Math.min(0.42, (t.heightAt(x - 6, z - 6) - t.heightAt(x + 6, z + 6)) * -0.05));
  }
  for (let n = 0; n < 3; n++) out[at + n] = tone[n]! * k;
}

interface Roof { x: number; z: number; r: number; corners: [number, number][] }
const turn = (x: number, z: number, a: number): [number, number] => [x * Math.cos(a) + z * Math.sin(a), z * Math.cos(a) - x * Math.sin(a)];
/** Yerleşim verisindeki evler ve kuleler, tabanlarıyla. */
const roofs = (): Roof[] => {
  const table = parts as unknown as Record<string, { max: number[]; foot?: number[] }>, out: Roof[] = [];
  for (const site of SITES) {
    const add = ([part, x, z, facing = 0, more]: Place): void => {
      const p = table[part.includes('/') ? part : `${site.set}/${part}`], s = more?.s ?? 1, [sx, sy, sz] = typeof s === 'number' ? [s, s, s] : s;
      if (!p?.foot || p.max[1]! * sy < TALL) return;
      const [x0, x1, z0, z1] = [p.foot[0]! * sx, p.foot[1]! * sx, p.foot[2]! * sz, p.foot[3]! * sz];
      if ((x1 - x0) * (z1 - z0) < WIDE) return;
      const yaw = typeof facing === 'number' ? (facing * Math.PI) / 180 : Math.atan2(facing[0] - x, facing[1] - z);
      const corners = ([[x0, z0], [x1, z0], [x1, z1], [x0, z1]] as const).map(([a, b]): [number, number] => { const [u, v] = turn(a, b, yaw); return [x + u, z + v]; });
      out.push({ x, z, r: Math.hypot(x1 - x0, z1 - z0) / 2, corners });
    };
    site.places.forEach(add);
  }
  return out;
};

export class Minimap {
  readonly el: HTMLElement;
  private readonly sheet: Sheet;
  private readonly land = h('canvas');
  private readonly initial: Terrain;
  private readonly strip = new ImageData(LAND, ROWS);
  private readonly ground = new InkLayer();
  private bearing = NaN; private x = NaN; private z = NaN; private zoom = NaN;
  private readonly roofs = roofs();
  /** Taranan alçalma ve koyun yeniden taranan satırı. */ private low = 0; private bay = BAY.end;
  private row = 0; private shown = 0; private range = NEAR; private wait = 0; private k = 1; private press = 0; private seen = 0; private stamp = NaN;
  /** `put`un sonucu ve dönüşün payları. */ private px = 0; private py = 0; private cos = 1; private sin = 0;

  constructor(parent: Element, private readonly shell: Shell) {
    this.initial = shell.ctx.terrain;
    this.el = h('div', 'minimap', '', parent);
    this.sheet = new Sheet(this.el, '');
    this.land.width = this.land.height = LAND;
    this.el.hidden = true;
  }
  layout(v: View): void { this.k = v.narrow || v.touch ? SMALL : v.k; this.sheet.fit(SIZE * this.k, SIZE * this.k); this.ground.dirty = true; this.stamp = NaN; this.wait = 0; }

  /** Asıl arazi kurulunca, başlık ekranı ve kamera geçişi sırasında başla. */
  prepare(): void {
    const { ctx, model } = this.shell;
    if (model.settings.minimap === false || (ctx.terrain === this.initial && model.loading < 1 && model.screen === 'title')) return;
    const { z: low } = ebbUniforms.uEbb.value;
    if (this.row < LAND) { if (this.row === 0) this.low = low; this.survey(ctx.terrain, this.row, 0, LAND); this.row += ROWS; return; }
    if (this.bay >= BAY.end && low !== this.low && (Math.abs(low - this.low) > TIDE_STEP || low === 0 || low === DROP)) { this.low = low; this.bay = BAY.z; }
    if (this.bay < BAY.end) { this.survey(ctx.terrain, this.bay, BAY.x, BAY.wide); this.bay += ROWS; }
  }

  /** `press`: Tab'ın basılı tutuluşu, 1 dolunca bırakınca harita açılır; eksi ise basılı değil. */
  update(dt: number, busy: boolean, press: number): void {
    const { model } = this.shell, open = model.settings.minimap ?? true, on = open && !busy;
    this.press = busy ? 0 : clamp01((press - TAP) / (1 - TAP));
    this.prepare();
    const was = this.shown;
    this.shown = approach(this.shown, on ? 1 : 0, dt, FADE);
    const seen = Math.max(this.shown, this.press > 0 ? 1 : 0);
    if ((this.shown === 0) !== (was === 0)) this.wait = 0;
    if (seen !== this.seen) {
      if ((this.seen === 0) !== (seen === 0)) { this.el.hidden = seen === 0; this.wait = 0; }
      this.seen = seen; this.sheet.el.style.opacity = seen.toFixed(2);
    }
    if (seen === 0) return;
    this.range += ((model.flying ? FAR : NEAR) - this.range) * Math.min(1, dt * ZOOM);
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = this.press > 0 ? 0 : EVERY;
    const stamp = this.look();
    if (stamp === this.stamp) return;
    this.stamp = stamp;
    if (this.shown > 0) this.draw(); else this.sheet.clear();
    this.dial();
  }
  /** Çizimi değiştiren her şeyin toplamı; durana bakılırken harita yeniden çizilmez. */
  private look(): number {
    const { player: p, goalAt, guardian, foes } = this.shell.model;
    let sum = Math.round(p.x * 5) + Math.round(p.z * 5) * 1.37 + Math.round(p.heading * 200) * 3.1 + Math.round(this.range * 4) * 7.7 + this.press * 991 + (this.shown > 0 ? 0.5 : 0) + (goalAt ? goalAt.x * 11.3 + goalAt.z * 17.9 : 0) + (guardian ? Math.round((guardian.x ?? 0) * 2) * 23.1 + Math.round((guardian.z ?? 0) * 2) * 29.3 : 0);
    if (foes) for (const f of foes) sum += 0.071 + Math.round(f.x * 2) * 31.7 + Math.round(f.z * 2) * 37.1 + (f.hp > 0 ? 0.013 : 0);
    return sum;
  }

  /** `row`dan başlayan satırları tarar; `from` ve `wide` sütunları. */
  private survey(t: Terrain, row: number, from: number, wide: number): void {
    const image = this.strip, step = WORLD / LAND;
    for (let j = 0; j < ROWS; j++) for (let i = from; i < from + wide; i++) {
      const at = (j * LAND + i) * 4;
      toneAt(t, (i + 0.5) * step - HALF, (row + j + 0.5) * step - HALF, image.data, at); image.data[at + 3] = 255;
    }
    this.land.getContext('2d')!.putImageData(image, 0, row, from, 0, wide, ROWS);
    this.ground.dirty = true; this.stamp = NaN;
  }

  /** Basılı tutarken haritanın yerinde dolan çember. */
  private dial(): void {
    if (this.press === 0) return;
    const { sheet: { c }, k } = this, mid = (SIZE / 2) * k;
    c.beginPath(); c.arc(mid, mid, RING * k, -TAU / 4, -TAU / 4 + TAU * this.press); c.globalAlpha = 1; c.lineWidth = 5 * k; c.lineCap = 'round'; c.strokeStyle = STAR; c.stroke();
  }

  private draw(): void {
    const c = this.sheet.clear(), { k, range } = this, { player, goalAt } = this.shell.model, mid = (SIZE / 2) * k, r = RING * k, s = r / range, near = range * 1.15;
    this.cos = Math.cos(player.heading) * s; this.sin = Math.sin(player.heading) * s;
    if (this.ground.dirty || player.heading !== this.bearing || this.x !== player.x || this.z !== player.z || range !== this.zoom) {
      this.bearing = player.heading; this.x = player.x; this.z = player.z; this.zoom = range;
      this.background(this.ground.begin(c), mid, r, s, near);
    }
    this.ground.stamp(c);
    c.lineJoin = 'round';
    if (goalAt) { this.put(goalAt.x, goalAt.z); this.goal(c, mid, r); }
    this.enemies(c, mid, r);
  }

  private background(c: CanvasRenderingContext2D, mid: number, r: number, s: number, near: number): void {
    const { k, range } = this, { player } = this.shell.model;
    dab(c, mid, mid, r + 9 * k, 0.85, 3);
    c.save();
    c.beginPath(); c.arc(mid, mid, r, 0, TAU); c.fillStyle = NIGHT; c.globalAlpha = 0.9; c.fill(); c.clip();
    c.save();
    c.translate(mid, mid); c.rotate(-player.heading); c.scale(s, s); c.translate(-player.x, -player.z);
    // 'high' ilk büyütmede ekran kartını tek karede 70 ms bekletir (kıyıya ilk varışta).
    c.globalAlpha = 0.86; c.imageSmoothingQuality = 'low'; c.drawImage(this.land, -HALF, -HALF, WORLD, WORLD);
    c.restore();
    c.lineCap = c.lineJoin = 'round';
    this.trails(c, RIVER_LINES, `rgb(${WATER.join()})`, Math.max(2.2, 6 * s), near);
    this.trails(c, ROAD_LINES, ROAD, Math.max(1.8, 3 * s), near);
    this.trails(c, LANES, ROAD, Math.max(1.1, 1.8 * s), near);
    c.globalAlpha = 1; c.fillStyle = ROOF; c.strokeStyle = NIGHT; c.lineWidth = 1;
    for (const roof of this.roofs) {
      if (Math.hypot(roof.x - player.x, roof.z - player.z) > near + roof.r) continue;
      c.beginPath(); for (const p of roof.corners) this.line(c, p); c.closePath(); c.fill(); c.stroke();
    }
    for (const id of REGIONS) {
      const { x, z } = REGION_CENTERS[id];
      if (range > (NEAR + FAR) / 2 && Math.hypot(x - player.x, z - player.z) < near) { this.put(x, z); pen.glyph(glyph(LANDMARKS[id]), this.px, this.py, 26 * k, 2); pen.ink(c, CHALK, 1, 1.2); }
    }
    c.restore();

    pen.circle(mid, mid, r, 2.4, 2); pen.circle(mid, mid, r + 5 * k, 1.1, 9); pen.ink(c);
    label(c, this.shell.text(COMPASS)[0]!, mid - Math.sin(player.heading) * (r + 1), mid - Math.cos(player.heading) * (r + 1), `700 ${Math.round(15 * k)}px "Alegreya Sans"`);
    pen.glyph(glyph(SIGNS.traveller), mid, mid, 16 * k, 3.2); pen.ink(c);
  }

  /** Dünyadan haritaya, `px` ve `py`; bakılan yön yukarı. */
  private put(x: number, z: number): void {
    const { player } = this.shell.model, dx = x - player.x, dz = z - player.z, mid = (SIZE / 2) * this.k;
    this.px = mid + dx * this.cos + dz * this.sin; this.py = mid + dz * this.cos - dx * this.sin;
  }
  private line(c: CanvasRenderingContext2D, p: readonly number[]): void { this.put(p[0]!, p[1]!); c.lineTo(this.px, this.py); }

  /** Fark etmiş düşmanlar kızıl kıymık, koruyucu yerinde dönen mühür. */
  private enemies(c: CanvasRenderingContext2D, mid: number, r: number): void {
    const { k } = this, { foes, guardian } = this.shell.model;
    if (foes) for (const f of foes) {
      this.put(f.x, f.z);
      if (f.hp <= 0 || Math.hypot(this.px - mid, this.py - mid) > r) continue;
      const { px: x, py: y } = this, size = (f.elite ? 6.5 : 4.6) * k;
      c.beginPath(); c.moveTo(x, y - size); c.lineTo(x + size * 0.75, y); c.lineTo(x, y + size); c.lineTo(x - size * 0.75, y); c.closePath();
      c.globalAlpha = 1; c.strokeStyle = NIGHT; c.lineWidth = 2.6 * k; c.stroke(); c.fillStyle = FOE; c.fill();
    }
    if (guardian?.x === undefined || guardian.z === undefined) return;
    this.put(guardian.x, guardian.z);
    const dx = this.px - mid, dy = this.py - mid, d = Math.hypot(dx, dy), rim = r - 13 * k, in_ = d > rim ? rim / d : 1, x = mid + dx * in_, y = mid + dy * in_;
    c.globalAlpha = 0.75; c.fillStyle = NIGHT; c.beginPath(); c.arc(x, y, 12 * k, 0, TAU); c.fill();
    pen.glyph(glyph(MARKS.guardian), x, y, 20 * k, 3); pen.ink(c, FOE, 1, 0.8);
  }

  private trails(c: CanvasRenderingContext2D, lines: readonly { pts: number[][] }[], ink: string, width: number, near: number): void {
    const { player } = this.shell.model;
    c.strokeStyle = ink; c.lineWidth = width; c.globalAlpha = 0.95; c.beginPath();
    for (const { pts } of lines) {
      let open = false;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i]!, next = pts[i + 1] ?? p, long = Math.hypot(next[0]! - p[0]!, next[1]! - p[1]!);
        // Uzun parçanın ortası da görülebilir: payı kendi boyu.
        const far = Math.hypot(p[0]! - player.x, p[1]! - player.z) > near + long;
        if (open) this.line(c, p); else if (!far) { this.put(p[0]!, p[1]!); c.moveTo(this.px, this.py); }
        open = !far;
      }
    }
    c.stroke();
  }

  /** Hedefin yıldızı; dışarıdaysa kenarda, oku dışa bakar. Uzaklığı dünyadaki işaret söyler. */
  private goal(c: CanvasRenderingContext2D, mid: number, r: number): void {
    const { k, px: x, py: y } = this, d = Math.hypot(x - mid, y - mid), rim = r - 11 * k, out = d > rim, ux = d ? (x - mid) / d : 0, uy = d ? (y - mid) / d : -1, px = out ? mid + ux * rim : x, py = out ? mid + uy * rim : y;
    pen.glyph(glyph(SIGNS.star), px, py, (out ? 23 : 18) * k, 3.4); pen.circle(px, py, 2.2 * k, 2.4, 1); pen.ink(c, STAR);
    if (out) {
      const tip = r + 13 * k, back = r + 4 * k, side = 7 * k;
      c.beginPath(); c.moveTo(mid + ux * tip, mid + uy * tip); c.lineTo(mid + ux * back - uy * side, mid + uy * back + ux * side); c.lineTo(mid + ux * back + uy * side, mid + uy * back - ux * side); c.closePath();
      c.fillStyle = STAR; c.strokeStyle = NIGHT; c.lineWidth = 1.5; c.fill(); c.stroke();
    }
  }
}
