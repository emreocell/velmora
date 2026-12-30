/** Gök Düşer (asa): gece bir noktadan yayılır, halkalar çizilir, göz açılır; yıldızlar iner, sonra bütün ışık tek huzmede dökülür. */
import * as THREE from 'three';
import { glintSpec } from '../../../fx/brush/glints';
import { LightFall } from '../../../fx/brush/light-fall';
import { GOLD_NIGHT, Night } from '../../../fx/brush/night';
import { sashSpec } from '../../../fx/brush/sash';
import { spell, type Stage } from '../../act';
import { SEALS } from '../../balance';
import { MOTE, TAU, debris, motes, part, ramp } from '../../kit';
import { airAround, amber, burst, glints, golden, groundPaint } from '../brushes';
import { skyEye } from './sky-eye';

const DRAWS = 0.35;
const OPENS = 1.95;
/** Yıldızların inme anları, ilkinden sonra sn: üçlü, ikili, hızlanan yağmur */
const RHYTHM = [0, 0.3, 0.42, 0.8, 0.92, 1.18, 1.3, 1.4, 1.5, 1.6, 1.68, 1.76] as const;
/** Göz bütün ışığını en son döker */
const POUR = 2.35;
const FALL = 0.34;
const CASTER_CLEAR = 8;
const SMALL_RADIUS = 5;
const SMALL_SHARE = 0.1;
const POUR_SHARE = 0.55;
const POUR_SECONDS = 1.5;
/** Sesin ilk çarpması dosyanın bu anında */
const SOUND_LEAD = 1.35;
const EARTH = new THREE.Color('#6b5236');
const CLOUD_GOLD = new THREE.Color(3.2, 1.9, 0.75);
const CLOUD_DUSK = new THREE.Color(0.62, 0.42, 0.62);
const LIGHT = new THREE.Color(0.62, 0.5, 0.78);

const GATHER = sashSpec({ face: -0.5, draw: 0.34, hold: 0.1, fade: 0.5, dry: 0.25, heat: 0.9, wobble: 0.08 });
const LANCE = sashSpec({ draw: FALL, hold: 0.02, fade: 0.3, dry: 0.2, heat: 1.3, flow: 0 });
const COIL = sashSpec({ face: -0.6, flow: 1, dry: 0.28, heat: 0.9, wrap: true, wobble: 0.15 });
const DRIFT = sashSpec({ flow: 1, hold: -0.1, dry: 0.45, heat: 0.8, wobble: 0.15 });
const SPARK = glintSpec({ ease: 0.25 });
const p = [0, 1, 2, 3].map(() => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];

