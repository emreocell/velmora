/** Hedefin dünyadaki yeri: üstünde asılı duran yıldız, adı ve uzaklığı. Yakında yerini dünyadaki işarete bırakır; yeni hedefte, Tab basılıyken ve yol yitince parlar. */
import { Vector3 } from 'three';
import type { Localized } from '../contracts';
import type { Shell, View } from '.';
import { SIGNS, glyph } from './glyphs';
import { SMEARS, Sheet, approach, dab, label, pen, smear } from './ink';
import { DOWN_THERE, UP_THERE } from './metin';
import { textScale } from './view';

const W = 340, H = 88, STAR_Y = 24, FADE = 0.35, LIFT = 2.6, /** Ekranın kenarından pay; altta düğmeler, üstte ufuk var. */ SIDE = 64, TOP = 0.24, BOTTOM = 0.62, /** Dokunmatikte sol üstteki harita ve durak düğmelerinin altı, piksel. */ UNDER_SIGNS = 166, /** Kenarda büyü yayının üstünde kalır. */ EDGE = 0.34;
/** Bu kadar yaklaşmadan bu süre geçerse yol yitmiştir; yıldız bir süre durur, sonra susar. */
const PROGRESS = 8, LOST = 9, SHOWN = 6, REST = 24, NEAR = 16, MOVED = 6;
/** Yıldız bu kadar yakına gelene dek durur; aranmıyorken soluktur. */
const ARRIVED = 5, CALM = 0.85;
const FIRST = '700 20px "Alegreya Sans"', SECOND = '700 18px "Alegreya Sans"';
/** Yazının altındaki leke: yandan pay ve kat sayısı. */
const PLATE = 26, PLATE_COATS = 3;
/** Başlığın altına iniş: bırakılan pay ve hız, piksel ve px/sn. */
const UNDER = 20, SLIDE = 900;
/** Kahramanın tepesi, m; omzunun 1 m uzaktaki yarı eni, ekran boyuna oranı. */
const HEAD = 1.85, SHOULDER = 0.35;
/** Bundan çok yükseklik farkı yazılır, m. */
const STEEP = 25;
const spot = new Vector3();

export interface Goal {
  x: number; z: number; y?: number; name?: Localized;
  /** Hedeften önce varılacak ara durak: köprü, hava akımı. */ via?: { x: number; y: number; z: number; name: Localized } | null;
  /** Bu uzaklıkta söner. */ until?: number; /** Savaşta da gösterilir. */ hunt?: boolean;
}
/** Uzaklık yazısı: yakında metre, uzakta onar. */
export const reachText = (d: number): string => `${d < 100 ? Math.round(d) : Math.round(d / 10) * 10} m`;

/** Oyuncu hedefe yaklaşıyor mu, dolanıyor mu. */
export class Bearings {
  private best = Infinity; private idle = 0; private x = NaN; private z = NaN;
  /** Yıldız gösterilsin mi. */
  step(dt: number, goal: Goal, distance: number, busy: boolean): boolean {
    if (!(Math.hypot(goal.x - this.x, goal.z - this.z) < MOVED)) { this.x = goal.x; this.z = goal.z; this.best = distance; this.idle = 0; }
    if (distance < this.best - PROGRESS || distance < NEAR) { this.best = distance; this.idle = 0; }
    if (!busy) this.idle += dt;
    if (this.idle > LOST + SHOWN) { this.idle = LOST - REST; this.best = distance; }
    return this.idle > LOST && !busy;
  }
}

export class Waymark {
  readonly sheet: Sheet;
  private readonly bearings = new Bearings();
  private shown = 0; private stamp = ''; private off = 0; private floor = 0; private raise = 0; private wide = 0;
  /** Yazı çarpanı; tuval bütünüyle büyür. */ private f = 1;

  private transform = '';
  constructor(parent: Element, private readonly shell: Shell) { this.sheet = new Sheet(parent, 'waymark'); this.sheet.el.style.opacity = '0'; }
  layout(v: View): void {
    this.f = textScale(v.k, this.shell.model.settings.textSize);
    // `fit` yalnız boy değişince dönüşümü kurar.
    if (this.sheet.fit(W * this.f, H * this.f)) this.sheet.c.scale(this.f, this.f);
    this.stamp = '';
  }

