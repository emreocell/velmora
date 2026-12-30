/** Yüklü asanın bakır halkalı kademesi: üç uydusuyla uçan yıldız yonca çizerek kapanır · üç yıldız hedefin çevresinde döner, sonra içeri çakar. */
import * as THREE from 'three';
import type { Stage } from '../act';
import { TAU, part, ramp } from '../kit';
import { SHAPE, cardSpec, cards } from './cards';
import { BURST, SIZE, flash, flight, landing, light, shatter } from './charged-staff';
import { drip, embers, puff, spire } from './flourish';
import { orb } from './orb';
import { ribbonSpec } from './ribbon';
import { sigil } from './sigil';
import { UP, paint, scatter } from './strike';

const p = new THREE.Vector3();
const way = new THREE.Vector3();
const THREE_WAYS = [0, 1, 2] as const;

// --- Birinci basamak: yonca ---

/** Uyduların yıldıza uzaklığı (m) ve dönüşü (rad/sn); çarpınca çizdikleri yaprağın yarıçapı ve hedefin ne kadar üstünde açıldığı (m), süresi, aralığı (sn) ve vuruş payı */
const TRINE = { out: 0.95, spin: 15, leaf: 1.5, high: 1.3, seconds: 0.2, gap: 0.07, share: 0.15 } as const;
const LEAF = ribbonSpec({ draw: TRINE.seconds, hold: 0.1, fade: 0.36, belly: 0.7, from: Math.PI });
/** Yaprağın iç içe üç çizgisi: yarıçap payı, en (m), ısı, mürekkep */
const LEAVES = [{ r: 1, width: 0.62, heat: 0.5, ink: 0.9 }, { r: 0.97, width: 0.24, heat: 1.9, ink: 0 }, { r: 0.62, width: 0.16, heat: 0.9, ink: 0.3 }] as const;
export const trine: Stage = (a) => {
  const l = light(a), { belts, dust, tone, star } = l, land = landing(a, l), glow = a.lamp(tone.lamp), moons = THREE_WAYS.map(() => orb(a, 'tip')), f = flight(a, l, SIZE.star * 0.9), { goal, lands, shot } = f, { rng, num } = a, turn = Math.PI / 2 + rng.range(-0.2, 0.2), heart = new THREE.Vector3(); a.end = lands + 1.7;
  const ray = (s: number, out: THREE.Vector3): THREE.Vector3 => out.copy(a.right).multiplyScalar(Math.cos(s)).addScaledVector(UP, Math.sin(s));
  a.at(lands, () => { land.hit(goal, shot.way, 1 - 3 * TRINE.share); shatter(a, l, goal, num.radius * 0.6, 8); heart.copy(goal).addScaledVector(UP, TRINE.high); });
  for (const i of THREE_WAYS) {
    const starts = lands + 0.03 + i * TRINE.gap, angle = turn + (i * TAU) / 3;
    a.at(starts, () => { for (const { r, ...look } of LEAVES) { ray(angle, LEAF.x); ray(angle + Math.PI / 2, LEAF.y); LEAF.center.copy(heart).addScaledVector(LEAF.x, TRINE.leaf * r); belts.add(Object.assign(LEAF, look, { r0: TRINE.leaf * r, r1: TRINE.leaf * r, sweep: TAU * 0.97 })); } a.sound('staff_shot', goal, 0.4, 0, 1.2 + i * 0.15); });
    a.at(starts + TRINE.seconds, () => { const met = a.blast(goal, num.radius, TRINE.share, 1) > 0; a.sound('staff_wind_hit', goal, met ? 0.7 : 0.4, 0, 1.1 + i * 0.16); embers(a, dust, tone, heart, 18, 5.5); drip(a, dust, heart, ray(angle, way).negate(), 5, 5); a.ctx.atmosphere.impulse(goal.x, goal.z, num.radius, 1, 0.35); if (met) a.kick(way, 0.008, 0.14); });
  }
  return (t, dt) => {
    const age = t - lands; f.fly(t, dt); land.frame(age); glow.position.copy(f.at); glow.intensity = flash(age, 46) + (age > 0 ? 18 * Math.exp(-Math.max(0, age - 0.4) * 7) * ramp(age, 0.1, 0.3) : 0); if (age >= 0 && age < BURST) star.show(goal, num.radius * 1.1, 0.8, { phase: 1 + age / BURST, spin: 0.4, pull: 1.2 });
    moons.forEach((m, i) => {
      if (age < 0) { p.copy(f.at).addScaledVector(ray(turn + (i * TAU) / 3 + t * TRINE.spin, way), TRINE.out); m.show(p, 0.55, 1, { spin: t * 6, pull: 0.5 }); return; }
      const k = part(age, 0.03 + i * TRINE.gap, 0.03 + i * TRINE.gap + TRINE.seconds), angle = turn + (i * TAU) / 3, s = angle + Math.PI + TAU * (1 - (1 - k) ** 2); if (k < 1) m.show(p.copy(heart).addScaledVector(ray(angle, way), TRINE.leaf).addScaledVector(ray(s, way), TRINE.leaf), 0.7, 1, { spin: t * 6, pull: 1 });
    });
  };
};

