/** Alev hortumu: yangını rüzgâr kaldırır; sarmal alev vuruşlarından örülü gövde yürür, ardında kor yolu bırakır. */
import * as THREE from 'three';
import { billowSpec } from '../../fx/arcane/billow';
import { bow, brushSpec } from '../../fx/arcane/brush';
import { petalSpec } from '../../fx/arcane/petals';
import type { Stage } from '../act';
import { MOTE, TAU, debris, fireFunnel, motes, part, ramp } from '../kit';
import { EAST, SOUTH, billows, brushes, groundPaint, petals, skate } from '../spells/arcane-kit';

const WALK = 6;
const TICKS = 5;
const TWISTER = { tall: 11, foot: 0.7, mouth: 3.2, lean: 0 } as const;
/** Sarmal gövdenin dibi, ağzı ve kalınlaşma eğrisi */
const WAIST = { foot: 0.75, flare: 3, curve: 1.35 } as const;
/** Gövde vuruşlarının en/boy sınırı */
const STOUT = 0.3;
/** Gövdenin dönüşü, rad/sn */
const SPIN = 5.2;
/** Saniyede eklenen sarmal vuruş, etek yaprağı, kor */
const COILS = 46;
const SKIRTS = 15;
const EMBERS = 95;
const INTAKE = 12;
/** Ardışık vuruşları boya eşit dağıtan adım */
const GOLD = 0.618;
const SOOT = billowSpec({ size: 0.3, drag: 1.8, rise: 1.4, stretch: 1.15 });
const CLOD = new THREE.Color('#4a3036');
const COIL = brushSpec({ fray: 0.8 });
const FLARE = petalSpec({ cup: 0.4 });

const p = new THREE.Vector3();
const q = new THREE.Vector3();
const center = new THREE.Vector3();
const place = new THREE.Matrix4();
const waist = (high: number): number => WAIST.foot + WAIST.flare * high ** WAIST.curve;

