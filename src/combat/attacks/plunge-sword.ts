/** Kılıç dalışının işlenmiş kademeleri: yıldız gibi açılan yarık · topraktan kalkan kılıçlar · gökten inen gece kılıcı. */
import * as THREE from 'three';
import type { Act, Stage } from '../act';
import { TAU, debris, part, ramp } from '../kit';
import { SHAPE, cardSpec, cards } from './cards';
import { embers, puff, spire } from './flourish';
import { constellation, twinkle } from './heavens';
import { crash, weigh, widest, type Manner } from './plunge-land';
import { ribbonSpec } from './ribbon';
import { sigil } from './sigil';
import { UP, paint, scatter } from './strike';
import { SLAB } from './sword';

const p = new THREE.Vector3();
const way = new THREE.Vector3();
const ring = (s: number, out: THREE.Vector3): THREE.Vector3 => out.set(Math.cos(s), 0, Math.sin(s));
/** Çemberde yere basan nokta. */
const foot = (a: Act, s: number, r: number, out: THREE.Vector3): THREE.Vector3 => { ring(s, out).multiplyScalar(r).add(a.origin); out.y = a.ground(out.x, out.z); return out; };

// --- 2. kademe: yarık yedi kolla açılır, ışık kollardan dışa koşar ---

const STAR: Manner = { share: 0.8, flash: 0.45, crowns: 0.35, hems: 0.4, ring: 0.45, cracks: 0 };
/** Kol sayısı çizimdekiyle aynıdır; kolların açılma ve sönme süreleri, sn */
const ARMS = 7;
const SPLIT = { delay: 0.03, seconds: 0.24, stays: 0.75, fades: 0.8, tongues: 9 } as const;
export const starRift: Stage = (a) => {
  const w = weigh(a), { fire, strike, frame } = crash(a, w, STAR), far = w.radius * 1.7, rays = sigil(a, 'rays', far + 0.5, widest(a) * 1.7 + 0.5), rocks = debris(a), { rng, num } = a, opens = num.impactAt + SPLIT.delay, shuts = opens + SPLIT.seconds; a.end = 3;
  a.at(0, () => rays.place(a.ctx.terrain, a.origin.x, a.origin.z, a.cast.seed));
  a.at(num.impactAt, () => { const met = strike(); a.sound('sword_hit', a.origin, met ? 0.7 : 0.25, 0, 0.6); a.sound('sword_storm_hit', a.origin, 0.3, 0, 0.6); });
  a.at(opens, () => {
    for (let i = 0; i < ARMS; i++) for (let j = 0; j < SPLIT.tongues; j++) { const k = (j + rng.next()) / SPLIT.tongues, s = (i / ARMS) * TAU + rng.range(-0.1, 0.1); foot(a, s, far * (0.12 + 0.8 * k), p); ring(s, way); spire(a, fire.belts, p, way, { tall: (2.6 - 1.7 * k) * rng.range(0.6, 1.1), lean: 0.4 + 0.9 * k, wide: 0.42 - 0.2 * k, heat: rng.range(0.35, 1.05), ink: 0.55, delay: k * SPLIT.seconds }); if (j % 3 === 0) { embers(a, fire.dust, fire.tone, p, 5, 5, 1.1); puff(a, fire.dust, p, 2, 0.2, 2.4); } }
  });
  a.at(shuts, () => {
    a.blast(a.origin, w.radius, 1 - STAR.share, 0); a.sound('sword_block', a.origin, 0.6, 0, 0.7); a.ctx.atmosphere.impulse(a.origin.x, a.origin.z, far + 1, 1.8, 0.7);
    for (let i = 0; i < ARMS; i++) { foot(a, (i / ARMS) * TAU, far * 0.7, p); for (let k = 0; k < a.count(3); k++) rocks.throw(a.ctx.terrain, p.x, p.y + 0.1, p.z, rng.range(-2, 2), rng.range(3, 6), rng.range(-2, 2), rng.range(0.05, 0.14), SLAB, rng); }
  });
  return (t) => { frame(t); const age = t - opens; rays.show(part(age, 0, SPLIT.seconds), age < 0 ? 0 : (0.42 + 0.75 * Math.exp(-age * 3.2)) * (1 - ramp(age, SPLIT.stays, SPLIT.stays + SPLIT.fades))); };
};