// --- İkinci basamak: yörünge ---

/** Dönme süresi (sn), hızı (rad/sn), yörüngenin başta ve sonda yarıçapı, yerden yüksekliği (m), yörünge düzleminin eğimi, kapanışın payı, içeri dalış (sn) */
const ORBIT = { seconds: 0.86, spin: 7.6, wide: 3.6, tight: 2.8, high: 2, tilt: 0.5, share: 0.7, dive: 0.12, passes: 2 } as const;
const TAIL = ribbonSpec({ draw: 0.06, hold: 0.03, fade: 0.28, belly: 0.8 });
const TAILS = [{ width: 0.95, heat: 0.45, ink: 0.9 }, { width: 0.36, heat: 1.8, ink: 0 }] as const;
const TAIL_GAP = 0.055;
const COPPER = ribbonSpec({ draw: 0.3, fade: 0.25, belly: 0.5, ink: 0.7 });
const DIVE = ribbonSpec({ sweep: 0, draw: 0.1, hold: 0.05, fade: 0.32, belly: 0.8 });
const RUNE = cardSpec({ shape: SHAPE.star, draw: 0.1, hold: 0.1, fade: 0.5 });
export const orbitals: Stage = (a) => {
  const l = light(a), { belts, dust, tone } = l, paints = paint(a), sky = cards(a), land = landing(a, l), glow = a.lamp(tone.lamp), stars = THREE_WAYS.map(() => orb(a, 'star')), hub = orb(a, 'tip'), wave = sigil(a, 'blaze', 9.5), seal = sigil(a, 'chalk', 6), f = flight(a, l, SIZE.well), { goal, lands, shot } = f, { rng, num } = a, heart = new THREE.Vector3(), starts = lands + 0.05, closes = starts + ORBIT.seconds, turn = rng.range(0, TAU), X = a.right.clone().addScaledVector(UP, ORBIT.tilt * 0.4).normalize(), Y = a.dir.clone().addScaledVector(UP, ORBIT.tilt).normalize(); a.end = closes + 2; let next = starts;
  const radius = (t: number): number => ORBIT.wide * ramp(t, starts, starts + 0.12) - (ORBIT.wide - ORBIT.tight) * part(t, starts, closes) - ORBIT.tight * part(t, closes - ORBIT.dive, closes) ** 2;
  const angle = (t: number, i: number): number => turn + (i * TAU) / 3 + ORBIT.spin * (t - starts) * (1 + 0.35 * part(t, starts, closes));
  const place = (t: number, i: number, out: THREE.Vector3): THREE.Vector3 => out.copy(heart).addScaledVector(X, Math.cos(angle(t, i)) * radius(t)).addScaledVector(Y, Math.sin(angle(t, i)) * radius(t));
  a.at(lands, () => {
    land.hit(goal, shot.way, 0.14, 0); shatter(a, l, goal, 2, 6); heart.copy(land.base); heart.y += ORBIT.high; wave.place(a.ctx.terrain, heart.x, heart.z, a.cast.seed); seal.place(a.ctx.terrain, heart.x, heart.z, a.cast.seed);
    for (const [r, width, sweep] of [[1, 0.13, -6.2], [0.62, 0.08, 6.2], [1.22, 0.07, 5.2]] as const) { COPPER.center.copy(heart); COPPER.x.copy(X); COPPER.y.copy(Y); belts.add(Object.assign(COPPER, { r0: ORBIT.wide * r, r1: ORBIT.tight * r, from: turn, sweep, width, heat: 0.6, hold: ORBIT.seconds - 0.3, spin: -sweep * 0.2 })); }
  });
  for (let n = 0; n < ORBIT.passes; n++) a.at(starts + ((n + 1) / (ORBIT.passes + 1)) * ORBIT.seconds, () => { const met = a.blast(land.base, num.radius, (1 - 0.14 - ORBIT.share) / ORBIT.passes, -2) > 0; a.sound('sword_swing', heart, 0.8, 0, 1.1 + n * 0.2); a.sound('staff_wind_hit', heart, met ? 0.6 : 0.3, 0, 1 + n * 0.2); a.ctx.atmosphere.impulse(heart.x, heart.z, ORBIT.wide + 1.5, 1.3, 0.4); });
  a.at(closes - ORBIT.dive, () => { for (const i of THREE_WAYS) { place(closes - ORBIT.dive, i, p); DIVE.center.copy(p); DIVE.x.subVectors(heart, p); const long = DIVE.x.length(); DIVE.x.divideScalar(long); DIVE.y.copy(UP); belts.add(Object.assign(DIVE, { r0: long, r1: 0.35, width: 0.9, heat: 1.1, ink: 0.6 })); } a.sound('staff_shot', heart, 0.9, 0, 0.9); });
  a.at(closes, () => {
    const met = a.blast(land.base, num.radius, ORBIT.share) > 0; shatter(a, l, heart, num.radius * 0.5, 6);
    for (const i of THREE_WAYS) for (const [long, width, heat, ink] of [[5.6, 1.1, 0.5, 0.9], [4.9, 0.4, 2, 0]] as const) { const s = Math.PI / 2 + (i * TAU) / 3 + rng.range(-0.05, 0.05); DIVE.center.copy(heart); DIVE.x.copy(a.right).multiplyScalar(Math.cos(s)).addScaledVector(UP, Math.sin(s) * (i ? 0.45 : 1)).normalize(); DIVE.y.copy(DIVE.x).cross(a.dir); belts.add(Object.assign(DIVE, { r0: long, r1: 0.5, width, heat, ink, hold: 0.09, fade: 0.42 })); }
    a.sound('seal_close', heart, 1, 0, 0.85); a.sound('staff_hit', heart, met ? 1 : 0.5, 0, 0.62); a.ctx.atmosphere.impulse(heart.x, heart.z, num.radius + 3, 2.2, 0.8); a.mark({ kind: 'cut', x: heart.x, z: heart.z, radius: 2.1, strength: 0.5 });
    for (const i of THREE_WAYS) for (let k = 0; k < 7; k++) { const s = angle(closes, i) + Math.PI + rng.range(-0.3, 0.3), r = 0.8 + k * 0.75; way.copy(a.right).multiplyScalar(Math.cos(s)).addScaledVector(a.dir, Math.sin(s)); p.copy(land.base).addScaledVector(way, r); p.y = a.ground(p.x, p.z); spire(a, belts, p, way, { tall: 2.7 - k * 0.24, lean: 0.5 + k * 0.12, wide: 0.42, heat: rng.range(0.5, 1.2), delay: k * 0.022 }); } // yıldızlar karşıya geçer, üç yöne dil bırakır
    for (let i = 0; i < a.count(20); i++) { const s = rng.range(0, TAU); RUNE.at.copy(heart); RUNE.move.set(Math.cos(s), rng.range(-0.3, 0.8), Math.sin(s)).multiplyScalar(rng.range(1.5, 4.5)); const size = rng.range(0.12, 0.3); sky.add(Object.assign(RUNE, { long: size, wide: size, draw: rng.range(0.4, 0.8), hold: 0, spin: rng.range(-3, 3), ease: 3 })); }
    scatter(a, paints, land.base, 34, 5); puff(a, dust, land.base, 24, 0.8, 8, 1.2); if (met) { a.kick(UP, 0.02, 0.34); a.ctx.cameraFx.shake(0.34, 0.3); a.ctx.cameraFx.punch(3, 0.26); }
  });
  return (t, dt) => {
    const age = t - lands, after = t - closes; f.fly(t, dt); land.frame(age); if (age < 0) { glow.position.copy(f.at); glow.intensity = 14; return; }
    glow.position.copy(heart); glow.intensity = after < 0 ? 22 : 100 * Math.exp(-after * 7); hub.show(heart, after < 0 ? 0.8 + part(t, starts, closes) : 2.6 * Math.exp(-after * 6), after < 0 ? 0.7 : Math.exp(-after * 10), { spin: t * 3, pull: 1.4 }); seal.show(0.75 * ramp(t, starts, starts + 0.2), after < 0 ? 0.75 : Math.exp(-after * 7)); if (after >= 0) wave.show(7 * (1 - Math.exp(-after * 5)), Math.exp(-after * 3));
    if (after >= 0) { if (after < BURST) stars[0]!.show(heart, num.radius * 0.75, 0.7, { phase: 1 + after / BURST, spin: turn, pull: 2.4 }); return; }
    stars.forEach((s, i) => { place(t, i, p); s.show(p, 1.6, ramp(t, starts, starts + 0.1), { phase: 0.4, spin: -t * 8 + i, pull: 0.2 }); if (rng.next() < 0.5) embers(a, dust, tone, p, 2, 2, 0.5); });
    for (; next <= Math.min(t, closes - 0.14); next += TAIL_GAP) for (const i of THREE_WAYS) for (const look of TAILS) { TAIL.center.copy(heart); TAIL.x.copy(X); TAIL.y.copy(Y); const r = radius(next), s = angle(next, i); if (r > ORBIT.tight * 0.8) belts.add(Object.assign(TAIL, look, { r0: r, r1: r, from: s - 0.95, sweep: 1.1 })); }
  };
};
