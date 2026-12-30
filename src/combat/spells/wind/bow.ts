/** Uzun Nefes: yay altın kanat açar, ok ufka gider; ardında hava ufka küçülen ak bir tünel olur, gök o noktadan açılır, başak yol boyunca yatar. */
import * as THREE from 'three';
import type { Combatant } from '../../../contracts';
import { RayClouds } from '../../../fx/brush/ray-clouds';
import { sashSpec, type Sashes, type SashSpec } from '../../../fx/brush/sash';
import { glintSpec } from '../../../fx/brush/glints';
import { spell, type Stage } from '../../act';
import { SPELLS } from '../../balance';
import { MOTE, TAU, motes, part, ramp } from '../../kit';
import { across, aim } from '../bow';
import { airAround, airy, burst, glints, golden, inky } from '../brushes';
import { wings } from '../wings';

const SPEED = 165;
/** Yayın kabzası, kahramana göre: öne, sağa, yukarı */
const GRIP = { ahead: 0.55, right: 0.5, up: 1.25 } as const;
/** Tünelin halkaları: ilk uzaklık, sıklaşma, ilk ve son yarıçap */
const TUNNEL = { from: 2.6, step: 1.23, wide: 3.1, far: 4.4 } as const;
const RING = sashSpec({ face: 0.72, draw: 0.2, hold: 0.22, fade: 0.75, heat: 0.5, dry: 0.25 });
const THREAD = sashSpec({ face: 1, sweep: 0, r1: 0, draw: 0.08, hold: 0.5, fade: 0.5, heat: 1.4, dry: 0.05 });
const BARB = sashSpec({ draw: 0.1, hold: 0.55, fade: 0.2, wobble: 0.03 });
const SKY = { radius: 96, away: 1.05, up: 3 } as const;
const GLINT = glintSpec({ ease: 0.3 });
const at = new THREE.Vector3(), a0 = new THREE.Vector3(), a1 = new THREE.Vector3(), a2 = new THREE.Vector3(), a3 = new THREE.Vector3();

