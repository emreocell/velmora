/** Güneş Tohumu: ayak altında mühür, başın üstünde dönen güneş; yayla süzülür, değdiği yerde söner, bir soluk sonra dev alev çiçeği açar. */
import * as THREE from 'three';
import { brushSpec } from '../../../fx/arcane/brush';
import { tongueSpec } from '../../../fx/tongues';
import { spell, type Act, type Stage } from '../../act';
import { SPELLS } from '../../balance';
import { MOTE, TAU, debris, motes, part, ramp, shock, tongues } from '../../kit';
import { brushes, groundPaint, orb, plume, orbitStroke, petals, sigil, whorl } from '../arcane-kit';

const SEAL_RADIUS = 7;
/** Güneş bu anda yola çıkar ve bu anda yere değer, sn */
const SUN_LEAVES = 0.72;
const SUN_LANDS = 1.22;
const SUN_SIZE = 2.7;
/** Güneşin doğduğu yer: ileri, sağa, yukarı (m) */
const SUN_AT = [3.4, 1.7, 5] as const;
const ARC_HIGH = 5;
/** Taç katları dıştan içe: her biri dipte yatık, belinde kıvrık, ucunda ters döner */
const CROWN = [
  { n: 9, gap: 1.3, form: { length: 10.5, width: 3.7, lean: 0.72, bend: 1.05, tip: -0.7, cup: 0.45, delay: 0, grow: 0.34, stay: 0.5, fade: 0.8, heat: 0.92 } },
  { n: 7, gap: 0.9, form: { length: 10.5, width: 4.6, lean: 0.3, bend: 0.95, tip: 0.5, cup: 0.5, delay: 0.04, grow: 0.36, stay: 0.55, fade: 0.85, heat: 1 } },
  { n: 5, gap: 0.55, form: { length: 11.5, width: 5.2, lean: 0.06, bend: 0.4, tip: 0.55, cup: 0.6, delay: 0.08, grow: 0.4, stay: 0.6, fade: 0.9, heat: 1.06 } },
  { n: 4, gap: 0.5, form: { length: 6.6, width: 3.9, lean: 0.2, bend: -0.1, tip: -0.35, cup: 0.6, delay: 0.14, grow: 0.36, stay: 0.65, fade: 0.8, heat: 0.98 } },
] as const;
const LICK = tongueSpec({ drag: 3 });
const RUNNER = brushSpec({ draw: 0.3, hold: 0.5, fade: 0.7, fray: 0.5, heat: 1.05 });
const ROCK = new THREE.Color('#5b4038');
const p = new THREE.Vector3();
const q = new THREE.Vector3();

/** Mühürden hedefe yerde kıvrılan ateş çizgisi; araziye üç parçada oturur. */
const runGroundFire = (a: Act, to: ReturnType<typeof brushes>, hub: THREE.Vector3): void => {
  const { rng } = a, reach = hub.distanceTo(a.origin), from = SEAL_RADIUS * 0.62, pieces = 3, bends = Array.from({ length: pieces * 3 + 1 }, (_, i) => Math.sin(i * 1.15 + rng.range(-0.3, 0.3)) * 1.5 * Math.sin((i / (pieces * 3)) * Math.PI));
  const place = (i: number, off: number, out: THREE.Vector3): void => { const k = i / (pieces * 3), d = from + (reach - from) * k; a.spot(d, bends[i]! + off * (1 - k * 0.5), out); out.y += 0.4; };
  for (let strand = 0; strand < 3; strand++) for (let j = 0; j < pieces; j++) {
    const off = (strand - 1) * 0.42; [RUNNER.a, RUNNER.b, RUNNER.c, RUNNER.d].forEach((v, i) => place(j * 3 + i, off, v)); to.add(Object.assign(RUNNER, { width: strand === 1 ? 0.85 : 0.34, delay: j * 0.13 + strand * 0.03, draw: 0.15 }));
  }
};

