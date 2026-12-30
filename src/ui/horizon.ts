/** Pusula yerine ufuk: döndükçe kayan ince tepe çizgisi, üstünde bölgelerin siluetleri ve görev yıldızı. */
import type { Localized, RegionId } from '../contracts';
import { REGION_NAMES } from '../story/quests';
import { REGIONS as PLANS } from '../world/layout';
import type { Shell, View } from '.';
import { LANDMARKS, SIGNS, glyph } from './glyphs';
import { CHALK, Sheet, TAU, clamp01, label, mix, noise, pen, smooth } from './ink';
import { textScale } from './view';

export const REGION_CENTERS = Object.fromEntries(PLANS.map(({ id, x, z }) => [id, { x, z }])) as Record<RegionId, { x: number; z: number }>;
export const REGIONS = PLANS.map((r) => r.id);

/** Kuzey (-z) 0, doğu π/2. */
export const bearing = (dx: number, dz: number): number => Math.atan2(dx, -dz);
/** -π..π */
export const wrapAngle = (a: number): number => { const r = (a + Math.PI) % TAU; return (r < 0 ? r + TAU : r) - Math.PI; };

const HEIGHT = 104, BASE = 62, BOW = 8, SPAN = 1.35, MAX_W = 680, /** Yanlarda durum ve harita durur. */ SIDES = 760, SIDES_TOUCH = 570, LEAST_W = 280, FAR = 1500, NEAR_HIDE = 60, MIN_GAP = 34, NAME_REACH = 0.2, BARE = 0.3, /** Çizginin nokta aralığı, piksel. */ STEP = 4;

export class Horizon {
  readonly sheet: Sheet;
  private roomy = true; private k = 1; private mute = false; private last = NaN; private x = NaN; private z = NaN; private goalX = NaN; private goalZ = NaN;
  private readonly rel = new Float32Array(REGIONS.length); private readonly dist = new Float32Array(REGIONS.length);

  constructor(parent: Element, private readonly shell: Shell) { this.sheet = new Sheet(parent, 'horizon'); }

  layout(v: View): void {
    this.k = v.k;
    const room = v.w - (v.touch ? SIDES_TOUCH : SIDES * v.k);
    this.roomy = room >= LEAST_W; this.sheet.el.hidden = !this.roomy; this.last = NaN;
    if (this.roomy) this.sheet.fit(Math.min(MAX_W * v.k, room), HEIGHT);
  }

  /** `mute`: altta başlık var, bölge adı yazılmaz. */
  update(mute: boolean): void {
    if (!this.roomy) return;
    const { player, goalAt, settings } = this.shell.model;
    // Harita açıkken yıldız yalnız oradadır.
    const to = settings.minimap ?? true ? null : goalAt?.via ?? goalAt, gx = to?.x ?? 0, gz = to?.z ?? 0;
    if (Math.abs(player.heading - this.last) < 0.002 && Math.hypot(player.x - this.x, player.z - this.z) < 1 && gx === this.goalX && gz === this.goalZ && mute === this.mute) return;
    this.last = player.heading; this.x = player.x; this.z = player.z; this.goalX = gx; this.goalZ = gz; this.mute = mute;
    this.draw(to);
  }

  private at(rel: number): number { return this.sheet.w * (0.5 + rel / SPAN / 2); }
  private ground(x: number): number {
    const u = (x / this.sheet.w) * 2 - 1, a = this.last + u * SPAN;
    return BASE + u * u * BOW + noise(a * 7, 3) * 3.4 + noise(a * 17, 4) * 1.4;
  }

  private draw(to: { x: number; z: number } | null): void {
    const c = this.sheet.clear(), { w } = this.sheet;
    let nearest = -1, seen = to ? 1 : 0;
    REGIONS.forEach((id, i) => {
      const { x, z } = REGION_CENTERS[id], dx = x - this.x, dz = z - this.z;
      this.dist[i] = Math.hypot(dx, dz); this.rel[i] = wrapAngle(bearing(dx, dz) - this.last);
      if (this.dist[i]! > NEAR_HIDE && Math.abs(this.rel[i]!) < NAME_REACH && (nearest < 0 || Math.abs(this.rel[i]!) < Math.abs(this.rel[nearest]!))) nearest = i;
    });
    for (let i = 0; i < REGIONS.length; i++) if (this.visible(i)) seen = Math.max(seen, this.strength(i));
    // Üstünde siluet yokken çizgi geri çekilir.
    for (let x = 0; x <= w; x += STEP) this.point(x, w);
    pen.lift(); pen.ink(c, CHALK, mix(BARE, 1, seen));
    for (let i = 0; i < REGIONS.length; i++) if (this.visible(i)) {
      const x = this.at(this.rel[i]!), size = mix(44, 30, clamp01(this.dist[i]! / FAR));
      pen.glyph(glyph(LANDMARKS[REGIONS[i]!]), x, this.ground(x) - size * 0.45, size, 2);
      pen.ink(c, CHALK, this.strength(i) * mix(1, 0.85, clamp01(this.dist[i]! / FAR)), 1.3);
    }
    // Hedefin adını dünyadaki yıldız söyler; burada ikinci kez yazılmaz.
    const name = !this.mute && nearest >= 0 && this.visible(nearest) ? REGION_NAMES[REGIONS[nearest]!] : null;
    if (name && name !== this.shell.model.goalAt?.name) this.name(c, name, this.at(this.rel[nearest]!));
    if (to) this.star(c, to);
  }

  /** Kenara yaklaşan siluet söner. */
  private strength(i: number): number { return smooth((1 - Math.abs(this.rel[i]!) / SPAN) * 3.2); }
  private point(x: number, w: number): void { pen.to(x, this.ground(x), 2.1 * smooth(Math.min(x, w - x) / (w * 0.22)) + 0.3); }

  /** Aynı yöndeki siluetlerden yalnız yakını görünür. */
  private visible(i: number): boolean {
    if (Math.abs(this.rel[i]!) > SPAN || this.dist[i]! < NEAR_HIDE) return false;
    for (let j = 0; j < REGIONS.length; j++) if (j !== i && this.dist[j]! > NEAR_HIDE && this.dist[j]! < this.dist[i]! && Math.abs(this.at(this.rel[j]!) - this.at(this.rel[i]!)) < MIN_GAP) return false;
    return true;
  }

  private name(c: CanvasRenderingContext2D, name: Localized, x: number): void {
    label(c, this.shell.text(name), x, BASE + 24, `700 ${Math.round(18 * textScale(this.k, this.shell.model.settings.textSize))}px "Alegreya Sans"`, 'center', smooth(1.6 - Math.abs(x / this.sheet.w - 0.5) * 12));
  }

  private star(c: CanvasRenderingContext2D, to: { x: number; z: number }): void {
    const rel = wrapAngle(bearing(to.x - this.x, to.z - this.z) - this.last), edge = SPAN * 0.93;
    const x = this.at(Math.max(-edge, Math.min(edge, rel))), y = 13;
    pen.glyph(glyph(SIGNS.star), x, y, 21, 2.2); pen.circle(x, y, 2.4, 2, 1);
    if (Math.abs(rel) > edge) { const s = Math.sign(rel); pen.line(x + s * 13, y - 5, x + s * 18, y, 1.8, 1, 0); pen.line(x + s * 18, y, x + s * 13, y + 5, 1.8, 2, 0); }
    pen.ink(c);
  }
}
