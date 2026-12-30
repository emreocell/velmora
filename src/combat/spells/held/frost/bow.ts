/** Buzdan Çan: gökte oymalı dev bir çan donar, okla aynı anda hedefin üstüne iner; hedef içinde donuk kalır, çan üç kez çalar, her çalışta çatlar ve sonunda dağılır. */
import * as THREE from 'three';
import type { Body } from '../../../../core/combat';
import { brushSpec } from '../../../../fx/arcane/brush';
import { petalSpec } from '../../../../fx/arcane/petals';
import type { Stage } from '../../../act';
import { TAU, arrow, motes, part, ramp, shock } from '../../../kit';
import { UP, brushes, groundPaint, orbitStroke, petals, skate } from '../../arcane-kit';
import { across, aim } from '../../bow';
import { footOf, isGiant, shackle } from '../../frost/shackle';
import { BELL_HIGH, BELL_MOUTH, iceBell, tollRing } from '../bell';
import { Bergs, bergSpec } from '../bergs';
import { loose } from '../loose';
import { SNOW } from '../snow';

const ARROW_FLIES = 0.12;
const HOLD_SECONDS = 2.3;
/** Çanın donduğu yükseklik, m; düşmeye başladığı pay */
const HANGS = 4.2;
const DROPS = 0.62;
/** Ağzın yerden yüksekliği, m */
const GAP = 0.55;
/** Çalışlar arası, sn; salınım açısı */
const BEAT = 0.75;
const TOLLS = [0, 1, 2] as const;
const SWING = 0.13;
const LEAST = 0.55;
const MOST = 1.7;
/** Devde çan ayağın birine iner ve küçüktür: gövde ve yüz açık kalır */
const ON_GIANT = 0.62;
const MAN = 1.8;
const LAKE = 9;
const COLD = new THREE.Color('#a9c8ff');
const THREAD = brushSpec({ fray: 0.5 });
const SHARD = petalSpec({ cup: 0.3 });
const SPIKE = bergSpec({});
const p = new THREE.Vector3();
const q = new THREE.Vector3();
const swing = new THREE.Quaternion();

