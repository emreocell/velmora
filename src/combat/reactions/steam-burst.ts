/** Buhar patlaması: buz ve ateş aynı kökten açar, birbirini yer; yerinde kabaran ak bulut sütunu, sonra yatık sis kalır. */
import * as THREE from 'three';
import { billowSpec } from '../../fx/arcane/billow';
import { brushSpec } from '../../fx/arcane/brush';
import { CELL } from '../../fx/particles/atlas';
import { particleSpec } from '../../fx/particles/particles';
import type { Stage } from '../act';
import { MOTE, TAU, motes, ramp } from '../kit';
import { GOLDEN, billows, brushes, groundPaint, orbitStroke, petals, whorl } from '../spells/arcane-kit';

const COLUMN = 26;
const CROWN = 20;
const SKIRT = 24;
const JETS = 12;
const HOOPS = 6;
const PUFF = billowSpec({});
const JET = brushSpec({ fray: 0.9 });
const SHADE = new THREE.Color('#cdb9dc');
const VEIL = particleSpec({ cell: CELL.wisp, color: SHADE, drag: 1.5, gravity: -0.15, drift: 0.5, alpha: 0.3, stretch: 0.03 });
const p = new THREE.Vector3();

export const steamBurst: Stage = (a) => {
  const cloud = billows(a, 'steam'), steam = brushes(a, 'steam'), fire = brushes(a, 'fire'), frost = brushes(a, 'ice'), flame = petals(a, 'fire'), ice = petals(a, 'ice'), dust = motes(a), pool = groundPaint(a, 'lake', 6), glow = a.lamp('#ffb27a'), { rng, num } = a, hit = num.impactAt, hub = a.target.clone(); a.end = 6;
  /** `s` yönünde, `out` uzağa ve `up` yukarı fırlayan topak. */
  const puff = (s: number, from: number, out: number, up: number, size: number, life: number, delay: number, heat: number): void => {
    const c = Math.cos(s), n = Math.sin(s); cloud.add(Object.assign(PUFF, { x: hub.x + c * from, y: hub.y + 0.4, z: hub.z + n * from, vx: c * out, vy: up, vz: n * out, size: size * 0.35, endSize: size, life, delay, heat, drag: 2.6, rise: rng.range(0.3, 0.8), stretch: rng.range(0.95, 1.2) }));
  };
  a.at(0, () => { // hazırlık: iki renk aynı noktaya sarılır
    a.sound('react_fire_frost', hub); pool.place(a.ctx.terrain, hub.x, hub.z, a.cast.seed); cloud.flash.set(hub.x, hub.y + 1.2, hub.z, 0);
    for (let i = 0; i < 6; i++) orbitStroke(i % 2 ? fire : frost, p.copy(hub).setY(hub.y + 0.35), (i / 6) * TAU, 0.1, 3.4, 0.4, 0, 1.6, 0.5, { width: 0.4, draw: 0.12, hold: 0.01, fade: 0.14 });
  });
  a.at(hit, () => {
    whorl(a, ice, hub, 7, 0.2, 0.5, { length: 3.8, width: 1.05, lean: 0.75, bend: 0.5, tip: -0.7, grow: 0.12, stay: 0.26, fade: 0.5, heat: 0.95 });
    whorl(a, flame, hub, 7, 0.65, 0.3, { length: 4, width: 1.15, lean: 0.35, bend: 0.7, tip: -0.9, grow: 0.13, stay: 0.14, fade: 0.36, heat: 1.05 });
    const column = a.count(COLUMN), skirt = a.count(SKIRT);
    for (let i = 0; i < column; i++) { const k = i / column; puff(i * GOLDEN, 0.3, rng.range(0.8, 2.6) * (0.4 + k + 2.4 * ramp(k, 0.6, 1)), 3 + k * 20, 1.1 + k * 1.7, rng.range(1.2, 1.7) + k * 0.7, 0.07 + rng.range(0, 0.07), rng.range(0.8, 1) + k * 0.3); }
    for (let i = 0; i < a.count(CROWN); i++) puff(i * GOLDEN, 0.5, rng.range(5, 9.5), rng.range(4, 9.5), rng.range(0.9, 1.6), rng.range(1, 1.7), 0.08 + rng.range(0, 0.1), rng.range(0.85, 1.15));
    for (let i = 0; i < skirt; i++) puff((i / skirt) * TAU + rng.range(-0.1, 0.1), 1.1, rng.range(9, 14), rng.range(0, 1.4), rng.range(0.7, 1.25), rng.range(0.9, 1.6), 0.04 + rng.range(0, 0.06), rng.range(0.65, 0.95));
    for (let i = 0; i < JETS; i++) { // topakların arasından fışkıran ince kollar
      const s = i * GOLDEN + 0.4, c = Math.cos(s), n = Math.sin(s), out = rng.range(2.5, 5.2), high = rng.range(2.5, 6.5); JET.a.set(hub.x + c, hub.y + 0.4, hub.z + n); JET.b.set(hub.x + c * out * 0.4, hub.y + high * 0.75, hub.z + n * out * 0.4); JET.c.set(hub.x + c * out * 0.8, hub.y + high * 1.15, hub.z + n * out * 0.8); JET.d.set(hub.x + c * out * 1.2, hub.y + high * 0.85, hub.z + n * out * 1.2);
      steam.add(Object.assign(JET, { width: rng.range(0.4, 0.8), delay: rng.range(0, 0.08), draw: rng.range(0.22, 0.34), hold: 0.04, fade: rng.range(0.4, 0.7), heat: 1.05, lift: 0.4 }));
    }
    for (let i = 0; i < HOOPS; i++) orbitStroke(i % 2 ? fire : frost, p.copy(hub).setY(hub.y + 0.4 + i * 0.35), rng.range(0, TAU), rng.range(-0.25, 0.25), 1, rng.range(3.4, 5), 0, rng.range(1.4, 2.2), 0.6, { width: rng.range(0.4, 0.8), draw: 0.16, hold: 0.04, fade: 0.3 });
    for (let i = 0; i < a.count(80); i++) { const s = rng.range(0, TAU), v = rng.range(3, 9); MOTE.chip.roll = s; MOTE.chip.size = rng.range(0.1, 0.3); dust.fling(i % 3 ? MOTE.ember : MOTE.chip, hub.x, hub.y + 0.4, hub.z, Math.cos(s) * v, rng.range(4, 11), Math.sin(s) * v, rng.range(0.7, 1.8)); }
    a.ctx.cameraFx.shake(0.5, 0.45); a.ctx.cameraFx.punch(4, 0.3); a.ctx.atmosphere.impulse(hub.x, hub.z, 16, 2.4, 0.9); a.impact(hub, { kind: 'wet', x: hub.x, z: hub.z, radius: num.radius, strength: 0.9 }); a.blast(hub);
  });
  a.at(hit + 0.9, () => { // sis: alçak, yatık, ağır; yavaşça sürünür
    for (let i = 0; i < a.count(60); i++) { const s = rng.range(0, TAU), r = num.radius * 1.15 * Math.sqrt(rng.next()), x = hub.x + Math.cos(s) * r, z = hub.z + Math.sin(s) * r; VEIL.size = rng.range(1, 1.7); VEIL.endSize = VEIL.size * 2.6; VEIL.roll = s; dust.fling(VEIL, x, a.ground(x, z) + rng.range(0.2, 0.7), z, Math.cos(s) * 0.9 + 0.3, 0, Math.sin(s) * 0.9, rng.range(2.2, 3.8), rng.range(0, 0.7)); }
    for (let i = 0; i < a.count(14); i++) { const s = i * GOLDEN, r = rng.range(1, 4.6); Object.assign(PUFF, { x: hub.x + Math.cos(s) * r, y: hub.y + rng.range(0.1, 0.5), z: hub.z + Math.sin(s) * r, vx: Math.cos(s) + 0.4, vy: 0.2, vz: Math.sin(s), size: 0.25, endSize: rng.range(0.5, 1), delay: rng.range(0, 1.4), life: rng.range(1.1, 2), heat: rng.range(1, 1.3), drag: 1.2, rise: rng.range(0.25, 0.6), stretch: rng.range(1.4, 1.9) }); cloud.add(PUFF); }
  });
  return (t) => {
    const age = t - hit; pool.grow = age < 0 ? 0 : 1 - Math.exp(-age * 6); pool.glow = 0.4 * Math.exp(-Math.max(0, age) * 2); pool.fade = 1 - ramp(t, 1.2, 3.6); cloud.flash.w = age < 0 ? 0 : 5.5 * Math.exp(-age * 2.8);
    glow.position.copy(hub).setY(hub.y + 2.2); glow.intensity = age < 0 ? 0 : 240 * Math.exp(-age * 5);
  };
};