  /** `wanted`: hedef yazısı ekranda ya da Tab basılı. `under`: ekrandaki başlığın alt kenarı, yıldız altında durur. */
  update(dt: number, v: View, wanted: boolean, busy: boolean, under: number): void {
    const { model: { goalAt: goal, player, combat }, ctx } = this.shell, quiet = busy || (combat && !goal?.hunt), to = goal?.via ?? goal, d = to ? Math.hypot(to.x - player.x, to.z - player.z) : 0;
    const until = this.off || goal?.via ? ARRIVED : goal?.until ?? ARRIVED, lost = !!to && this.bearings.step(dt, to, d, quiet), on = !!goal && d > until && !quiet, full = wanted || lost || d < NEAR * 2;
    // Kenardaki yıldızın üstünde başlık yoktur; aşağı itilirse büyü yayına biner.
    this.floor = approach(this.floor, under && !this.off ? under + UNDER : 0, dt * SLIDE, 1);
    if (!on && this.shown === 0 && !goal) return;
    const was = this.shown;
    this.shown = approach(this.shown, on ? (full ? 1 : CALM) : 0, dt, FADE);
    if (this.shown !== was) this.sheet.el.style.opacity = this.shown.toFixed(2);
    if (!goal || !to) return;
    const y = to.y ?? ctx.terrain.heightAt(to.x, to.z);
    spot.set(to.x, y + LIFT, to.z).applyMatrix4(ctx.camera.matrixWorldInverse);
    // Arkadaki hedef de yanından kenara iner.
    const behind = spot.z > -0.1; if (behind) spot.z = -0.1;
    spot.applyMatrix4(ctx.camera.projectionMatrix);
    const wide = v.w / 2 - SIDE, sx = behind ? Math.sign(spot.x || 1) * wide : spot.x * v.w / 2, inner = Math.min(wide, v.w / 2 - this.wide * this.f / 2), x = Math.abs(sx) >= wide ? Math.sign(sx) * wide : Math.max(-inner, Math.min(inner, sx)), low = Math.abs(sx) >= wide ? EDGE : BOTTOM, at = Math.max(this.floor, v.touch && sx <= -wide ? UNDER_SIGNS : 0, Math.max(TOP, Math.min(low, behind ? low : 0.5 - spot.y / 2)) * v.h);
    this.off = Math.abs(sx) >= wide ? Math.sign(sx) : 0;
    this.raise = approach(this.raise, this.over(v, x, at), dt * SLIDE, 1);
    const transform = `translate(${(v.w / 2 + x - W * this.f / 2).toFixed(1)}px, ${(at - this.raise - STAR_Y * this.f).toFixed(1)}px)`;
    if (this.transform !== transform) this.sheet.el.style.transform = this.transform = transform;
    if (this.shown > 0) this.draw(goal, d, y - ctx.camera.position.y);
  }

  /** Yazı kahramanın üstüne biniyorsa başının üstüne kaç piksel çıkar; başlığa çarpmaz. */
  private over(v: View, x: number, at: number): number {
    const { model: { player }, ctx: { camera } } = this.shell;
    spot.set(player.x, player.y + HEAD, player.z).applyMatrix4(camera.matrixWorldInverse);
    const far = -spot.z;
    spot.applyMatrix4(camera.projectionMatrix);
    if (far < 1 || Math.abs(spot.x * v.w / 2 - x) > this.wide * this.f / 2 + v.h * SHOULDER / far) return 0;
    const foot = at + (H - STAR_Y) * this.f, head = (0.5 - spot.y / 2) * v.h;
    return foot < head ? 0 : Math.min(foot - head, Math.max(0, at - Math.max(this.floor, TOP * v.h)));
  }

  private draw(goal: Goal, d: number, rise: number): void {
    const { text } = this.shell, name = goal.name ? text(goal.name) : '', steep = Math.abs(rise) > STEEP ? ` · ${text(rise > 0 ? UP_THERE : DOWN_THERE).replace('{n}', String(Math.round(Math.abs(rise) / 10) * 10))}` : '';
    const first = goal.via ? `${text(goal.via.name)} · ${reachText(d)}` : name, second = goal.via ? name : reachText(d) + steep, { off } = this, stamp = `${first}|${second}|${off}`;
    if (stamp === this.stamp) return;
    this.stamp = stamp;
    // Kenarda yazı içeri yaslanır, ekrandan taşmaz.
    const c = this.sheet.c, m = W / 2, align = off > 0 ? 'right' : off < 0 ? 'left' : 'center', x = m + off * SIDE * 0.7;
    c.clearRect(0, 0, W, H);
    c.font = FIRST;
    const wide = Math.max(c.measureText(first).width, c.measureText(second).width) + PLATE * 2, left = off > 0 ? x - wide + PLATE : off < 0 ? x - PLATE : x - wide / 2;
    this.wide = wide;
    const top = STAR_Y + (first ? 12 : 30);
    for (let i = 0; i < PLATE_COATS; i++) smear(c, left, top, wide, H - 2 - top, SMEARS.cue);
    dab(c, m, STAR_Y, 17, 0.8, 2);
    pen.glyph(glyph(SIGNS.star), m, STAR_Y, 30, 2.6); pen.circle(m, STAR_Y, 3, 2, 1);
    if (off) { pen.line(m + off * 21, STAR_Y - 8, m + off * 29, STAR_Y, 2.4, 1, 0); pen.line(m + off * 29, STAR_Y, m + off * 21, STAR_Y + 8, 2.4, 2, 0); }
    pen.ink(c);
    label(c, first, x, STAR_Y + 29, FIRST, align); label(c, second, x, STAR_Y + 51, SECOND, align);
  }
}
