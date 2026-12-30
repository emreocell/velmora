/** Öğle Güneşi: gökte tutulma halkası açılır, dev güneş yanar ve hedefin üstüne iner; yarısı yere gömülür, içi boşalır, sonra batan güneş gibi toprağa çekilir. */
import * as THREE from 'three';
import { brushSpec } from '../../../../fx/arcane/brush';
import { tongueSpec } from '../../../../fx/tongues';
import type { Stage } from '../../../act';
import { MOTE, TAU, debris, motes, part, ramp, shock, tongues } from '../../../kit';
import { brushes, groundPaint } from '../../arcane-kit';
import { loose } from '../loose';
import { SUN_RADIUS, sunCore, sunCorona } from '../sun';

/** Doğduğu yer: hedefin ardında ve üstünde, m */
const NOON = { beyond: 17, high: 8.6 } as const;
/** Tutulma tamamlanır, güneş yanar, düşmeye başlar; sn */
const RING = 0.45;
const LIT = 0.95;
const FALLS = 1.12;
/** Vuruştan sonra: içinin boşalması, batmaya başlaması, batışın süresi */
const OPENS = 0.3;
const SETS = 1.15;
const SINKS = 1.9;
const REST = 0.6;
const CHAR = 9.5;
const ARCHES = 9;
const ARCH = brushSpec({ fray: 0.7 });
const LICK = tongueSpec({ drag: 2.6 });
const ROCK = new THREE.Color('#5b4038');
const p = new THREE.Vector3();
const q = new THREE.Vector3();