const skyGaze: Stage = (a) => {
  const night = a.take('night-gold', () => new Night(GOLD_NIGHT)), fall = a.take('light-fall', () => new LightFall('#ffb53a', '#fff0c4', 1.5)), gold = golden(a, 'near', 170), lick = amber(a), stars = glints(a), dust = motes(a), rocks = debris(a), halo = groundPaint(a, 'halo', 12, '#ffbe4a', 1.5), glow = a.lamp('#ffc868'), { rng, ctx } = a, first = a.num.impactAt, last = first + POUR; a.end = 10;
  const hub = a.target.clone(), tip = new THREE.Vector3(), lit = new THREE.Vector3(), axisX = new THREE.Vector3(), axisY = new THREE.Vector3(), beam = new THREE.Vector3(); let heat = 0, spill = 0;
  hub.y = a.ground(hub.x, hub.z); a.spot(0.9, 0.45, tip).y = a.origin.y + 2.05; lit.copy(tip);
  const eye = skyEye(a, hub); beam.subVectors(eye.center, hub).normalize(); axisX.copy(a.right); axisY.crossVectors(beam, axisX);
  const spots = RHYTHM.map((_, i) => { const s = i * 2.39996 + 0.7, r = 4 + 13 * Math.sqrt((i + 0.4) / RHYTHM.length), at = a.spot(Math.sin(s) * r, Math.cos(s) * r, new THREE.Vector3(), hub); return at.distanceTo(a.origin) < CASTER_CLEAR ? a.spot(Math.abs(Math.sin(s)) * r, Math.cos(s) * r, at, hub) : at; });
  const puffs = (n: number, at: THREE.Vector3, speed: readonly [number, number], size: readonly [number, number], lift: number): void => {
    const m = n < 20 ? MOTE.dust : MOTE.steam; m.alpha = n < 20 ? 0.6 : 0.7; m.drag = 1.9; m.gravity = -0.25;
    for (let i = 0; i < a.count(n); i++) { const s = rng.range(0, TAU), v = rng.range(...speed); m.roll = s; m.size = rng.range(...size); m.endSize = m.size * rng.range(2.2, 3.4); m.color.lerpColors(CLOUD_DUSK, CLOUD_GOLD, rng.next()); dust.fling(m, at.x + Math.cos(s) * 1.4, at.y + 0.3, at.z + Math.sin(s) * 1.4, Math.cos(s) * v, rng.range(0.3, lift), Math.sin(s) * v, rng.range(1.2, 2.6), rng.range(0, 0.15)); }
  };
  const sparkle = (n: number, at: THREE.Vector3, wide: number, up: number): void => { for (let i = 0; i < a.count(n); i++) { const s = rng.range(0, TAU), r = wide * Math.sqrt(rng.next()); SPARK.at.set(at.x + Math.cos(s) * r, at.y + rng.range(0.2, 2.5), at.z + Math.sin(s) * r); SPARK.velocity.set(Math.cos(s) * rng.range(0, 1.5), rng.range(0.3, up), Math.sin(s) * rng.range(0, 1.5)); stars.add(Object.assign(SPARK, { size: rng.range(0.06, 0.24), tall: rng.range(1.2, 1.9), life: rng.range(0.6, 1.7), delay: rng.range(0, 0.5) })); } };
  const coil = (delay: number, high: number): void => { // huzmenin çevresine sarılan geniş kuşak
    COIL.center.copy(hub).addScaledVector(beam, high); COIL.x.copy(axisX); COIL.y.copy(axisY); const r = rng.range(2.2, 4.6);
    gold.add(Object.assign(COIL, { r0: r, r1: r * rng.range(0.75, 1.35), from: rng.range(0, TAU), sweep: rng.range(3, 5.4), rise: rng.range(2.5, 6.5), width: rng.range(0.4, 1.4), delay, draw: rng.range(0.45, 0.7), hold: -0.1, fade: rng.range(0.6, 0.9), spin: rng.range(1.6, 2.8), seed: rng.range(0, 9), tone: rng.next() * 0.8, wrap: high < 7 }));
  };
  a.at(0, () => {
    night.open(eye.axis, a.cast.seed); fall.place(eye.center, hub, eye.wide * 0.24, 4.4, a.cast.seed); halo.place(ctx.terrain, hub.x, hub.z, a.cast.seed); eye.draw(DRAWS, last + POUR_SECONDS - DRAWS - 1.4);
    a.sound('seal_chalk'); a.sound('storm_gather', hub, 0.5); a.sound('grand_staff', hub, 1, first - SOUND_LEAD); ctx.audio.duck(0.4, first); ctx.atmosphere.impulse(a.origin.x, a.origin.z, 16, -1.2, 1.4); ctx.cameraFx.punch(5, first);
    airAround(a, gold, 26, 3.4, 1.35);
    for (let i = 0; i < a.count(34); i++) { // başakların üstünden göze akan ışık
      const x = rng.range(-13, 13), z = rng.range(3, 24), l = rng.range(2.5, 6), sway = rng.range(-1, 1); a.spot(z, x, p[0]).y += 0.5; a.spot(z + l * 0.3, x * 0.95 + sway, p[1]).y += 0.9; a.spot(z + l * 0.7, x * 0.88 + sway, p[2]).y += 0.8; a.spot(z + l, x * 0.8, p[3]).y += rng.range(0.6, 2.4);
      gold.curve(Object.assign(DRIFT, { width: rng.range(0.07, 0.24), delay: rng.range(0.5, last), draw: rng.range(0.4, 0.7), fade: rng.range(0.4, 0.8), seed: rng.range(0, 9), tone: rng.next() }), p[0], p[1], p[2], p[3]);
    }
    for (let i = 0; i < a.count(16); i++) { GATHER.center.copy(tip); GATHER.center.y += rng.range(-0.25, 0.25); const r = rng.range(0.5, 1.5); gold.add(Object.assign(GATHER, { r0: r * 1.3, r1: r * 0.5, from: rng.range(0, TAU), sweep: rng.range(2.4, 4.4), rise: rng.range(0.1, 0.9), width: rng.range(0.05, 0.14), delay: rng.range(0, 2.6), spin: 2.6, seed: rng.range(0, 9), tone: rng.next() })); }
    for (let i = 0; i < 7; i++) { SPARK.at.copy(tip); stars.add(Object.assign(SPARK, { size: 0.45 + 0.2 * (i % 2), tall: 1.4, life: 1.1, delay: 0.1 + i * 0.7, roll: (i % 3) * 0.25 })); }
    for (let i = 0; i < a.count(50); i++) { const s = rng.range(0, TAU), r = rng.range(1.5, 9); MOTE.straw.roll = s; dust.fling(MOTE.straw, a.origin.x + Math.cos(s) * r, a.origin.y + 0.4, a.origin.z + Math.sin(s) * r, -Math.cos(s), rng.range(1, 3.6), -Math.sin(s), rng.range(1.4, 2.6), rng.range(0, 1.6)); }
  });
  a.at(OPENS, () => { a.sound('seal_close', hub); ctx.audio.duck(0.9, first - OPENS); ctx.atmosphere.flash = Math.max(ctx.atmosphere.flash, 0.18); ctx.cameraFx.shake(0.2, 0.4); });
  spots.forEach((at, i) => {
    a.at(first + RHYTHM[i]! - FALL, () => { // yıldız gözden kopup iner; üç vuruş aynı izde
      for (let k = 0; k < 3; k++) { p[0].copy(eye.center).addScaledVector(a.right, rng.range(-1, 1) * eye.wide * 0.3); p[3].copy(at); p[1].lerpVectors(p[0], at, 0.4).addScaledVector(a.right, (at.x - hub.x) * 0.5 + rng.range(-1, 1)); p[1].y += 6; p[2].lerpVectors(p[0], at, 0.82); p[2].y += 3; gold.curve(Object.assign(LANCE, { width: [0.6, 0.25, 0.16][k]!, delay: k * 0.03, seed: rng.range(0, 9), tone: k * 0.4 }), p[0], p[1], p[2], p[3]); }
    });
    a.at(first + RHYTHM[i]!, () => {
      if (i === 0) a.impact(at); a.mark({ kind: 'crater', x: at.x, z: at.z, radius: 1.5, strength: 0.6 }); lit.copy(at); heat = 1;
      a.sound('staff_hit', at, 0.7); ctx.cameraFx.shake(0.3, 0.22); ctx.atmosphere.impulse(at.x, at.z, 9, 1.7, 0.7); a.blast(at, SMALL_RADIUS, SMALL_SHARE);
      burst(a, lick, at, { n: 11, long: [1.2, 3.8], width: [0.12, 0.42], up: [0.15, 0.95], twist: 0.35, heat: 1.1 }); SPARK.at.copy(at).setY(at.y + 0.9); stars.add(Object.assign(SPARK, { size: 1.5, tall: 1.7, life: 0.4, ease: 0.4 })); puffs(7, at, [1, 5], [0.4, 0.8], 2); sparkle(8, at, 1.6, 3);
      for (let k = 0; k < a.count(6); k++) { const s = rng.range(0, TAU), v = rng.range(2, 6); rocks.throw(ctx.terrain, at.x, at.y + 0.3, at.z, Math.cos(s) * v, rng.range(4, 9), Math.sin(s) * v, rng.range(0.08, 0.24), EARTH, rng); }
    });
  });
  a.at(last - 0.3, () => { for (let i = 0; i < a.count(8); i++) coil(i * 0.04, rng.range(0, 14)); });
  a.at(last, () => {
    lit.copy(hub); heat = 3; a.sound('bolt_strike', hub, 0.7); a.sound('thunder_far', hub, 0.7, 0.2); a.sound('staff_fire_hit', hub, 0.8); ctx.cameraFx.shake(1, 0.9); ctx.cameraFx.punch(9, 0.5); ctx.atmosphere.impulse(hub.x, hub.z, 34, 3, 1.4); ctx.atmosphere.flash = Math.max(ctx.atmosphere.flash, 0.3);
    a.mark({ kind: 'crater', x: hub.x, z: hub.z, radius: 4.6, strength: 1 }); a.blast(hub, a.num.radius, POUR_SHARE);
    burst(a, lick, hub, { n: 46, long: [2.5, 9], width: [0.3, 1], up: [0.08, 0.8], twist: 0.45, heat: 1.1, fade: 0.65 }); puffs(70, hub, [5, 17], [0.9, 1.9], 3.5); sparkle(60, hub, 9, 7);
    for (let i = 0; i < a.count(34); i++) { const s = rng.range(0, TAU), v = rng.range(4, 12); rocks.throw(ctx.terrain, hub.x + Math.cos(s), hub.y + 0.4, hub.z + Math.sin(s), Math.cos(s) * v, rng.range(3, 9), Math.sin(s) * v, rng.range(0.08, 0.32), EARTH, rng); }
  });
  a.at(last + POUR_SECONDS, () => sparkle(90, hub, 16, 2.4));
  return (t, dt) => {
    const gone = ramp(t, last + POUR_SECONDS, last + POUR_SECONDS + 1.1), pour = part(t, last - 0.12, last) * (1 - ramp(t, last + POUR_SECONDS - 0.35, last + POUR_SECONDS + 0.2)), thread = 0.42 * ramp(t, first - 0.25, first) * (1 - ramp(t, last - 0.5, last - 0.3)), age = t - last;
    night.grow = 0.02 + ramp(t, 0.12, 1.25); night.fade = ramp(t, 0.1, 0.3) * (1 - ramp(t, last + 2.1, last + 3.9)); night.pulse = 0.9 * pour + 0.35 * heat * 0.4;
    eye.set(Math.max(0.03, ramp(t, OPENS, OPENS + 0.35) * (1 + 0.12 * pour) - ramp(t, last + POUR_SECONDS - 0.2, last + POUR_SECONDS + 0.35)), 1 - gone, pour + 0.3 * thread + 1.4 * Math.exp(-Math.abs(t - last) * 9));
    fall.power = thread + pour; fall.core = 0.12 + 0.75 * pour + 0.9 * Math.exp(-Math.max(0, age) * 6) * pour; fall.reach = t < last ? 1.2 * part(t, first - 0.3, first) : 1.2;
    if (pour > 0.3) for (spill += dt * 13 * a.rate; spill >= 1; spill--) { coil(0, rng.range(-0.5, 9)); burst(a, lick, hub, { n: 5, long: [1.6, 5], width: [0.2, 0.6], up: [0.1, 0.8], twist: 0.6 }); puffs(5, hub, [4, 11], [0.8, 1.6], 2.5); sparkle(5, hub, 5, 6); }
    halo.grow = 0.35 * ramp(t, OPENS, first) + 0.65 * ramp(t, last - 0.1, last + 0.35); halo.glow = 0.7 * ramp(t, OPENS, first) + 0.9 * pour; halo.fade = 1 - ramp(t, last + 2.4, a.end - 0.4);
    const world = ramp(t, 0.1, 1.1) * (1 - ramp(t, last + 2, last + 3.9)); a.dim(0.74 * world * (1 - 0.3 * pour)); a.tint(LIGHT, world);
    heat *= Math.exp(-dt * 6); const early = t < first - 0.02; glow.position.copy(early ? tip : lit); if (!early) glow.position.y += 2.5; glow.intensity = early ? 34 * ramp(t, 0, 0.6) : 170 * heat + 320 * pour;
  };
};
export const STAFF_SEAL = spell('staff-seal', SEALS['staff-seal'], { tr: 'Gök Düşer', en: 'Skyfall' }, skyGaze);