// --- 3. kademe: iki halka hâlinde kılıçlar yerden kalkar ---

const HEDGE: Manner = { share: 0.7, flash: 0.35, crowns: 0.45, hems: 0.6, ring: 0.7, cracks: 0.7 };
/** Kılıç halkaları: sayı, yarıçap payı, boy (m), dışa yatıklık, kalkış (sn) */
const ROWS = [{ n: 5, at: 0.44, tall: 2.9, lean: 0.2, delay: 0.07 }, { n: 9, at: 0.95, tall: 3.8, lean: 0.4, delay: 0.17 }] as const;
const BLADE = cardSpec({ shape: SHAPE.sword, draw: 0.12, ease: 4 });
/** Kahramanın ardında açık kalan yay: kameradan hep görünür */
const GATE = 1.1;
/** Boyun toprakta kalan payı: kabza kanadı otun üstünde durur */
const HILT = 0.06;
export const bladeHedge: Stage = (a) => {
  const w = weigh(a), { fire, strike, frame } = crash(a, w, HEDGE), steel = cards(a), rocks = debris(a), { rng, num } = a, behind = Math.atan2(-a.dir.z, -a.dir.x); a.end = 3;
  a.at(num.impactAt, () => { const met = strike(); a.sound('sword_hit', a.origin, met ? 0.7 : 0.25, 0, 0.6); });
  ROWS.forEach(({ n, at, tall, lean, delay }, row) => a.at(num.impactAt + delay, () => {
    a.blast(a.origin, w.radius, (1 - HEDGE.share) / ROWS.length, row ? num.push : 0); a.sound('sword_swing', a.origin, 0.9, 0, 1.2 + row * 0.25); a.sound('sword_hit', a.origin, 0.5, 0.03, 1.3 - row * 0.3); a.ctx.cameraFx.shake(0.16, 0.16);
    for (let i = 0; i < n; i++) {
      const s = behind + GATE / 2 + ((i + 0.5 + rng.range(-0.18, 0.18)) / n) * (TAU - GATE), long = tall * rng.range(0.8, 1.25) * (0.8 + 0.3 * w.share), late = rng.range(0, 0.05); foot(a, s, w.radius * at * rng.range(0.92, 1.1), p); ring(s, way);
      BLADE.axis.copy(way).multiplyScalar(lean * rng.range(0.7, 1.4)).add(UP).normalize(); BLADE.at.copy(p).addScaledVector(BLADE.axis, -long * 1.05); BLADE.move.copy(BLADE.axis).multiplyScalar(long * (1.05 - HILT)); steel.add(Object.assign(BLADE, { long, wide: long * 0.23, delay: late, hold: 0.62 + rng.range(0, 0.18) - row * 0.08, fade: 0.55, heat: 0.75, night: 0.8 }));
      embers(a, fire.dust, fire.tone, p, 6, 5, 1.2); if (i % 2 === 0) puff(a, fire.dust, p, 2, 0.15, 2.2); spire(a, fire.belts, p, way, { tall: 1.1, lean: 0.9, wide: 0.2, heat: 0.5, ink: 0.7, delay: late }); rocks.throw(a.ctx.terrain, p.x, p.y + 0.1, p.z, way.x * 2, rng.range(3, 6), way.z * 2, rng.range(0.05, 0.12), SLAB, rng);
    }
  }));
  return frame;
};

// --- 4. kademe: gece namlulu dev kılıç hedefin üstüne saplanır, yıldızlara dağılır ---