const sunSeed: Stage = (a) => {
  const crown = petals(a, 'fire'), swoosh = brushes(a, 'fire'), flames = tongues(a), sun = orb(a), seal = sigil(a, 'fire', SEAL_RADIUS), dust = motes(a), rocks = debris(a), wave = shock(a, 15, '#ffb45c', '#8a5a46'), burn = groundPaint(a, 'char', 9.5), haze = brushes(a, 'smoke'), glow = a.lamp('#ff9a4a'), warm = a.lamp('#ff8430');
  const { rng, target } = a, hit = a.num.impactAt, hub = target, born = new THREE.Vector3(), turn = rng.range(0, TAU); hub.y = a.ground(hub.x, hub.z); a.end = 7; a.hunt(); a.spot(SUN_AT[0], SUN_AT[1], born); born.y = a.origin.y + SUN_AT[2]; let trail = 0;
  a.at(0, () => {
    a.sound('staff_fire_cast'); seal.place(a.ctx.terrain, a.origin.x, a.origin.z, a.cast.seed); a.ctx.atmosphere.impulse(a.origin.x, a.origin.z, 9, -0.9, 0.7);
    p.copy(a.origin); p.y += 0.5; for (let i = 0; i < a.count(9); i++) orbitStroke(swoosh, p, rng.range(0, TAU), rng.range(-0.12, 0.12), rng.range(4.4, 6.4), rng.range(2.4, 5.5), 0, rng.range(1.2, 2.4), rng.range(0.4, 2.2), { width: rng.range(0.3, 0.8), delay: rng.range(0.1, 0.7), draw: 0.3, hold: 0.08, fade: 0.5, heat: rng.range(0.85, 1.1) });
    for (let i = 0; i < a.count(14); i++) orbitStroke(swoosh, born, rng.range(0, TAU), rng.range(-0.9, 0.9), rng.range(3.4, 5.4), rng.range(1.2, 2.4), 0, rng.range(1.8, 2.9), 0, { width: rng.range(0.14, 0.5), delay: rng.range(0.02, 0.6), draw: 0.26, hold: 0.02, fade: 0.32, heat: 1.1 }); // güneşe sarılan teller
    for (let i = 0; i < a.count(60); i++) { const s = rng.range(0, TAU), r = rng.range(2, 6.5); dust.fling(MOTE.ember, a.origin.x + Math.cos(s) * r, a.origin.y + 0.2, a.origin.z + Math.sin(s) * r, -Math.cos(s) * r * 0.5, rng.range(1.5, 4.5), -Math.sin(s) * r * 0.5, rng.range(0.7, 1.6), rng.range(0, 0.6)); }
  });
  a.at(SUN_LEAVES - 0.1, () => {
    runGroundFire(a, swoosh, hub);
    for (let i = 0; i < 7; i++) { // güneşin gökte bıraktığı kuyruk
      const s = (i / 7) * TAU, w = 0.75; p.copy(a.right).multiplyScalar(Math.cos(s) * w).setY(Math.sin(s) * w); RUNNER.a.copy(born).add(p); RUNNER.d.copy(hub).addScaledVector(p, 0.2);
      RUNNER.b.lerpVectors(born, hub, 0.3).add(p).setY(born.y + ARC_HIGH * 1.15 + p.y); RUNNER.c.lerpVectors(born, hub, 0.8).addScaledVector(p, -1.4).setY(born.y * 0.9 + p.y); swoosh.add(Object.assign(RUNNER, { width: rng.range(0.25, 0.8), delay: 0.1 + i * 0.02, draw: SUN_LANDS - SUN_LEAVES + 0.03, hold: 0.02, fade: rng.range(0.3, 0.6), fray: 0.9 }));
    }
  });
  a.at(SUN_LANDS, () => { a.ctx.atmosphere.impulse(hub.x, hub.z, 13, -1.1, hit - SUN_LANDS); a.ctx.audio.duck(0.5, 0.3); for (let i = 0; i < a.count(12); i++) orbitStroke(swoosh, p.copy(hub).setY(hub.y + 0.5), rng.range(0, TAU), rng.range(-0.1, 0.25), rng.range(5, 9), 0.6, 0, rng.range(0.9, 2), 0.6, { width: rng.range(0.2, 0.6), draw: 0.2, hold: 0, fade: 0.12, heat: 0.95, delay: rng.range(0, 0.08) }); });
  a.at(hit, () => {
    burn.place(a.ctx.terrain, hub.x, hub.z, a.cast.seed); wave.place(a.ctx.terrain, hub, a.cast.seed); for (const ring of CROWN) whorl(a, crown, hub, ring.n, turn + ring.n, ring.gap, ring.form);
    for (let i = 0; i < a.count(48); i++) { // dipten fışkıran, sonra yapraklardan kopan diller
      const s = rng.range(0, TAU), late = i % 2 ? rng.range(0.25, 1.1) : 0, r = late ? rng.range(2, 7) : rng.range(0.2, 1.6), v = rng.range(3, 9); q.set(Math.cos(s) * 0.7, rng.range(0.5, 1.4), Math.sin(s) * 0.7).normalize();
      flames.add(Object.assign(LICK, { x: hub.x + Math.cos(s) * r, y: hub.y + (late ? rng.range(0.2, 6) : 0.1), z: hub.z + Math.sin(s) * r, vx: q.x * v, vy: q.y * v, vz: q.z * v, dx: q.x, dy: q.y, dz: q.z, length: late ? rng.range(1.2, 2.8) : rng.range(2.4, 4.6), width: late ? rng.range(0.25, 0.55) : rng.range(1, 1.7), delay: late, life: rng.range(0.4, 0.9), curl: rng.range(-1.2, 1.2), heat: rng.range(0.7, 1.2) }));
    }
    for (let i = 0; i < a.count(22); i++) { p.copy(hub).setY(hub.y + rng.range(1, 9)); orbitStroke(swoosh, p, rng.range(0, TAU), rng.range(0.7, 2.4), rng.range(4, 8), rng.range(6, 10), rng.range(-0.6, 0.6), rng.range(0.4, 0.95), rng.range(-1, 1), { width: rng.range(0.25, 0.7), delay: rng.range(0.08, 0.7), draw: 0.22, hold: 0.06, fade: 0.5, lift: rng.range(0.5, 2), heat: rng.range(0.8, 1.1) }); } // havada kopuk hilaller
    for (let i = 0; i < a.count(150); i++) { const s = rng.range(0, TAU), v = rng.range(4, 15), m = i % 3 ? MOTE.ember : MOTE.ash; m.roll = s; if (m === MOTE.ember) m.size = rng.range(0.06, 0.17); dust.fling(m, hub.x + Math.cos(s), hub.y + rng.range(0.4, 4), hub.z + Math.sin(s), Math.cos(s) * v, rng.range(3, 13), Math.sin(s) * v, rng.range(1.2, 4), rng.range(0, 0.7)); }
    for (let i = 0; i < a.count(18); i++) { const s = rng.range(0, TAU), r = rng.range(0.4, 5); plume(a, haze, hub.x + Math.cos(s) * r, hub.y + 0.2, hub.z + Math.sin(s) * r, rng.range(3, 8), rng.range(1.2, 2.8), { width: rng.range(0.7, 2.2), delay: rng.range(0.6, 1.7), draw: 0.9, hold: 0.2, fade: 1.6, lift: rng.range(1, 3), heat: rng.range(0.7, 1.1) }); } // duman fırça izi olur
    MOTE.smoke.alpha = 0.3; for (let i = 0; i < a.count(14); i++) { const s = rng.range(0, TAU), r = rng.range(1, 6); MOTE.smoke.roll = s * 3; dust.fling(MOTE.smoke, hub.x + Math.cos(s) * r, hub.y + rng.range(0.6, 3), hub.z + Math.sin(s) * r, Math.cos(s) * 2, rng.range(1.4, 3.8), Math.sin(s) * 2, rng.range(2, 4), rng.range(0.8, 1.5)); }
    for (let i = 0; i < a.count(44); i++) { const s = rng.range(0, TAU), v = rng.range(8, 17); MOTE.dust.roll = s; dust.fling(MOTE.dust, hub.x + Math.cos(s) * 2, hub.y + 0.35, hub.z + Math.sin(s) * 2, Math.cos(s) * v, rng.range(0.4, 1.8), Math.sin(s) * v, rng.range(0.7, 1.5), rng.range(0, 0.12)); }
    for (let i = 0; i < a.count(24); i++) { const s = rng.range(0, TAU), v = rng.range(3, 9); rocks.throw(a.ctx.terrain, hub.x + Math.cos(s), hub.y + 0.3, hub.z + Math.sin(s), Math.cos(s) * v, rng.range(5, 11), Math.sin(s) * v, rng.range(0.08, 0.3), ROCK, rng); }
    a.sound('staff_fire_hit', hub); a.ctx.cameraFx.shake(0.7, 0.7); a.ctx.cameraFx.punch(5, 0.35); a.ctx.atmosphere.impulse(hub.x, hub.z, 22, 2.2, 1.1);
    a.impact(hub, { kind: 'scorch', x: hub.x, z: hub.z, radius: 6, strength: 1 }, { kind: 'crater', x: hub.x, z: hub.z, radius: 3, strength: 0.7 }); a.blast(hub);
  });
  return (t, dt) => {
    const age = t - hit, fly = part(t, SUN_LEAVES, SUN_LANDS), k = fly * fly * (1.6 - 0.6 * fly); p.lerpVectors(born, hub, k); p.y += ARC_HIGH * Math.sin(k * Math.PI) * (1 - k * 0.4) + 0.5; sun.object.position.copy(p);
    sun.size = SUN_SIZE * ramp(t, 0.08, 0.6) * (1 - 0.45 * fly); sun.power = ramp(t, 0.05, 0.3) * (1 - ramp(t, SUN_LANDS, SUN_LANDS + 0.08));
    if (fly > 0 && fly < 1) for (trail += dt * 90 * a.rate; trail >= 1; trail--) dust.fling(MOTE.ember, p.x, p.y, p.z, rng.range(-3, 3), rng.range(-1, 3), rng.range(-3, 3), rng.range(0.6, 1.5));
    seal.draw = ramp(t, 0, 0.62); seal.power = ramp(t, 0, 0.15) * (1 - 0.35 * ramp(t, SUN_LEAVES, hit)) * (1 - ramp(t, hit + 0.7, hit + 1.9)) + 0.35 * Math.exp(-Math.abs(age) * 14);
    wave.update(age); burn.grow = age < 0 ? 0 : 1 - Math.exp(-age * 7); burn.glow = age < 0 ? 0 : 1.1 * Math.exp(-age * 0.55); burn.fade = 1 - ramp(t, 5.4, a.end);
    a.dim(0.55 * ramp(t, 0, 0.4) * (1 - 0.6 * ramp(t, hit + 0.5, hit + 1.4)) * (1 - ramp(t, hit + 1, hit + 1.9)));
    if (age < 0) { glow.position.copy(p); glow.intensity = 70 * sun.power; } else { glow.position.copy(hub).setY(hub.y + 3); glow.intensity = 620 * Math.exp(-age * 2.4) * ramp(age, -0.01, 0.05); }
    a.spot(-1.5, 1.4, warm.position); warm.position.y += 0.8; warm.intensity = 16 * seal.power; // ışık alttan, sırtına vurur
  };
};

export const STAFF_FIRE = spell('staff-fire', SPELLS['staff-fire'], { tr: 'Güneş Tohumu', en: 'Sunseed' }, sunSeed);