const longBreath: Stage = (a) => {
  const air = airy(a), gold = golden(a, 'wings', 130), ink = inky(a), head = golden(a, 'arrow', 40, 24), sky = a.take('ray-clouds', () => new RayClouds(SKY.radius)), spark = glints(a), dust = motes(a), glow = a.lamp('#ffd27a'), { rng } = a, hit = a.num.impactAt, shot = aim(a);
  const side = new THREE.Vector3(), top = new THREE.Vector3(), basis = new THREE.Matrix4(), grip = new THREE.Vector3(), flat = shot.way.clone().setY(shot.way.y * 0.15).normalize(), reach = a.reach(shot.from, flat, a.num.range), leave = Math.max(0.2, hit - shot.length / SPEED), hits: { unit: Combatant; at: number }[] = []; let next = 0, gust = 0;
  a.end = 3.6; across(flat, side, top); a.spot(GRIP.ahead, GRIP.right, grip).y = a.origin.y + GRIP.up;
  const on = (d: number, out: THREE.Vector3): THREE.Vector3 => out.copy(shot.from).addScaledVector(flat, d);
  const barbs = (into: Sashes, n: number, long: number, wide: number): void => { for (let i = 0; i < n; i++) { // ok başı: uçtan geriye açılan dikenli alev
    const s = i * 2.39996, r = rng.range(0.6, 1) * wide, l = rng.range(0.6, 1) * long, c = Math.cos(s) * r, e = Math.sin(s) * r;
    a0.set(1, 0, 0); a1.set(0.55, e * 0.2, c * 0.2); a2.set(0.2 - l * 0.4, e * 0.55, c * 0.55); a3.set(-l, e * 1.5, c * 1.5); into.curve(Object.assign(BARB, { width: rng.range(0.12, 0.26), tone: i % 3 ? 1.1 : 0, heat: i % 3 ? 0.3 : 1.35, dry: 0.2, delay: i * 0.008, seed: rng.range(0, 9) }), a0, a1, a2, a3);
  } };
  const ring = (d: number, r: number, delay: number, o: Partial<SashSpec>): void => {
    const s = rng.range(0, TAU), k = rng.range(0, 0.16); on(d, RING.center).addScaledVector(top, (r - 1.5) * 0.55).addScaledVector(side, rng.range(-0.2, 0.2)); RING.x.copy(side).addScaledVector(flat, Math.cos(s) * k); RING.y.copy(top).addScaledVector(flat, Math.sin(s) * k);
    air.add(Object.assign(RING, { r0: r * 0.92, r1: r, from: rng.range(0, TAU), sweep: rng.range(2.6, 4.8), spin: 0.55, delay, floor: a.ground(RING.center.x, RING.center.z) - 0.1, seed: rng.range(0, 9), rise: -rng.range(0, 0.9) }, o));
  };
  a.at(0, () => {
    a.sound('bow_draw'); a.sound('bow_wind_cast', a.origin, 1, 0.08); a.ctx.atmosphere.impulse(a.origin.x, a.origin.z, 7, -1.2, leave); airAround(a, air, 5, 0.3, 0.7); sky.open(on(a.num.range * SKY.away, at).addScaledVector(top, SKY.up), a0.copy(flat).negate(), a.cast.seed);
    wings(a, gold, ink, { grip, side, top, flat }, leave - 0.14);
    barbs(head, 15, 1.7, 0.42); for (let i = 0; i < 3; i++) { a0.set(-2, 0, 0); a1.set(-1, 0.05 * (i - 1), 0); a2.set(0, 0.04 * (1 - i), 0); a3.set(1.5, 0, 0); head.curve(Object.assign(BARB, { width: 0.22 - i * 0.05, tone: 0, heat: 1.4, dry: 0.1, delay: 0, seed: i * 2.1 }), a0, a1, a2, a3); }
    for (let i = 0; i < a.count(26); i++) { const s = rng.range(0, TAU), r = rng.range(0.7, 1.7); GLINT.at.copy(grip).addScaledVector(side, Math.cos(s) * r).addScaledVector(top, Math.sin(s) * r); GLINT.velocity.subVectors(grip, GLINT.at).multiplyScalar(3.2); spark.add(Object.assign(GLINT, { size: rng.range(0.03, 0.08), life: 0.3, delay: rng.range(0, 0.1) })); }
  });
  a.at(leave, () => {
    a.sound('bow_loose'); a.ctx.cameraFx.punch(7, 0.45); a.along(shot.from, on(reach, at), a.num.radius, (unit, d) => hits.push({ unit, at: d }));
    let i = 0; for (let d: number = TUNNEL.from; d < reach; d = d * TUNNEL.step + 0.5, i++) {
      const r = THREE.MathUtils.lerp(TUNNEL.wide, TUNNEL.far, d / reach) * rng.range(0.9, 1.08), late = d / SPEED, thick = 0.34 + d * 0.012;
      ring(d, r, late, { width: thick * rng.range(0.9, 1.5), tone: 0.1, heat: 0.7, dry: 0.2, from: 1.1 + rng.range(-0.5, 0.5) + (i % 3) * 0.5 }); // sol yanı kalın hilal
      for (let k = 0; k < a.count(3); k++) ring(d + rng.range(0, 1.2), r * rng.range(0.82, 1.15), late + rng.range(0.02, 0.1), { width: rng.range(0.04, 0.16) + d * 0.004, dry: 0.5, heat: 0.2, tone: rng.range(-0.8, 0.5) });
    }
    on(reach, at).sub(grip); const far = at.length(); THREAD.x.copy(at).divideScalar(far);
    for (let k = 0; k < 14; k++) { const from = 0.2 + k * k * 0.32; THREAD.center.copy(grip).addScaledVector(THREAD.x, from); THREAD.y.copy(k % 2 ? side : top); gold.add(Object.assign(THREAD, { r0: Math.min(far - from, 3.5 + k * 1.8), r1: rng.range(-0.05, 0.05) * (1 + k * 0.4), width: rng.range(0.05, 0.13) + k * 0.012, delay: from / SPEED, seed: rng.range(0, 9) })); } // altın iz, ince kopuk telleriyle
    GLINT.velocity.set(0, 0, 0); on(Math.max(6, reach - 4), GLINT.at); spark.add(Object.assign(GLINT, { size: 0.5 + reach * 0.035, life: 1.5, delay: reach / SPEED })); // ufuktaki parlak nokta
    for (let k = 0; k < a.count(130); k++) { // yoldan kopan başak ve yaprak
      const d = 1 + (reach * 0.7) * rng.next() ** 1.7, s = rng.range(0, TAU), v = rng.range(4, 17), m = k % 3 ? MOTE.straw : MOTE.leaf; on(d, at).addScaledVector(side, Math.cos(s) * 1.8); MOTE.leaf.size = rng.range(0.14, 0.34); MOTE.leaf.color.setHSL(rng.range(0.09, 0.15), rng.range(0.6, 0.85), rng.range(0.42, 0.6)); m.roll = s;
      dust.fling(m, at.x, a.ground(at.x, at.z) + rng.range(0.3, 1.6), at.z, flat.x * v + side.x * Math.cos(s) * 4, rng.range(0.8, 5), flat.z * v + side.z * Math.cos(s) * 4, rng.range(1.3, 2.9), d / SPEED);
    }
  });
  a.at(hit, () => {
    a.sound('bow_wind_hit', shot.to); a.ctx.cameraFx.shake(0.26, 0.35); a.impact(shot.to); at.copy(shot.to).setY(a.ground(shot.to.x, shot.to.z)); burst(a, gold, at, { n: 18, long: [1.4, 4.2], width: [0.14, 0.45], up: [0.1, 0.85], twist: 0.6, heat: 1.1, fade: 0.45 }); burst(a, ink, at, { n: 9, long: [2, 4.8], width: [0.08, 0.2], up: [0.1, 0.8], twist: 0.6, heat: 0.2 });
    for (let k = 0; k < a.count(40); k++) { const s = rng.range(0, TAU), v = rng.range(2, 9); GLINT.at.copy(shot.to); GLINT.velocity.copy(flat).multiplyScalar(v).addScaledVector(side, Math.cos(s) * v * 0.6).addScaledVector(top, Math.abs(Math.sin(s)) * v * 0.7); spark.add(Object.assign(GLINT, { size: rng.range(0.05, 0.16), life: rng.range(0.5, 1.4), delay: 0 })); }
  });
  a.at(hit + 0.75, () => { for (let i = 0; i < a.count(14); i++) { const d = rng.range(4, 26); ring(d, rng.range(1.6, 3.4), rng.range(0, 0.6), { width: rng.range(0.06, 0.2), dry: 0.6, sweep: rng.range(1.2, 2.4), draw: 0.6, hold: 0, fade: 0.9, heat: 0.2, tone: 0.2 }); } }); // artçı: çözülen teller
  return (t, dt) => {
    const front = (t - leave) * SPEED, d = Math.max(0.7, Math.min(front, reach)), pull = ramp(t, 0, leave), join = part(d, 0, 12);
    head.object.position.copy(grip).addScaledVector(flat, 0.75 - 0.2 * pull); if (t >= leave) head.object.position.lerp(on(d, at), join); head.object.scale.setScalar(t < leave ? 0.4 + 0.35 * pull : 0.9 + 2.1 * part(d, 0, 30));
    head.object.quaternion.setFromRotationMatrix(basis.makeBasis(flat, top, side)); head.fade = front < reach ? 1 : 0; sky.grow = ramp(t, leave + 0.05, 1.15); sky.fade = 0.92 * (1 - ramp(t, 1.7, a.end - 0.1));
    for (; next < hits.length && hits[next]!.at <= front; next++) a.hurt(hits[next]!.unit, 1, flat.x, flat.z);
    for (; gust < reach && gust <= front; gust += 9) { on(gust, at); a.ctx.atmosphere.impulse(at.x, at.z, 8.5, 2.3, 1.6); if (gust > 0 && at.y - a.ground(at.x, at.z) < 2.6) a.mark({ kind: 'cut', x: at.x, z: at.z, radius: 3, strength: 0.55, angle: Math.atan2(flat.z, flat.x) }); }
    a.dim(0.2 * pull * (1 - ramp(t, hit, hit + 0.7)));
    if (t < leave) glow.position.copy(grip); else on(Math.min(d, shot.length), glow.position); glow.position.y += 0.6; glow.intensity = t < leave ? 12 * pull : 60 * Math.exp(-(t - leave) * 5); air.shift.addScaledVector(flat, t > leave ? dt * 1.6 : 0);
  };
};
export const BOW_WIND = spell('bow-wind', SPELLS['bow-wind'], { tr: 'Uzun Nefes', en: 'Long Breath' }, longBreath);
