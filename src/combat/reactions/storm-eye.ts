/** Fırtına gözü: tepede dönen kara bulut tacı, ortası altın yırtık; rüzgâr yazısı yerden taca sarılır, taç içeri çakar. */
import * as THREE from 'three';
import { billowSpec } from '../../fx/arcane/billow';
import { bow, brushSpec } from '../../fx/arcane/brush';
import type { TreeStyle } from '../../fx/bolt/path';
import type { Stage } from '../act';
import { MOTE, TAU, bolt, motes, ramp } from '../kit';
import { EAST, SOUTH, billows, brushes, groundPaint, orbitStroke } from '../spells/arcane-kit';

/** Tacın yüksekliği, gözün ve dış kenarın yarıçapı, m */
const CROWN = 5.4;
const EYE = 2.2;
const RIM = 9;
/** Yerdeki halkanın yarıçapı */
const FOOT = 6;
/** Bulutun ve üstündeki rüzgâr yazısının dönüşü, rad/sn */
const DRIFT = 0.9;
const SPIN = 2.1;
/** Saniyede doğan bulut, taç vuruşu, yerden sarılan vuruş, savrulan çöp */
const CLOUDS = 46;
const STROKES = 74;
const RISERS = 15;
const LITTER = 24;
const SPUR: TreeStyle = { width: 0.2, rough: 0.09, strands: 2, branches: [5, 2, 0], reach: 0.35, lean: -0.6 };
const SPURS = 7;
const SPUR_FRAME = 0.02;
const PUFF = billowSpec({});
const BAND = brushSpec({ fray: 0.9 });
const p = new THREE.Vector3();
const q = new THREE.Vector3();
const turned = new THREE.Matrix4();