export const highNoon: Stage = (a) => {
  const sun = a.take('sun-core', sunCore), rays = a.take('sun-corona', sunCorona), ink = brushes(a, 'fire'), flames = tongues(a), dust = motes(a), rocks = debris(a), wave = shock(a, 15, '#ffb45c', '#8a5a46'), burn = groundPaint(a, 'char', CHAR), glow = a.lamp('#ffa04a'), low = a.lamp('#ff7a30'), release = loose(a, 'staff-fire', 2);
  const { rng } = a, hit = a.num.impactAt, hub = a.target, noon = new THREE.Vector3(), at = new THREE.Vector3(); hub.y = a.ground(hub.x, hub.z); const rise = (): void => { noon.copy(hub).addScaledVector(a.dir, NOON.beyond).y += NOON.high; }; rise(); a.end = 6.4; a.hunt(); let grain = 0, lick = 0;
  const around = (r: number, out: THREE.Vector3): number => { const s = rng.range(0, TAU); out.set(hub.x + Math.cos(s) * r, 0, hub.z + Math.sin(s) * r); out.y = a.ground(out.x, out.z); return s; };
  /** Yüzeyden kalkıp geri inen ateş kemeri */
  const arch = (s: number, wide: number, high: number, delay: number, heat: number): void => {
    q.set(Math.cos(s), 0, Math.sin(s)); const r = SUN_RADIUS * 0.86; ARCH.a.copy(hub).addScaledVector(q, r); ARCH.d.copy(hub).addScaledVector(q.set(Math.cos(s + wide), 0, Math.sin(s + wide)), r); ARCH.b.copy(ARCH.a).sub(hub).multiplyScalar(1.7).add(hub).setY(hub.y + high); ARCH.c.copy(ARCH.d).sub(hub).multiplyScalar(1.7).add(hub).setY(hub.y + high * rng.range(0.7, 1.1)); ARCH.a.y = a.ground(ARCH.a.x, ARCH.a.z) + 0.2; ARCH.d.y = a.ground(ARCH.d.x, ARCH.d.z) + 0.2;
    ink.add(Object.assign(ARCH, { width: rng.range(0.2, 0.6), delay, draw: 0.35, hold: 0.12, fade: 0.5, heat }));
  };
  a.at(0, () => {
    a.sound('staff_fire_cast'); a.ctx.atmosphere.impulse(hub.x, hub.z, 12, -0.8, 0.9);
    for (let i = 0; i < a.count(70); i++) { around(rng.range(2, 11), p); MOTE.ember.size = rng.range(0.05, 0.12); dust.fling(MOTE.ember, p.x, p.y + 0.2, p.z, (noon.x - p.x) * 0.35, rng.range(4, 9), (noon.z - p.z) * 0.35, rng.range(0.8, 1.5), rng.range(0, 0.9)); } // yerden güneşe çekilen korlar
  });
  a.at(FALLS, () => {
    a.ctx.audio.duck(0.5, 0.35); a.ctx.atmosphere.impulse(hub.x, hub.z, 14, -1.3, hit - FALLS);
    for (let i = 0; i < a.count(14); i++) { const s = rng.range(0, TAU), w = rng.range(0.5, 1) * SUN_RADIUS; p.set(0, 0, 0).addScaledVector(a.right, Math.cos(s) * w).y = Math.sin(s) * w; ARCH.a.copy(noon).add(p); ARCH.d.copy(hub).addScaledVector(p, 0.9); ARCH.b.lerpVectors(ARCH.a, ARCH.d, 0.4).y += 2.5; ARCH.c.lerpVectors(ARCH.a, ARCH.d, 0.8).y += 1.5; ink.add(Object.assign(ARCH, { width: rng.range(0.2, 0.8), delay: rng.range(0.02, 0.12), draw: hit - FALLS - 0.06, hold: 0, fade: rng.range(0.25, 0.5), heat: rng.range(0.7, 1) })); }
  });
  a.at(hit, () => {
    burn.place(a.ctx.terrain, hub.x, hub.z, a.cast.seed); wave.place(a.ctx.terrain, hub, a.cast.seed); a.sound('staff_fire_hit', hub); a.sound('staff_fire_hit', hub, 0.6, 0.12, 0.55); a.ctx.cameraFx.shake(0.75, 0.8); a.ctx.cameraFx.punch(6, 0.4); a.ctx.atmosphere.impulse(hub.x, hub.z, 22, 2.4, 1.2);
    a.impact(hub, { kind: 'scorch', x: hub.x, z: hub.z, radius: CHAR * 0.8, strength: 1 }, { kind: 'crater', x: hub.x, z: hub.z, radius: 4, strength: 0.8 }); a.blast(hub);
    for (let i = 0; i < ARCHES; i++) arch((i / ARCHES) * TAU + rng.range(-0.2, 0.2), rng.range(0.5, 1.1) * (i % 2 ? -1 : 1), rng.range(4, 10), rng.range(0, 0.25), rng.range(0.9, 1.15));
    for (let i = 0; i < a.count(110); i++) { // değdiği çemberden dışa yatan alev; göze bakan yan boştur
      const s = around(SUN_RADIUS * rng.range(0.85, 1.05), p), v = rng.range(7, 17), front = Math.max(0, -(Math.cos(s) * a.dir.x + Math.sin(s) * a.dir.z)); if (front > 0.35) continue; q.set(Math.cos(s), rng.range(0.1, 0.8), Math.sin(s)).normalize();
      flames.add(Object.assign(LICK, { x: p.x, y: p.y + 0.1, z: p.z, vx: q.x * v, vy: q.y * v * 0.5, vz: q.z * v, dx: q.x, dy: q.y, dz: q.z, length: rng.range(1.2, 3), width: rng.range(0.14, 0.38), delay: rng.range(0, 0.1), life: rng.range(0.35, 0.8), curl: rng.range(-1.1, 1.1), heat: rng.range(0.7, 1.1) }));
    }
    for (let i = 0; i < a.count(170); i++) { const s = around(SUN_RADIUS * rng.range(0.6, 1), p), v = rng.range(4, 16), m = i % 4 ? MOTE.ember : MOTE.ash; MOTE.ember.size = rng.range(0.06, 0.18); m.roll = s; dust.fling(m, p.x, p.y + rng.range(0.2, 3), p.z, Math.cos(s) * v, rng.range(3, 14), Math.sin(s) * v, rng.range(1.2, 3.6), rng.range(0, 0.4)); }
    for (let i = 0; i < a.count(40); i++) { const s = around(SUN_RADIUS, p), v = rng.range(8, 17); MOTE.dust.roll = s; dust.fling(MOTE.dust, p.x, p.y + 0.35, p.z, Math.cos(s) * v, rng.range(0.4, 1.8), Math.sin(s) * v, rng.range(0.7, 1.5), rng.range(0, 0.12)); }
    for (let i = 0; i < a.count(30); i++) { const s = around(SUN_RADIUS * 0.8, p), v = rng.range(4, 11); rocks.throw(a.ctx.terrain, p.x, p.y + 0.3, p.z, Math.cos(s) * v, rng.range(5, 12), Math.sin(s) * v, rng.range(0.05, 0.18), ROCK, rng); }
  });
  a.at(hit + 0.55, () => { for (let i = 0; i < a.count(8); i++) arch(rng.range(0, TAU), rng.range(0.4, 0.9), rng.range(3, 7), rng.range(0, 0.9), rng.range(0.75, 1)); });
  a.at(hit + SETS + SINKS * 0.7, () => { // battığı yerden kalkan duman ve kor
    for (let i = 0; i < a.count(34); i++) { around(rng.range(0.5, 6.5), p); MOTE.smoke.alpha = 0.26; MOTE.smoke.roll = i; MOTE.smoke.size = rng.range(0.6, 1.2); MOTE.smoke.endSize = rng.range(2.4, 4); dust.fling(MOTE.smoke, p.x, p.y + 0.5, p.z, rng.range(-0.4, 0.4), rng.range(0.9, 2.4), rng.range(-0.4, 0.4), rng.range(1.2, 2.2), rng.range(0, 0.8)); }
    for (let i = 0; i < a.count(60); i++) { around(rng.range(0, 6.5), p); MOTE.ember.size = rng.range(0.05, 0.13); dust.fling(MOTE.ember, p.x, p.y + 0.2, p.z, rng.range(-0.6, 0.6), rng.range(1, 4), rng.range(-0.6, 0.6), rng.range(1.2, 2.4), rng.range(0, 0.5)); }
  });
  return (t, dt) => {
    release(t, dt); rise(); const age = t - hit, fall = part(t, FALLS, hit), set = part(t, hit + SETS, hit + SETS + SINKS), eased = set * set * (3 - 2 * set), cam = a.ctx.camera;
    at.lerpVectors(noon, hub, fall * fall * (1.4 - 0.4 * fall)); if (age >= 0) at.y = hub.y + REST * Math.exp(-age * 5) - eased * SUN_RADIUS * 1.08; const size = (0.86 + 0.14 * fall) * (1 + 0.06 * Math.exp(-Math.max(0, age) * 6) * (age > 0 ? 1 : 0));
    for (const f of [sun, rays]) { f.object.position.copy(at); f.object.quaternion.copy(cam.quaternion); f.object.scale.setScalar(size); }
    sun.grow = Math.max(0.05 * ramp(t, 0.02, 0.2), part(t, RING, LIT)); sun.phase = ramp(t, hit - 0.05, hit + OPENS); sun.power = ramp(t, 0.02, 0.3) * (1 - ramp(set, 0.86, 1)); sun.flash = age < 0 ? 0 : Math.exp(-age * 5) - 1.3 * eased;
    rays.grow = 0.35 * ramp(t, 0.1, RING) + 0.65 * ramp(t, RING, LIT + 0.1) + (age > 0 ? 0.3 * Math.exp(-age * 4) - 0.6 * eased : 0); rays.power = ramp(t, 0.1, 0.35) * (1 - ramp(set, 0.7, 0.95)); rays.flash = -0.9 * eased;
    wave.update(age); burn.grow = age < 0 ? 0 : 1 - Math.exp(-age * 7); burn.glow = age < 0 ? 0 : 1.1 * Math.exp(-age * 0.45); burn.fade = 1 - ramp(t, 5.2, a.end);
    if (age > 0 && set < 0.9) for (lick += dt * 90 * a.rate; lick >= 1; lick--) { // toprağa değdiği çember yanar
      const r = Math.sqrt(Math.max(0, SUN_RADIUS ** 2 - (hub.y - at.y) ** 2)), s = around(r, p); q.set(Math.cos(s) * 0.35, 1, Math.sin(s) * 0.35).normalize(); const v = rng.range(1, 3.5); flames.add(Object.assign(LICK, { x: p.x, y: p.y, z: p.z, vx: q.x * v, vy: q.y * v, vz: q.z * v, dx: q.x, dy: q.y, dz: q.z, length: rng.range(0.6, 1.7), width: rng.range(0.16, 0.42), delay: 0, life: rng.range(0.35, 0.75), curl: rng.range(-1, 1), heat: rng.range(0.7, 1.05) }));
    }
    if (t > RING && set < 0.8) for (grain += dt * 50 * a.rate; grain >= 1; grain--) { const s = rng.range(0, TAU), r = SUN_RADIUS * rng.range(0.8, 1.1); p.copy(at).addScaledVector(a.right, Math.cos(s) * r); p.y += Math.sin(s) * r; MOTE.ember.size = rng.range(0.06, 0.15); dust.fling(MOTE.ember, p.x, p.y, p.z, a.right.x * Math.cos(s) * 3, Math.sin(s) * 3 + 1, a.right.z * Math.cos(s) * 3, rng.range(0.6, 1.6), 0); }
    a.dim(0.62 * ramp(t, 0, RING) * (1 - 0.45 * ramp(t, RING, LIT)) * (1 - ramp(t, hit + SETS, hit + SETS + SINKS)));
    glow.position.copy(at).y = Math.max(at.y, hub.y + 3.5); glow.intensity = sun.grow * (150 + (age > 0 ? 200 * Math.exp(-age * 2.6) : 0)) * (1 - eased); // ışık boşalan güneşin içindedir, kahramana uzak kalır
    low.position.copy(hub).y += 1.6; low.intensity = age < 0 ? 0 : 60 * Math.exp(-age * 0.5) * (1 - eased);
  };
};
