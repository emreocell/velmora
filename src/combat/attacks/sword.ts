/** Kılıç zinciri: inen kesik, kalkan kesik, yere vuran ağır darbe. Element yok; çelik, güneş ışığı ve toz. */
import * as THREE from 'three';
import { spell, type Stage } from '../act';
import { ATTACKS } from '../balance';
import { debris, part, ramp, stain } from '../kit';
import { UP, breath, gasp, nick, paint, scatter, swing, type Swing } from './strike';

export const CHEST = 1.15;
/** Taş ve toprak parçasının boyası. */
export const SLAB = new THREE.Color('#5b463c');
const p = new THREE.Vector3();
/** Üçüncü vuruş ilk ikisinden bu kadar ağır görünür. */
const HEAVY = 1.5;

/** `side` 1: sağ üstten sol alta. -1: sol alttan sağ üste. */
const cut = (side: 1 | -1): Stage => (a) => {
  const paints = paint(a), x = a.right.clone().addScaledVector(UP, 0.38 * side), y = a.dir.clone().addScaledVector(UP, -0.05), lead = 0.05, way = a.right.clone().multiplyScalar(-side).addScaledVector(UP, -0.35 * side).normalize(), chest = a.origin.clone().setY(a.origin.y + CHEST), { radius } = a.num; a.end = 1.2;
  const arc: Swing = { r0: radius * 0.86, r1: radius * 0.98, from: side > 0 ? -0.25 : Math.PI + 0.25, sweep: side * (Math.PI + 0.35), draw: 0.09, wide: 1 };
  a.at(0, () => a.sound('sword_swing', a.origin, 0.8, 0, side > 0 ? 1 : 1.08));
  a.at(lead, () => { swing(paints, chest, x, y, arc); a.spot(1.6, 0, p); a.ctx.atmosphere.impulse(p.x, p.z, 2.6, 0.9, 0.35); });
  a.at(a.num.impactAt, () => {
    a.spot(1.6, 0, p); a.impact(p);
    if (a.sweep(0.1, 1, radius, (u) => nick(a, paints, u, way, 1))) { a.sound('sword_hit', p, 0.9, 0, side > 0 ? 1.06 : 1.14); a.kick(way, 0.011, 0.22); a.ctx.cameraFx.shake(0.08, 0.1); }
    else { a.sound('sword_swing', p, 0.4, 0, 1.5); gasp(a, paints, chest, x, y, arc); }
  });
  return () => undefined;
};

/** Üçüncü vuruş: tepeden iner, önündeki toprağı ince bir çizgiyle yarar. */
const cleave: Stage = (a) => {
  const paints = paint(a), scar = stain(a, 'cut', 1.6, '#ffe9b0'), rocks = debris(a), { rng } = a, hit = a.num.impactAt, y = UP.clone().addScaledVector(a.right, 0.62), way = UP.clone().multiplyScalar(-1).addScaledVector(a.right, -0.5).normalize(), chest = a.origin.clone().setY(a.origin.y + CHEST), arc: Swing = { r0: 2.1, r1: 2.75, from: 2.5, sweep: -3.05, draw: 0.08, wide: HEAVY }; a.end = 3;
  a.at(0, () => { a.sound('sword_swing', a.origin, 1, 0, 0.84); a.spot(2.4, -0.2, p); scar.place(a.ctx.terrain, p.x, p.z, a.cast.seed, Math.atan2(a.dir.z, a.dir.x)); });
  a.at(hit - 0.07, () => swing(paints, chest, a.dir, y, arc));
  a.at(hit, () => {
    a.spot(2.3, -0.2, p); const at = p.clone(); a.impact(at, { kind: 'cut', x: at.x, z: at.z, radius: 1.3, strength: 0.6, angle: Math.atan2(a.dir.z, a.dir.x) }); a.ctx.atmosphere.impulse(at.x, at.z, 4.5, 1.5, 0.5); a.sound('sword_block', at, 0.45, 0, 0.7);
    if (a.sweep(0.25, 1, a.num.radius, (u) => nick(a, paints, u, way, HEAVY))) { a.sound('sword_hit', at, 1, 0, 0.8); a.kick(way, 0.026, 0.34); a.ctx.cameraFx.shake(0.28, 0.2); a.ctx.cameraFx.punch(2.5, 0.2); }
    else { a.kick(way, 0.008, 0.25); a.ctx.cameraFx.shake(0.1, 0.12); }
    breath(a, paints, 26, 4.5); scatter(a, paints, at, 16, 3.6);
    for (let i = 0; i < a.count(10); i++) { const s = rng.range(-1, 1); rocks.throw(a.ctx.terrain, at.x + a.dir.x * s, at.y + 0.1, at.z + a.dir.z * s, a.right.x * s * 3 + a.dir.x * 2, rng.range(2.5, 5), a.right.z * s * 3 + a.dir.z * 2, rng.range(0.04, 0.11), SLAB, rng); }
  });
  return (t) => { scar.grow = part(t, hit - 0.01, hit + 0.05); scar.glow = 0.35 * Math.exp(-Math.max(0, t - hit) * 9); scar.fade = 1 - ramp(t, 2, a.end); };
};

export const SWORD_CHAIN = [
  spell('sword-1', ATTACKS['sword-1'], { tr: 'Kılıç', en: 'Sword' }, cut(1)),
  spell('sword-2', ATTACKS['sword-2'], { tr: 'Kılıç', en: 'Sword' }, cut(-1)),
  spell('sword-3', ATTACKS['sword-3'], { tr: 'Kılıç', en: 'Sword' }, cleave),
] as const;