export const stormEye: Stage = (a) => {
  const cloud = billows(a, 'storm'), ink = brushes(a, 'storm'), gold = brushes(a, 'fire'), line = bolt(a, 'spur'), dust = motes(a), scorch = groundPaint(a, 'char', 6), glow = a.lamp('#a58cff'), { rng, num } = a, close = num.impactAt, gone = num.duration, hub = a.target.clone(); a.end = 5; let lit = -1, clouds = 0, strokes = 0, risers = 0, litter = 0;
  /** Taç yayvan bir huni: göz alçak, dış kenar yüksek. */
  const crownAt = (r: number): number => CROWN + (r - EYE) * 0.22;
  const puff = (life: number, delay: number, out: number): void => {
    const s = rng.range(0, TAU), r = EYE + 2 + (RIM - EYE - 2) * rng.next() ** 0.7, c = Math.cos(s), n = Math.sin(s), size = rng.range(0.9, 1.5);
    cloud.add(Object.assign(PUFF, { x: c * r, y: crownAt(r) + rng.range(0.4, 1.6), z: n * r, vx: c * out, vy: rng.range(0, 0.3), vz: n * out, size: size * 0.5, endSize: size, life, delay, drag: 1, rise: 0, stretch: rng.range(1.8, 2.8), heat: rng.range(0.3, 0.62) }));
  };
  /** Taçta bir hilal: göze yakını altın ve ince, dışı mor ve kalın. */
  const crown = (delay: number, slack: number): void => {
    const u = rng.next() ** 0.8, r = EYE + (RIM - EYE) * u, bright = rng.next() > 0.35 + u * 0.55;
    (bright ? gold : ink).add(bow(Object.assign(BAND, { width: bright ? rng.range(0.12, 0.5) : rng.range(0.6, 1.7), heat: bright ? rng.range(1.2, 1.7) : rng.range(0.45, 1.35), delay, draw: rng.range(0.2, 0.35), hold: rng.range(0.15, 0.35), fade: rng.range(0.4, 0.7) * slack, lift: 0 }), p.set(0, crownAt(r) + rng.range(-0.5, 0.5), 0), EAST, SOUTH, r, r + rng.range(-0.3, 0.9), rng.range(0, TAU), rng.range(0.9, 2), rng.range(-0.2, 0.3)));
  };
  /** Yeri yalayan halka; üçte biri taca sarılır. Aralarından gözün içi görünür. */
  const riser = (delay: number): void => {
    const bright = rng.next() < 0.35, climbs = rng.next() < 0.33, low = rng.range(0.2, 0.7), r = rng.range(FOOT - 1.2, FOOT + 0.8);
    (bright ? gold : ink).add(bow(Object.assign(BAND, { width: bright ? rng.range(0.12, 0.3) : rng.range(0.4, 0.9), heat: bright ? 1.3 : rng.range(0.6, 1.3), delay, draw: rng.range(0.35, 0.5), hold: 0.05, fade: rng.range(0.35, 0.55), lift: 0 }), p.set(0, low, 0), EAST, SOUTH, r, climbs ? RIM - 1 : r + 0.5, rng.range(0, TAU), rng.range(1.2, 1.9), climbs ? CROWN - low : rng.range(0, 0.5)));
  };
  a.at(0, () => { // hazırlık: hava içeri çekilir, taç dıştan göze doğru örülür
    a.sound('react_wind_storm', hub); scorch.place(a.ctx.terrain, hub.x, hub.z, a.cast.seed); a.ctx.atmosphere.impulse(hub.x, hub.z, 15, -1.8, close + 0.3); cloud.tint.set('#c3a4ff'); ink.stout = 0.2; gold.stout = 0.1;
    for (let i = 0; i < a.count(60); i++) puff(rng.range(1, 1.6), rng.range(0, close), 0); for (let i = 0; i < 40; i++) crown(rng.range(0, close), 1); for (let i = 0; i < 8; i++) riser(rng.range(0, close));
    for (let i = 0; i < 7; i++) orbitStroke(ink, p.set(0, 0.4 + i * 0.2, 0), (i / 7) * TAU, 0.05, FOOT + 4, FOOT - 1.5, 0, rng.range(1.2, 2), 1.2, { width: rng.range(0.3, 0.7), draw: 0.3, hold: 0.05, fade: 0.35, delay: rng.range(0, 0.12) });
  });
  a.at(close, () => { a.impact(hub); a.ctx.audio.duck(0.6, 0.25); a.ctx.cameraFx.shake(0.25, 0.4); });
  for (let k = 0; k < SPURS; k++) { const beat = close + 0.18 + k * ((gone - close - 0.5) / SPURS) + (k % 2) * 0.09; a.at(beat, () => { // taçtan içeri; hedef varsa onu bulur
    const near = (['enemy', 'neutral'] as const).flatMap((team) => a.ctx.combat.query(hub, num.radius, team, []).slice()), unit = near.length ? near[k % near.length]! : null, s = unit ? Math.atan2(unit.position.z - hub.z, unit.position.x - hub.x) + rng.range(-0.5, 0.5) : k * 2.39996, r = rng.range(EYE + 0.8, FOOT);
    p.set(hub.x + Math.cos(s) * r, hub.y + crownAt(r) + 0.3, hub.z + Math.sin(s) * r); if (unit) q.copy(unit.position); else { q.set(hub.x + Math.cos(s + 0.6) * 2.4, 0, hub.z + Math.sin(s + 0.6) * 2.4); q.y = a.ground(q.x, q.z); }
    line.strike(p, q, SPUR, rng); lit = beat; cloud.flash.set(p.x, p.y - 0.4, p.z, 0); glow.position.copy(q).lerp(p, 0.35); a.ctx.atmosphere.flash = Math.max(a.ctx.atmosphere.flash, 0.25); a.ctx.cameraFx.shake(0.24, 0.14); a.sound('sword_storm_hit', q, 0.55);
    if (unit) a.hurt(unit, 1 / 4, hub.x - unit.position.x, hub.z - unit.position.z); a.mark({ kind: 'glass', x: q.x, z: q.z, radius: 0.8, strength: 0.75 });
    for (let i = 0; i < a.count(22); i++) { MOTE.spark.size = rng.range(0.05, 0.12); dust.fling(MOTE.spark, q.x, q.y + 0.3, q.z, rng.range(-6, 6), rng.range(1, 8), rng.range(-6, 6), rng.range(0.3, 0.8)); }
  }); }
  a.at(gone - 0.35, () => { for (let i = 0; i < a.count(30); i++) puff(rng.range(0.6, 1), rng.range(0, 0.25), rng.range(3, 7)); for (let i = 0; i < 16; i++) crown(rng.range(0, 0.2), 1.6); });
  return (t, dt) => {
    a.dim(0.5 * ramp(t, 0, close) * (1 - ramp(t, gone - 0.3, gone + 0.6))); cloud.frame.makeTranslation(hub.x, hub.y, hub.z).multiply(turned.makeRotationY(-DRIFT * t)); ink.frame.makeTranslation(hub.x, hub.y, hub.z).multiply(turned.makeRotationY(-SPIN * t)); gold.frame.copy(ink.frame);
    if (t < gone - 0.4) {
      for (clouds += dt * CLOUDS * Math.max(0.5, a.rate); clouds >= 1; clouds--) puff(Math.min(rng.range(1, 1.7), gone + 0.5 - t), 0, 0);
      for (strokes += dt * STROKES * Math.max(0.6, a.rate); strokes >= 1; strokes--) crown(0, 1);
      for (risers += dt * RISERS * Math.max(0.6, a.rate); risers >= 1; risers--) riser(0);
      for (litter += dt * LITTER * a.rate; litter >= 1; litter--) { MOTE.straw.roll = rng.range(0, TAU); dust.orbit(rng.next() < 0.5 ? MOTE.leaf : MOTE.straw, hub.x, hub.y + 0.3, hub.z, rng.range(0, TAU), FOOT * rng.range(0.7, 1), rng.range(0, 0.6), rng.range(1, 3.4), rng.range(2, 3), rng.range(1, 1.8)); }
    }
    const age = lit < 0 ? Infinity : t - lit; line.set(age < SPUR_FRAME ? 1.8 : age < SPUR_FRAME * 3 ? 0.4 : 0, age < SPUR_FRAME ? 1.1 : 0.45); glow.intensity = 110 * Math.exp(-age * 11); cloud.flash.w = 2.4 * Math.exp(-age * 9);
    scorch.grow = 0.85 * ramp(t, close, gone); scorch.glow = 0.7 * Math.exp(-age * 3); scorch.fade = 1 - ramp(t, 3.8, a.end);
  };
};