export const bellOfIce: Stage = (a) => {
  const shaft = arrow(a), bell = a.take('ice-bell', iceBell), rings = TOLLS.map((i) => a.take(`toll-${i}`, tollRing)), brush = brushes(a, 'ice'), scale = petals(a, 'ice'), ice = a.take('bergs', () => new Bergs(90)), dust = motes(a), lake = groundPaint(a, 'lake', LAKE), wave = shock(a, 13, '#8fd0ff', '#6f8fc0'), glow = a.lamp('#8fd0ff'), high = a.lamp('#bfe4ff'), release = loose(a, 'bow-frost', 2);
  const { rng } = a, hit = a.num.impactAt, breaks = hit + HOLD_SECONDS, shot = aim(a), base = shot.to.clone(), still = new THREE.Vector3(), side = new THREE.Vector3(), top = new THREE.Vector3(); across(shot.way, side, top); base.y = a.ground(base.x, base.z); a.end = 5.4; const giant = isGiant(shot.unit); if (giant) footOf(a, shot.unit!, a.origin, base); let frozen = false, fall = 0;
  /** Çan hedefin boyuna uyar, kahramana değmez */
  const size = THREE.MathUtils.clamp(Math.min(Math.hypot(base.x - a.origin.x, base.z - a.origin.z) - 1.3, BELL_MOUTH * Math.max(1, ((shot.unit?.height ?? MAN) / MAN) * 0.8)) / BELL_MOUTH, LEAST, giant ? ON_GIANT : MOST), crown = base.y + GAP + BELL_HIGH * size, mouth = BELL_MOUTH * size, facing = new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(a.dir.z, -a.dir.x));
  const onBell = (k: number, s: number, out: THREE.Vector3): THREE.Vector3 => out.set(base.x + Math.cos(s) * mouth * (0.45 + 0.5 * k * k * k), crown - k * BELL_HIGH * size, base.z + Math.sin(s) * mouth * (0.45 + 0.5 * k * k * k));
  const sway = (age: number): number => (age < 0 ? 0 : -SWING * (1 - Math.exp(-age * 6)) * Math.cos((Math.PI * age) / BEAT));
  a.at(0, () => {
    a.sound('bow_draw'); a.sound('bow_frost_cast', a.origin, 1, 0.1); shaft.tint('#a6dcff'); shaft.object.visible = true; lake.place(a.ctx.terrain, base.x, base.z, a.cast.seed); wave.place(a.ctx.terrain, base, a.cast.seed); a.ctx.atmosphere.impulse(a.origin.x, a.origin.z, 7, -0.9, 0.4);
    for (let i = 0; i < 9; i++) orbitStroke(brush, p.copy(base).setY(crown + HANGS - (i / 9) * BELL_HIGH * size), rng.range(0, TAU), rng.range(-0.12, 0.12), mouth * 1.7, mouth * (0.45 + 0.055 * i), 0, rng.range(2, 4), rng.range(-0.5, 0.3), { width: rng.range(0.12, 0.4), delay: i * 0.02, draw: 0.2, hold: 0.04, fade: 0.3, heat: 1 }); // soğuk, çanın biçimine sarılır
    for (let i = 0; i < 3; i++) { THREAD.d.copy(base).setY(crown + HANGS); THREAD.a.copy(THREAD.d).setY(crown + 15).addScaledVector(a.right, rng.range(-1, 1)); THREAD.b.lerpVectors(THREAD.a, THREAD.d, 0.33).addScaledVector(a.right, rng.range(-0.6, 0.6)); THREAD.c.lerpVectors(THREAD.a, THREAD.d, 0.66).addScaledVector(a.right, rng.range(-0.6, 0.6)); brush.add(Object.assign(THREAD, { width: i ? 0.12 : 0.36, delay: i * 0.03, draw: 0.16, hold: 0.1, fade: 0.4, heat: 1, lift: 0 })); }
  });
  a.at(hit - ARROW_FLIES, () => {
    a.ctx.audio.duck(0.85, 0.9); a.sound('bow_loose', a.origin, 0.6);
    for (let i = 0; i < 5; i++) { THREAD.a.copy(shot.from); THREAD.d.copy(shot.to); for (const [v, k] of [[THREAD.b, 0.33], [THREAD.c, 0.66]] as const) v.lerpVectors(shot.from, shot.to, k).addScaledVector(side, i ? rng.range(-0.4, 0.4) : 0).addScaledVector(top, i ? rng.range(-0.25, 0.3) : 0); brush.add(Object.assign(THREAD, { width: i ? 0.14 : 0.5, delay: i * 0.01, draw: ARROW_FLIES, hold: 0.12, fade: 0.5 + i * 0.08, heat: i ? 0.8 : 1.15, lift: 0 })); }
  });
  a.at(hit, () => {
    if (shot.unit) { still.copy(shot.unit.position); frozen = !(shot.unit as Body).steered; if (giant) shackle(a, scale, shot.unit, HOLD_SECONDS); } a.sound('bow_frost_hit', base); a.ctx.cameraFx.shake(0.4, 0.4); a.ctx.cameraFx.punch(4, 0.35); a.impact(base, { kind: 'frost', x: base.x, z: base.z, radius: 6, strength: 1 }); a.blast(base, a.num.radius, 0.7);
    for (let i = 0; i < 16; i++) { // çanın vurduğu çemberden dışa patlayan buz; göze bakan yan alçaktır
      const s = (i / 16) * TAU + rng.range(-0.12, 0.12), r = mouth * rng.range(1.12, 1.4), front = Math.max(0, -(Math.cos(s) * a.dir.x + Math.sin(s) * a.dir.z)), tall = rng.range(0.7, 1.7) * size * (1 - 0.6 * front); SPIKE.root.set(base.x + Math.cos(s) * r, 0, base.z + Math.sin(s) * r); if (Math.hypot(SPIKE.root.x - a.origin.x, SPIKE.root.z - a.origin.z) < 1.8) continue; SPIKE.root.y = a.ground(SPIKE.root.x, SPIKE.root.z) - 0.2; SPIKE.out.set(Math.cos(s), 0, Math.sin(s));
      ice.add(Object.assign(SPIKE, { high: tall, width: tall * rng.range(0.3, 0.5), depth: tall * 0.45, lean: rng.range(0.4, 0.8), peak: 1, delay: rng.range(0, 0.05), grow: 0.14, stay: HOLD_SECONDS + rng.range(-0.2, 0.3), fade: 0.6 }));
    }
    for (let i = 0; i < a.count(20); i++) { const s = rng.range(0, TAU), v = rng.range(6, 12); SNOW.mist.size = rng.range(0.5, 0.9); SNOW.mist.roll = s; dust.fling(SNOW.mist, base.x + Math.cos(s) * mouth, base.y + 0.4, base.z + Math.sin(s) * mouth, Math.cos(s) * v, rng.range(0.2, 1.2), Math.sin(s) * v, rng.range(0.7, 1.3), rng.range(0, 0.06)); }
  });
  TOLLS.forEach((i) => a.at(hit + i * BEAT, () => {
    const loud = 1 - i * 0.2; if (i) { a.sound('bow_frost_hit', base, 0.55 * loud, 0, 0.8 - i * 0.08); a.ctx.cameraFx.shake(0.16 * loud, 0.25); } a.ctx.atmosphere.impulse(base.x, base.z, 15, 1.9 * loud, 0.8);
    for (let j = 0; j < a.count(14); j++) { const s = rng.range(0, TAU), r = mouth * rng.range(1, 1.2); p.set(base.x + Math.cos(s) * r, 0, base.z + Math.sin(s) * r); q.set(base.x + Math.cos(s + 0.3) * r * 3, 0, base.z + Math.sin(s + 0.3) * r * 3); p.y = a.ground(p.x, p.z); q.y = a.ground(q.x, q.z); skate(a, brush, p, q, 0.12, rng.range(-0.6, 0.6), { width: rng.range(0.1, 0.35), delay: rng.range(0, 0.08), draw: 0.28, hold: 0.06, fade: 0.4, heat: 0.95 }); }
    for (let j = 0; j < a.count(60); j++) { const s = rng.range(0, TAU); onBell(rng.next(), s, p); const v = rng.range(2, 7) * loud; SNOW.flake.size = rng.range(0.03, 0.08); dust.fling(SNOW.flake, p.x, p.y, p.z, Math.cos(s) * v, rng.range(-1, 1.5), Math.sin(s) * v, rng.range(0.7, 1.7), 0); } // çınlama üstündeki kırağıyı silkeler
  }));
  a.at(breaks, () => {
    frozen = false; a.sound('sword_frost_hit', base, 1); a.sound('staff_frost_hit', base, 0.7, 0.04, 1.1); a.ctx.cameraFx.shake(0.45, 0.4); a.ctx.cameraFx.punch(4, 0.3); a.ctx.atmosphere.impulse(base.x, base.z, 16, 2.2, 0.9);
    for (let i = 0; i < a.count(84); i++) { // çanın iri parçaları dışa devrilir
      const s = rng.range(0, TAU), k = rng.range(0.15, 0.95); onBell(k, s, SHARD.root); SHARD.out.set(Math.cos(s), 0, Math.sin(s)); SHARD.up.set(0, 1, 0); scale.add(Object.assign(SHARD, { length: rng.range(1.1, 2.9) * size, width: rng.range(0.5, 1.2) * size, lean: rng.range(0.5, 1.9) + 0.4 * k, bend: rng.range(-0.4, 0.5), tip: rng.range(-0.5, 0.5), delay: (1 - k) * 0.06, grow: 0.07, stay: rng.range(0.12, 0.5), fade: rng.range(0.5, 1), heat: rng.range(0.7, 1) }));
    }
    for (let i = 0; i < a.count(230); i++) { const s = rng.range(0, TAU), v = rng.range(2, 9), m = i % 3 ? SNOW.streak : SNOW.shard; onBell(rng.next(), s, p); m.size = rng.range(0.05, 0.13); m.roll = s * 5; dust.fling(m, p.x, p.y, p.z, Math.cos(s) * v, rng.range(-1, 4), Math.sin(s) * v, rng.range(0.8, 2), rng.range(0, 0.12)); }
    for (let i = 0; i < a.count(14); i++) { const s = rng.range(0, TAU); const v = rng.range(3, 8); SNOW.mist.size = rng.range(0.9, 1.7); SNOW.mist.roll = s; dust.fling(SNOW.mist, base.x + Math.cos(s) * 2, base.y + rng.range(0.5, 5), base.z + Math.sin(s) * 2, Math.cos(s) * v, rng.range(0, 1.5), Math.sin(s) * v, rng.range(0.9, 1.7), rng.range(0, 0.1)); }
    for (let i = 0; i < a.count(26); i++) { // kırılışın ışınları
      const s = rng.range(0, TAU), k = rng.range(0.1, 0.9), far = rng.range(5, 9); onBell(k, s, THREAD.a); THREAD.d.copy(THREAD.a).add(q.set(Math.cos(s) * far, (0.6 - k) * far * 0.9 + rng.range(-0.5, 1), Math.sin(s) * far)); THREAD.b.lerpVectors(THREAD.a, THREAD.d, 0.33).y += 0.5; THREAD.c.lerpVectors(THREAD.a, THREAD.d, 0.66).y += 0.6; brush.add(Object.assign(THREAD, { width: rng.range(0.12, 0.42), delay: rng.range(0, 0.05), draw: 0.13, hold: 0.03, fade: rng.range(0.25, 0.5), heat: rng.range(0.85, 1.15), lift: -0.6 }));
    }
    a.blast(base, a.num.radius, 0.3);
  });
  return (t, dt) => {
    release(t, dt); const age = t - hit, fly = part(t, hit - ARROW_FLIES, hit), drop = part(t, hit * DROPS, hit), late = 1 - ramp(t, breaks, breaks + 0.8), beat = age < 0 ? 9 : age - Math.min(TOLLS.length - 1, Math.floor(age / BEAT)) * BEAT, chime = age < 0 ? 0 : Math.exp(-beat * 4);
    p.copy(shot.from).addScaledVector(shot.way, 0.35 + (shot.length - 0.35) * fly); shaft.aim(p, shot.way); shaft.heat = 0.9; if (age > 0) shaft.object.visible = false; if (frozen && shot.unit?.alive) shot.unit.position.copy(still);
    bell.object.position.copy(base).setY(crown + HANGS * (1 - drop * drop) - (age > 0 ? 0.25 * Math.exp(-age * 9) : 0)); bell.object.quaternion.copy(swing.setFromAxisAngle(a.dir, sway(age) * late)).multiply(facing); bell.object.scale.setScalar(size * (1 + 0.012 * chime * Math.sin(age * 90)));
    bell.grow = ramp(t, 0.02, hit * 0.85); bell.flash = 0.25 + chime + 0.8 * Math.exp(-Math.abs(t - breaks) * 12); bell.phase = age < 0 ? 0 : 0.16 + 0.24 * ramp(age, BEAT, BEAT + 0.12) + 0.3 * ramp(age, 2 * BEAT, 2 * BEAT + 0.12) + 0.5 * ramp(age, 2 * BEAT + 0.3, HOLD_SECONDS); bell.gone = part(t, breaks, breaks + 0.55);
    TOLLS.forEach((i) => { const r = rings[i]!; r.grow = part(age, i * BEAT, i * BEAT + 0.95 + 0.1 * i); if (r.grow >= 1) r.grow = 0; r.power = 0.95 - 0.15 * i; r.object.position.copy(base).setY(base.y + BELL_HIGH * size * 0.5); r.object.quaternion.copy(a.ctx.camera.quaternion); });
    wave.update(age); lake.grow = age < 0 ? 0 : 1 - Math.exp(-age * 5); lake.glow = age < 0 ? 0 : 0.2 + 0.7 * chime; lake.fade = 1 - ramp(t, 4.4, a.end); ice.flash = chime; scale.flash = 0.6 * Math.exp(-Math.abs(t - breaks) * 6);
    if (age > 0) for (fall += dt * 60 * a.rate * late; fall >= 1; fall--) { const s = rng.range(0, TAU), r = 9 * Math.sqrt(rng.next()); SNOW.flake.size = rng.range(0.03, 0.08); dust.fling(SNOW.flake, base.x + Math.cos(s) * r, base.y + rng.range(3, 8), base.z + Math.sin(s) * r, rng.range(-0.5, 0.5), rng.range(-2, -0.9), rng.range(-0.5, 0.5), rng.range(1.4, 2.4), 0); }
    a.dim(0.55 * ramp(t, 0, 0.4) * late); a.tint(COLD, 0.28 * ramp(t, 0.1, 0.6) * late);
    glow.position.copy(base).addScaledVector(a.dir, 1.2).y += 2.6 * size; glow.intensity = age < 0 ? 0 : (16 + 60 * chime) * late; high.position.copy(base).addScaledVector(a.dir, 2).setY(crown + 1); high.intensity = (30 * bell.grow + 90 * chime) * late;
  };
};