export const blazeTwister: Stage = (a) => {
  const core = fireFunnel(a), brush = brushes(a, 'fire'), haze = brushes(a, 'smoke'), smoke = billows(a, 'smoke'), leaf = petals(a, 'fire'), dust = motes(a), rocks = debris(a), burn = groundPaint(a, 'char', 7), glow = a.lamp('#ff8a3c'), { rng, num } = a;
  const up = num.impactAt, gone = num.duration, hub = a.target.clone(), foot = hub.clone(), sway = rng.range(0, TAU); a.end = 6; let turns = 0, coils = 0, skirts = 0, embers = 0;
  const walk = (t: number): void => { const k = ramp(t, up, gone); foot.copy(hub).addScaledVector(a.dir, WALK * k).addScaledVector(a.right, Math.sin(sway + k * 5) * 1.5 * k); foot.y = a.ground(foot.x, foot.z); };
  /** Gövdeye bir sarmal vuruş sarar; `high` 0 ayak, 1 ağız. */
  const coil = (high: number, wide: number, heat: number, open: number, delay = 0): void => {
    const r = waist(high) * rng.range(0.8, 1.12), hold = rng.range(0.14, 0.3); Object.assign(COIL, { width: wide, heat, delay, draw: rng.range(0.16, 0.26), hold, fade: rng.range(0.3, 0.48), lift: rng.range(0.2, 0.9) });
    brush.add(bow(COIL, center.set(0, 0.25 + high * TWISTER.tall, 0), EAST, SOUTH, r, r * rng.range(1, 1.2) + open, rng.range(0, TAU), rng.range(1.6, 2.7), rng.range(0.9, 2.3)));
  };
  const flare = (high: number, length: number, heat: number): void => { // etekten teğet savrulan alev
    const s = rng.range(0, TAU), c = Math.cos(s), n = Math.sin(s), r = waist(high) * 0.75; FLARE.root.set(c * r, high * TWISTER.tall, n * r); FLARE.up.set(-n * 0.86, 0.42, c * 0.86).addScaledVector(q.set(c, 0, n), 0.3).normalize(); FLARE.out.copy(q).addScaledVector(FLARE.up, -q.dot(FLARE.up)).normalize();
    leaf.add(Object.assign(FLARE, { length: length * rng.range(0.8, 1.2), width: length * rng.range(0.24, 0.36), lean: 0.1, bend: -0.7, tip: -0.9, delay: 0, grow: 0.2, stay: rng.range(0.05, 0.16), fade: 0.34, heat }));
  };
  a.at(0, () => { // hazırlık: yerdeki alev tek yöne yatar ve ortaya koşar
    a.sound('react_fire_wind', hub); core.shape(TWISTER.tall, TWISTER.foot, TWISTER.mouth, TWISTER.lean); core.object.scale.x = -1; burn.place(a.ctx.terrain, p.copy(hub).addScaledVector(a.dir, WALK * 0.4).x, p.z, a.cast.seed); a.ctx.atmosphere.impulse(hub.x, hub.z, 12, -1.6, 0.6);
    brush.stout = STOUT; smoke.tint.set('#ff5a24'); brush.frame.makeTranslation(hub.x, hub.y, hub.z); leaf.frame.copy(brush.frame);
    for (let i = 0; i < a.count(12); i++) { const s = (i / 12) * TAU; smoke.add(Object.assign(SOOT, { x: hub.x + Math.cos(s) * 2.4, y: hub.y + 0.2, z: hub.z + Math.sin(s) * 2.4, vx: -Math.sin(s) * 7, vy: 0.4, vz: Math.cos(s) * 7, endSize: rng.range(0.6, 1), life: rng.range(0.7, 1.2), delay: up, heat: 1.7 })); }
    for (let i = 0; i < INTAKE; i++) brush.add(bow(Object.assign(COIL, { width: rng.range(0.5, 1), heat: rng.range(0.6, 1.1), delay: rng.range(0, 0.1), draw: 0.2, hold: 0.02, fade: 0.28, lift: 0.5 }), center.set(0, 0.35, 0), EAST, SOUTH, rng.range(3.6, 5.6), 0.8, (i / INTAKE) * TAU, rng.range(1.2, 1.9), rng.range(0.5, 2)));
  });
  a.at(up, () => {
    a.impact(hub, { kind: 'scorch', x: hub.x, z: hub.z, radius: 3, strength: 0.8 }); a.ctx.cameraFx.shake(0.35, 0.5); a.ctx.cameraFx.punch(3, 0.3); a.ctx.atmosphere.impulse(hub.x, hub.z, 16, -1.2, gone - up);
    for (let i = 0; i < 22; i++) coil((i / 22) ** 1.2, rng.range(0.8, 1.7), 1.15 - i * 0.025, 0.2, i * 0.013); // gövde aşağıdan yukarı örülür
    for (let i = 0; i < 9; i++) flare(rng.range(0, 0.1), rng.range(2.4, 3.6), 1);
    for (let i = 0; i < a.count(40); i++) { const s = rng.range(0, TAU), v = rng.range(3, 9); dust.fling(MOTE.dust, hub.x + Math.cos(s) * 2, hub.y + 0.3, hub.z + Math.sin(s) * 2, Math.cos(s) * v, 0.8, Math.sin(s) * v, rng.range(0.7, 1.4)); }
    for (let i = 0; i < a.count(14); i++) { const s = rng.range(0, TAU), v = rng.range(2, 5); rocks.throw(a.ctx.terrain, hub.x, hub.y + 0.2, hub.z, Math.cos(s) * v, rng.range(4, 9), Math.sin(s) * v, rng.range(0.06, 0.18), CLOD, rng); }
  });
  for (let i = 0; i < TICKS; i++) { const beat = up + 0.05 + (i / TICKS) * (gone - up - 0.3); a.at(beat, () => { walk(beat); a.blast(foot, num.radius, 1 / TICKS, i === TICKS - 1 ? num.push : 0); if (i) a.mark({ kind: 'scorch', x: foot.x, z: foot.z, radius: 1.9, strength: 0.7 }); for (let j = 0; j < 4; j++) flare(rng.range(0, 0.08), rng.range(2, 3.4), 1.1); }); }
  a.at(gone - 0.25, () => { // çözülüş: sarmal dışa açılır, duman yazısı ve kor kalır
    for (let i = 0; i < 14; i++) coil(0.12 + (i / 14) * 0.9, rng.range(0.5, 1.1), rng.range(0.6, 0.95), rng.range(1.5, 3.4), i * 0.012);
    for (let i = 0; i < a.count(9); i++) { const s = rng.range(0, TAU), r = rng.range(0.4, 2.4); p.set(foot.x + Math.cos(s) * r, foot.y + rng.range(0.4, 6), foot.z + Math.sin(s) * r); q.copy(p).addScaledVector(a.right, rng.range(-2.4, 2.4)).setY(p.y + rng.range(2, 3.6)); skate(a, haze, p, q, 0, rng.range(-1.6, 1.6), { width: rng.range(0.5, 1), delay: rng.range(0.15, 0.5), draw: 0.7, hold: 0.2, fade: 1.3, heat: 0.9, fray: 0.9, lift: 1.2 }); }
    for (let i = 0; i < a.count(90); i++) { const s = rng.range(0, TAU), h = rng.next(), v = rng.range(2, 6); MOTE.ember.size = rng.range(0.05, 0.13); dust.fling(MOTE.ember, foot.x + Math.cos(s) * waist(h), foot.y + h * 8, foot.z + Math.sin(s) * waist(h), -Math.sin(s) * v + Math.cos(s) * 2, rng.range(0.5, 4), Math.cos(s) * v + Math.sin(s) * 2, rng.range(1, 2.4), rng.range(0, 0.3)); }
  });
  return (t, dt) => {
    walk(t); core.object.position.copy(foot); core.grow = ramp(t, up - 0.05, up + 0.45); core.fade = 0.85 * (1 - ramp(t, gone - 0.35, gone + 0.2));
    brush.frame.makeTranslation(foot.x, foot.y, foot.z).multiply(place.makeRotationY(-Math.max(0, t - up) * SPIN)); leaf.frame.copy(brush.frame);
    if (t > up && t < gone - 0.2) {
      for (coils += dt * COILS * Math.max(0.6, a.rate); coils >= 1; coils--) { const high = (turns = (turns + GOLD) % 1), dark = rng.next() < 0.24; coil(high * part(t, up - 0.2, up + 0.4), dark ? rng.range(0.4, 0.8) : rng.range(0.6, 1.1) + high * 0.9, dark ? 0.42 : 1.2 - high * 0.5, high > 0.85 ? rng.range(0.8, 2.2) : 0); }
      for (skirts += dt * SKIRTS * Math.max(0.5, a.rate); skirts >= 1; skirts--) flare(rng.next() < 0.7 ? rng.range(0, 0.12) : rng.range(0.2, 0.75), rng.range(1.5, 2.9), rng.range(0.8, 1.15));
      for (embers += dt * EMBERS * Math.max(0.4, a.rate); embers >= 1; embers--) {
        const pick = rng.next(), s = rng.range(0, TAU), h = rng.next(), r = waist(h), c = Math.cos(s), n = Math.sin(s);
        if (pick < 0.4) dust.orbit(MOTE.ash, foot.x, foot.y + rng.range(0.2, 3), foot.z, s, r + 0.4, rng.range(0.6, 2.2), rng.range(3, 7), rng.range(3, 6), rng.range(0.9, 1.8));
        else if (pick < 0.76) { MOTE.ember.size = rng.range(0.05, 0.12); dust.fling(MOTE.ember, foot.x + c * r, foot.y + h * 9, foot.z + n * r, -n * 6 + c * 2.5, rng.range(2, 6), c * 6 + n * 2.5, rng.range(0.6, 1.4)); }
        else if (t > up + 0.35) smoke.add(Object.assign(SOOT, { x: foot.x + c * 2.4, y: foot.y + TWISTER.tall * rng.range(0.9, 1.04), z: foot.z + n * 2.4, vx: c * 1.5 - n * 5, vy: 1.6, vz: n * 1.5 + c * 5, size: 0.8, endSize: rng.range(1.2, 2.1), life: rng.range(0.8, 1.3), heat: rng.range(1, 1.45) }));
      }
    }
    burn.grow = ramp(t, up, gone); burn.glow = 0.95 * ramp(t, up, 1) * (1 - ramp(t, gone, a.end - 0.6)); burn.fade = 1 - ramp(t, a.end - 1.3, a.end);
    smoke.flash.set(foot.x, foot.y + TWISTER.tall * (t < up + 0.5 ? 0.1 : 0.8), foot.z, 1.5 * core.grow * core.fade);
    glow.position.copy(foot).setY(foot.y + 3.2); glow.intensity = 190 * core.grow * core.fade * (0.8 + 0.2 * Math.sin(t * 23) * Math.sin(t * 37));
  };
};
