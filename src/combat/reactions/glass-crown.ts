/** Eriyik cam: şimşek toprağı kaynatır; toprak süt damlası gibi sıçrar ve sıçradığı anda isli mor cama donar. */
import * as THREE from 'three';
import type { TreeStyle } from '../../fx/bolt/path';
import type { Stage } from '../act';
import { MOTE, TAU, bolt, debris, motes, part, ramp } from '../kit';
import { GOLDEN, UP, brushes, groundPaint, orbitStroke, petals, plume, whorl } from '../spells/arcane-kit';

const FUSE: TreeStyle = { width: 0.16, rough: 0.06, strands: 2, branches: [4, 1, 0], reach: 0.24, lean: -0.4 };
const FUSE_TALL = 13;
const BOLT_FRAME = 0.018;
const SLAG = new THREE.Color('#2b2030');
/** Camın içinden geçen artçı çakmalar */
const BEATS = [0.9, 1.8, 2.7] as const;
const p = new THREE.Vector3();
const lash = new THREE.Vector3();

export const meltedGlass: Stage = (a) => {
  const glass = petals(a, 'glass'), fire = brushes(a, 'fire'), storm = brushes(a, 'storm'), pool = groundPaint(a, 'char', 6), flash = bolt(a, 'fuse', { core: '#fff6e4', sky: '#ff8a4a', ground: '#a06cff', haloWidth: 8, haloPower: 0.5 }), dust = motes(a), rocks = debris(a), glow = a.lamp('#ff8a42'), { rng, num } = a, hit = num.impactAt, hub = a.target.clone(); a.end = 6.5; let owed = 0;
  a.at(0, () => {
    a.sound('react_fire_storm', hub); pool.place(a.ctx.terrain, hub.x, hub.z, a.cast.seed);
    for (let i = 0; i < 7; i++) orbitStroke(fire, p.copy(hub).setY(hub.y + 0.3), (i / 7) * TAU, 0.08, 3.6, 0.5, 0, 1.4, 0.3, { width: 0.4, draw: 0.13, hold: 0.01, fade: 0.14, heat: 1 });
  });
  a.at(hit, () => {
    p.copy(hub).addScaledVector(a.right, rng.range(-3, 3)).setY(hub.y + FUSE_TALL); flash.strike(p, hub, FUSE, rng);
    whorl(a, glass, hub, 11, 0.1, 2, { length: 4.1, width: 1.35, lean: 0.75, bend: -0.55, tip: 0.95, cup: 0.6, grow: 0.16, stay: 4.3, fade: 0.8 }, 0.26, 0.35);
    whorl(a, glass, hub, 6, 0.5, 0.7, { length: 6, width: 1.3, lean: 0.3, bend: -0.1, tip: 0.7, cup: 0.6, delay: 0.03, grow: 0.18, stay: 4.1, fade: 0.8 }, 0.22);
    whorl(a, glass, hub, 15, 0.8, 2.9, { length: 1.3, width: 0.5, lean: 0.95, bend: -0.5, tip: 0.6, cup: 0.5, delay: 0.05, grow: 0.14, stay: 4.5, fade: 0.8 }, 0.4);
    for (let i = 0; i < 13; i++) plume(a, fire, hub.x + Math.cos(i * GOLDEN) * 1.4, hub.y + 0.2, hub.z + Math.sin(i * GOLDEN) * 1.4, rng.range(4, 8), rng.range(1, 2.6), { width: rng.range(0.5, 1.1), delay: rng.range(0, 0.06), draw: 0.16, hold: 0.06, fade: 0.4, heat: rng.range(0.7, 1.15), lift: 0.8 });
    for (let i = 0; i < 6; i++) orbitStroke(i % 2 ? storm : fire, p.copy(hub).setY(hub.y + 0.4 + i * 0.3), rng.range(0, TAU), rng.range(-0.2, 0.2), 1.2, rng.range(4, 5.6), 0, rng.range(1.3, 2.1), 0.5, { width: rng.range(0.5, 0.9), draw: 0.18, hold: 0.04, fade: 0.38 });
    for (let i = 0; i < a.count(90); i++) { const s = rng.range(0, TAU), v = rng.range(2, 8); MOTE.ember.size = rng.range(0.06, 0.15); dust.fling(MOTE.ember, hub.x, hub.y + 0.3, hub.z, Math.cos(s) * v, rng.range(3, 10), Math.sin(s) * v, rng.range(0.6, 1.8)); }
    for (let i = 0; i < a.count(18); i++) { const s = rng.range(0, TAU), v = rng.range(3, 7); rocks.throw(a.ctx.terrain, hub.x, hub.y + 0.3, hub.z, Math.cos(s) * v, rng.range(4, 8), Math.sin(s) * v, rng.range(0.07, 0.2), SLAG, rng); }
    a.ctx.cameraFx.shake(0.55, 0.4); a.ctx.cameraFx.punch(4, 0.25); a.ctx.atmosphere.flash = Math.max(a.ctx.atmosphere.flash, 0.35); a.ctx.atmosphere.impulse(hub.x, hub.z, 11, 1.8, 0.7);
    a.impact(hub, { kind: 'glass', x: hub.x, z: hub.z, radius: 2.6, strength: 1 }, { kind: 'scorch', x: hub.x, z: hub.z, radius: 4.2, strength: 0.8 }); a.blast(hub, num.radius, 0.7);
  });
  for (const beat of BEATS) a.at(hit + beat, () => { // üstünde durulmaz: tutsak şimşek camı yeniden yakar
    a.blast(hub, num.radius * 0.7, 0.1, 0);
    for (let i = 0; i < 5; i++) { const s = beat * 7 + (i / 5) * TAU; plume(a, fire, hub.x + Math.cos(s) * 2.1, hub.y + 0.1, hub.z + Math.sin(s) * 2.1, rng.range(1.4, 2.6), 0.5, { width: rng.range(0.3, 0.55), draw: 0.16, hold: 0.04, fade: 0.35, heat: 0.95 }); }
    for (let i = 0; i < a.count(26); i++) { const s = rng.range(0, TAU), v = rng.range(1, 5); MOTE.spark.size = rng.range(0.04, 0.09); dust.fling(MOTE.spark, hub.x + Math.cos(s) * 1.6, hub.y + rng.range(0.5, 3), hub.z + Math.sin(s) * 1.6, Math.cos(s) * v, rng.range(1, 6), Math.sin(s) * v, rng.range(0.3, 0.7)); }
  });
  return (t, dt) => {
    const age = t - hit; flash.set(age < 0 ? 0 : age < BOLT_FRAME ? 1.7 : age < BOLT_FRAME * 3 ? 0.4 : 0, age < BOLT_FRAME ? 1 : 0.5);
    let pulse = 0; for (const beat of BEATS) if (age >= beat) pulse = Math.exp(-(age - beat) * 5); glass.flash = age < 0 ? 0 : Math.exp(-age * 7) + pulse;
    pool.grow = age < 0 ? 0 : 1 - Math.exp(-age * 9); pool.glow = age < 0 ? 0 : 1.05 * (1 - ramp(age, 0.6, 4.2)); pool.fade = 1 - ramp(t, a.end - 1.2, a.end);
    if (age > 0.1 && age < 2.4) for (owed += dt * 16 * a.rate * (1 - part(age, 0.6, 2.4)); owed >= 1; owed--) { // camın kenarında kalan küçük alevler
      const s = rng.range(0, TAU), r = rng.range(1.4, 3.6); lash.set(hub.x + Math.cos(s) * r, 0, hub.z + Math.sin(s) * r); lash.y = a.ground(lash.x, lash.z); plume(a, fire, lash.x, lash.y, lash.z, rng.range(0.7, 1.7), 0.3, { width: rng.range(0.2, 0.42), draw: 0.18, hold: 0.05, fade: 0.3, heat: 0.85 }); dust.fling(MOTE.ember, lash.x, lash.y + 0.3, lash.z, 0, rng.range(1, 3), 0, rng.range(0.8, 1.6));
    }
    glow.position.copy(hub).addScaledVector(UP, 2); glow.intensity = age < 0 ? 0 : 320 * Math.exp(-age * 9) + 46 * pool.glow + 90 * pulse;
  };
};