const FATE: Manner = { share: 0.72, flash: 0.35, crowns: 0.3, hems: 0.3, ring: 0.55, cracks: 0.8 };
/** Kılıcın boyu (m), kahramanın önünde durduğu yer, saplanan payı, dağıldığı an (sn) */
const GIANT = { long: 8.4, ahead: 1.7, sunk: 0.16, drop: 5, breaks: 0.46 } as const;
const TITAN = cardSpec({ shape: SHAPE.sword, night: 1, ease: -2 });
/** Kılıç dağılınca gökte kalan takım yıldızı: sağa ve yukarı paylar; ilk nokta uçtur */
const OUTLINE = [[0, 0.12], [-0.05, 0.45], [0.045, 0.62], [0, 0.76], [-0.17, 0.8], [0.17, 0.79], [0.01, 0.99]] as const;
const STRINGS = [[0, 1], [1, 2], [2, 3], [3, 4], [3, 5], [3, 6]] as const;
const LIFT = ribbonSpec({ draw: 0.4, hold: 0.06, fade: 0.5, flat: 0.2, spin: 1.6, belly: 0.5 });
export const fateBlade: Stage = (a) => {
  const w = weigh(a), { fire, strike, frame } = crash(a, w, FATE), sky = cards(a), paints = paint(a), pool = sigil(a, 'night', w.radius * 1.5, widest(a) * 1.5), { rng, num } = a, size = GIANT.long * (0.72 + 0.28 * w.share), stab = a.spot(GIANT.ahead, 0, new THREE.Vector3()), top = stab.clone().addScaledVector(UP, size * (1 - GIANT.sunk)), breaks = num.impactAt + GIANT.breaks; a.end = 3.2;
  a.at(0, () => { pool.place(a.ctx.terrain, a.origin.x, a.origin.z, a.cast.seed); TITAN.axis.copy(UP).negate().addScaledVector(a.dir, 0.05).normalize(); TITAN.move.copy(TITAN.axis).multiplyScalar(GIANT.drop); TITAN.at.copy(top).sub(TITAN.move); sky.add(Object.assign(TITAN, { long: size, wide: size * 0.2, heat: 0.9, draw: num.impactAt + 0.03, hold: GIANT.breaks - 0.05, fade: 0.36 })); });
  a.at(num.impactAt, () => { const met = strike(); a.sound('sword_hit', a.origin, met ? 1 : 0.4, 0, 0.45); a.sound('sword_storm_hit', stab, 0.8, 0, 0.7); a.sound('seal_close', stab, 0.6, 0.02, 0.6); });
  a.at(breaks, () => {
    a.blast(a.origin, w.radius, 1 - FATE.share, num.push * 0.5); a.sound('seal_close', stab, 0.5, 0, 1.1); a.sound('sword_storm_hit', stab, 0.4, 0, 1.4); a.ctx.cameraFx.shake(0.2, 0.22); a.ctx.atmosphere.impulse(a.origin.x, a.origin.z, w.radius + 3, 2, 0.8); scatter(a, paints, stab, 14, 4);
    const points = OUTLINE.map(([x, y]) => stab.clone().addScaledVector(a.right, x * size).addScaledVector(UP, y * size)); constellation(a, fire.belts, sky, points, STRINGS, { size: 0.5, delay: 0, pace: 0.025, hold: 0.55, fade: 0.5, wide: 0.08 });
    for (let i = 0; i < a.count(34); i++) { const y = rng.range(0.1, 1), s = rng.range(0, TAU); p.copy(stab).addScaledVector(UP, y * size).addScaledVector(a.right, rng.range(-0.05, 0.05) * size); way.set(Math.cos(s) * rng.range(0.8, 3.6), rng.range(-1.6, 1.4), Math.sin(s) * rng.range(0.8, 3.6)); twinkle(sky, p, { size: rng.range(0.1, 0.36), draw: rng.range(0.5, 1.1), hold: 0, fade: rng.range(0.3, 0.7), spin: rng.range(-3, 3), delay: rng.range(0, 0.1), ease: 3 }, way); }
    for (let i = 0; i < 5; i++) { const r = w.radius * rng.range(0.35, 0.95); LIFT.center.copy(a.origin); LIFT.center.y += 0.2; LIFT.x.copy(a.right); LIFT.y.copy(a.dir); fire.belts.add(Object.assign(LIFT, { r0: r, r1: r * 1.2, from: rng.range(0, TAU), sweep: rng.range(2.4, 4), rise: rng.range(0.4, 1.8), width: rng.range(0.12, 0.3), heat: rng.range(0.2, 0.7), ink: 0.8, delay: i * 0.03 })); }
    embers(a, fire.dust, fire.tone, stab, 40, 7, 1, 0.6);
  });
  return (t) => { frame(t); const age = t - num.impactAt; pool.show(0.35 + 0.65 * (1 - Math.exp(-Math.max(0, age) * 7)), age < 0 ? 0 : 1 - ramp(age, 1.1, 2)); };
};
