/** Yüklü asanın üst kademeleri: otu ve kristali yutan kara kuyu · halkasıyla doğup çöken küçük gezegen. */
import * as THREE from 'three';
import type { Stage } from '../act';
import { MOTE, TAU, debris, part, ramp } from '../kit';
import { SHAPE, cardSpec, cards } from './cards';
import { BURST, PULL, SIZE, flight, light, shatter } from './charged-staff';
import { embers, puff, spire } from './flourish';
import { twinkle } from './heavens';
import { orb } from './orb';
import { ribbonSpec } from './ribbon';
import { sigil } from './sigil';
import { UP, paint, scatter } from './strike';

const p = new THREE.Vector3();
const q = new THREE.Vector3();
const way = new THREE.Vector3();
const ring = (s: number, out: THREE.Vector3): THREE.Vector3 => out.set(Math.cos(s), 0, Math.sin(s));
const SPREAD = 5;

// --- 3. kademe: kuyu ---

/** Çekme süresi (sn), çekiş sayısı ve toplam payı; karanlığın yerden yüksekliği ve yarıçapı (m), kapanınca kalan kristal tacın boyu (m) */
interface Well { pull: number; beats: number; share: number; high: number; size: number; crown: number; shards: number }
const BRIEF: Well = { pull: 0.46, beats: 2, share: 0.5, high: 2.1, size: 2.9, crown: 2.7, shards: 8 };
const DEEP: Well = { pull: 1.1, beats: 3, share: 0.45, high: 3, size: 4.7, crown: 4.6, shards: 22 };
const SWIRL_GAP = 0.05;
/** Yerden kalkıp dönerek karanlığa çekilen tebeşir halkası */
const SWIRL = ribbonSpec({ hold: 0.06, fade: 0.34, spin: 2.4, belly: 0.5 });
const FILINGS = 5;
const SHARD = cardSpec({ shape: SHAPE.crystal, hold: 0, fade: 0.08 });
const CROWN = cardSpec({ shape: SHAPE.crystal, draw: 0.13, fade: 0.5, ease: 4 });
const CROWNS = 11;
const wellspring = (s: Well): Stage => (a) => {
  const l = light(a), { belts, dust, tone, star } = l, paints = paint(a), glass = cards(a), pit = orb(a, 'well'), seal = sigil(a, 'chalk', 7.6), wave = sigil(a, 'blaze', 9.5), core = orb(a, 'tip'), glow = a.lamp(tone.lamp), { rng, num } = a, f = flight(a, l, SIZE.star), { goal, lands, shot } = f, base = new THREE.Vector3(), heart = new THREE.Vector3(), closes = lands + s.pull; a.end = closes + 2.2; let next = lands + 0.02, met = false;
  /** `r` dış yarıçap, m; kuşak dönerek karanlığa yükselir */
  const swirl = (r: number, draw: number, sweep: number, wide: number): void => {
    const b = rng.range(0, TAU), low = rng.range(0.15, 0.6); SWIRL.center.copy(base).setY(base.y + low); SWIRL.x.set(Math.cos(b), rng.range(-0.06, 0.06), Math.sin(b)).normalize(); SWIRL.y.set(-Math.sin(b), rng.range(-0.06, 0.06), Math.cos(b)).normalize();
    belts.add(Object.assign(SWIRL, { r0: r, r1: r * rng.range(0.12, 0.4), from: 0, sweep, rise: -(heart.y - base.y - low) * rng.range(0.5, 1), width: wide, heat: rng.range(0.3, 1), ink: rng.range(0.3, 0.9), draw }));
  };
  a.at(lands, () => {
    base.copy(goal).setY(a.ground(goal.x, goal.z)); heart.copy(base).setY(Math.max(base.y + s.high, goal.y)); seal.place(a.ctx.terrain, base.x, base.z, a.cast.seed); wave.place(a.ctx.terrain, base.x, base.z, a.cast.seed);
    a.impact(goal); a.sound('seal_chalk', base, 1, 0, 0.8); a.sound('storm_gather', heart, 0.7, 0.05, 1.5); embers(a, dust, tone, goal, 40, 6); a.kick(shot.way, 0.014, 0.25);
    for (let i = 0; i < a.count(s.shards); i++) { // kristaller topraktan sökülüp karanlığa düşer
      const b = (i / s.shards) * TAU + rng.range(-0.3, 0.3), long = rng.range(0.5, 1.3); ring(b, way); SHARD.at.copy(base).addScaledVector(way, num.radius * rng.range(0.45, 0.95)); SHARD.at.y = a.ground(SHARD.at.x, SHARD.at.z) - 0.2; SHARD.move.subVectors(heart, SHARD.at).multiplyScalar(0.9); SHARD.axis.copy(SHARD.move).normalize(); const late = rng.range(0, 0.55) * s.pull;
      glass.add(Object.assign(SHARD, { long, wide: long * 0.2, delay: late, draw: s.pull * 0.96 - late, ease: -2.4, heat: 0.6, night: rng.next() < 0.5 ? 0.8 : 0.3 }));
    }
  });
  for (let i = 0; i < s.beats; i++) a.at(lands + (i / s.beats) * s.pull, () => {
    met = a.blast(base, num.radius, s.share / s.beats, -num.push) > 0 || met; a.ctx.atmosphere.impulse(base.x, base.z, num.radius + 2, -1.7, 0.5); a.sound('staff_wind_hit', heart, 0.5 + i * 0.12, 0, 0.8 + i * 0.14); if (met) a.kick(UP, 0.006, 0.12);
    for (let k = 0; k < 2; k++) swirl(num.radius * (0.95 - k * 0.2), 0.42, 5.2, 0.6);
  });
  a.at(closes, () => {
    met = a.blast(base, num.radius, 1 - s.share, num.push * 0.8) > 0 || met; shatter(a, l, heart, num.radius * 0.6, 8); a.sound('seal_close', heart, 1, 0, 0.75); a.sound('staff_hit', heart, met ? 1 : 0.5, 0, 0.6); a.sound('sword_block', base, 0.5, 0.02, 1.5); a.ctx.atmosphere.impulse(base.x, base.z, num.radius + 3, 2.2, 0.8);
    for (let i = 0; i < CROWNS; i++) { // kapanan karanlığın yerinde dışa yatık kristal taç kalır; öndekiler kısadır, hedef görünür
      const b = ((i + rng.range(-0.25, 0.25)) / CROWNS) * TAU, big = i % 3 === 0; ring(b, way); const long = s.crown * (big ? rng.range(0.85, 1.15) : rng.range(0.4, 0.7)) * (way.dot(a.dir) < -0.3 ? 0.45 : 1); p.copy(base).addScaledVector(way, num.radius * (big ? 0.24 : 0.4)); p.y = a.ground(p.x, p.z); CROWN.axis.copy(way).multiplyScalar(rng.range(0.35, 0.75)).add(UP).normalize(); CROWN.at.copy(p).addScaledVector(CROWN.axis, -long); CROWN.move.copy(CROWN.axis).multiplyScalar(long * 0.86); const late = rng.range(0, 0.05);
      glass.add(Object.assign(CROWN, { long, wide: long * rng.range(0.17, 0.25), delay: late, hold: rng.range(0.5, 0.75), heat: 0.65, night: i % 2 ? 0.85 : 0.35 })); spire(a, belts, p, way, { tall: rng.range(0.7, 1.7), lean: rng.range(0.6, 1.5), wide: 0.26, heat: rng.range(0.4, 1.2), delay: late });
    }
    a.mark({ kind: 'cut', x: base.x, z: base.z, radius: 2.2, strength: 0.5 }); scatter(a, paints, base, 36, 5); puff(a, dust, base, 26, 0.8, 9, 1.4); embers(a, dust, tone, base, 40, 8, 0.8, 2); if (met) { a.kick(UP, 0.02, 0.36); a.ctx.cameraFx.shake(0.36, 0.3); a.ctx.cameraFx.punch(3, 0.26); }
  });
  return (t, dt) => {
    f.fly(t, dt); const age = t - lands, after = t - closes, pull = part(t, lands, closes); glow.position.copy(age < 0 ? f.at : heart); glow.intensity = age < 0 ? 14 : after < 0 ? 26 + 20 * pull : 120 * Math.exp(-after * 6); if (age < 0) return;
    if (after < 0) for (; next <= Math.min(t, closes - 0.16); next += SWIRL_GAP) {
      swirl(num.radius * rng.range(0.4, 1), rng.range(0.24, 0.36), rng.range(1.8, 3.6), rng.range(0.1, 0.36));
      for (let i = 0; i < a.count(FILINGS); i++) { const b = rng.range(0, TAU), e = num.radius * rng.range(0.4, 1), v = e * 1.4; ring(b, q); MOTE.straw.roll = b; MOTE.straw.size = 0.24; if (i % 2) dust.fling(MOTE.straw, base.x + q.x * e, base.y + rng.range(0.1, 0.6), base.z + q.z * e, -q.x * v - q.z * 3, rng.range(1.5, 4), -q.z * v + q.x * 3, rng.range(0.4, 0.7)); else embers(a, dust, tone, p.copy(base).addScaledVector(q, e), 1, 2.5, 2.4); } MOTE.straw.size = 0.4;
    }
    seal.show(0.25 + 0.75 * ramp(age, 0, 0.25) - 0.35 * pull, after < 0 ? 0.8 + 0.35 * pull : Math.exp(-after * 9)); const open = ramp(age, 0, 0.16), shut = part(t, closes - 0.09, closes); // son anda bir noktaya kapanır
    if (after < 0) pit.show(heart, s.size * (0.4 + 0.6 * open) * (1 + 0.05 * Math.sin(t * 31)) * (1 - 0.8 * shut), open, { phase: pull, pull: PULL }); else if (after < BURST) star.show(heart, num.radius * 0.8, 0.6, { phase: 1.1 + 0.9 * (after / BURST), spin: t * 0.8, pull: 0 });
    if (after >= 0 || shut > 0) core.show(heart, after < 0 ? 2 * shut : 2.6 * Math.exp(-after * 6), after < 0 ? shut : Math.exp(-after * 11), { spin: -t * 2, pull: PULL + 0.1 }); if (after >= 0) wave.show(num.radius * 1.2 * (1 - Math.exp(-after * SPREAD)), 1.05 * Math.exp(-after * 3));
  };
};
export const briefWell = wellspring(BRIEF);
export const deepWell = wellspring(DEEP);

// --- 4. kademe: gezegen ---

/** Uçarkenki ve büyüyünceki disk yarıçapı (m; gezegen bunun .42'sidir), doğma, bekleme ve çökme süreleri (sn), yerden yükseklik (m), ara çekişler ve payları */
interface World { seedling: number; size: number; grow: number; waits: number; folds: number; high: number; beats: number; beat: number; first: number }
const MOONLET: World = { seedling: 1.9, size: 3.6, grow: 0.12, waits: 0.12, folds: 0.2, high: 1.7, beats: 0, beat: 0, first: 0.5 };
const PLANET: World = { seedling: 1.7, size: 6.4, grow: 0.3, waits: 0.42, folds: 0.26, high: 3.3, beats: 2, beat: 0.13, first: 0.16 };
/** Kırılan halka: parça sayısı ve düzleminin eğimi */
const SHELL = ribbonSpec({ draw: 0.14, hold: 0.12, fade: 0.5, belly: 0.5 });
const SHELLS = 6;
const TILT = 0.4;
const BEAM = ribbonSpec({ sweep: 0, draw: 0.12, hold: 0.05, fade: 0.4, belly: 0.3 });
const NIGHT_ROCK = new THREE.Color('#3b3550');
const planetfall = (s: World): Stage => (a) => {
  const l = light(a, 'planet'), { belts, dust, tone, star: world } = l, paints = paint(a), sky = cards(a), rocks = debris(a), star = orb(a, 'star'), core = orb(a, 'tip'), pool = sigil(a, 'night', a.num.radius * 1.15), wave = sigil(a, 'blaze', 9.5), glow = a.lamp(tone.lamp), { rng, num } = a, f = flight(a, l, s.seedling, 1), { goal, lands, shot } = f, base = new THREE.Vector3(), heart = new THREE.Vector3(), at = new THREE.Vector3(), folds = lands + s.grow + s.waits, bursts = folds + s.folds, turn = rng.range(0, TAU); a.end = bursts + 2.1; let met = false;
  a.at(lands, () => {
    base.copy(goal).setY(a.ground(goal.x, goal.z)); heart.copy(base).setY(Math.max(base.y + s.high, goal.y)); pool.place(a.ctx.terrain, base.x, base.z, a.cast.seed); wave.place(a.ctx.terrain, base.x, base.z, a.cast.seed); a.impact(goal); met = a.blast(base, num.radius, s.first, -2) > 0; a.sound('staff_hit', goal, met ? 0.9 : 0.5, 0, 0.8); a.sound('seal_chalk', heart, 0.8, 0, 0.6); a.sound('storm_gather', heart, 0.6, 0.05, 1.1);
    a.kick(shot.way, 0.016, 0.26); a.ctx.cameraFx.shake(0.14, 0.16); shatter(a, l, goal, num.radius * 0.5, 7); a.ctx.atmosphere.impulse(base.x, base.z, num.radius + 1, -1.5, 0.6); scatter(a, paints, base, 14, 3.4);
    for (let i = 0; i < a.count(s.beats ? 22 : 12); i++) { ring(rng.range(0, TAU), way); p.copy(base).addScaledVector(way, num.radius * rng.range(0.3, 1)); p.y = a.ground(p.x, p.z) + 0.2; q.subVectors(heart, p).multiplyScalar(rng.range(0.5, 0.9)); twinkle(sky, p, { size: rng.range(0.14, 0.34), delay: rng.range(0, s.grow + s.waits * 0.5), draw: s.waits + s.folds * 0.6, hold: 0, fade: 0.1, spin: rng.range(-2, 2), ease: -2 }, q); } // yıldızlar yerden gezegene düşer
  });
  for (let i = 0; i < s.beats; i++) a.at(lands + s.grow + (i / s.beats) * s.waits, () => { met = a.blast(base, num.radius, s.beat, -num.push) > 0 || met; a.ctx.atmosphere.impulse(base.x, base.z, num.radius + 2, -1.8, 0.5); a.sound('staff_wind_hit', heart, 0.6, 0, 0.6 + i * 0.12); a.ctx.cameraFx.shake(0.1, 0.14); puff(a, dust, base, 10, num.radius * 0.7, -5, 0.5); });
  a.at(folds, () => { a.sound('seal_close', heart, 0.7, 0, 1.5); a.ctx.atmosphere.impulse(base.x, base.z, num.radius + 2, -2.2, 0.3); });
  a.at(bursts, () => {
    met = a.blast(base, num.radius, 1 - s.first - s.beats * s.beat) > 0 || met; shatter(a, l, heart, num.radius * 0.7, 9); a.sound('seal_close', heart, 1, 0, 0.6); a.sound('sword_storm_hit', heart, 0.7, 0, 0.8); a.sound('staff_hit', base, met ? 1 : 0.5, 0, 0.5); a.ctx.atmosphere.impulse(base.x, base.z, num.radius + 3, 2.4, 0.9); a.mark({ kind: 'cut', x: base.x, z: base.z, radius: 2.3, strength: 0.6 });
    way.copy(a.right).addScaledVector(UP, -TILT).normalize(); q.copy(a.dir).addScaledVector(UP, 0.3).normalize();
    for (let i = 0; i < SHELLS; i++) { const r = s.size * rng.range(0.55, 0.85); SHELL.center.copy(heart); SHELL.x.copy(way); SHELL.y.copy(q); belts.add(Object.assign(SHELL, { r0: r, r1: r * rng.range(1.1, 1.5), from: turn + (i / SHELLS) * TAU, sweep: rng.range(0.5, 1.2), rise: rng.range(-0.4, 0.4), width: s.size * rng.range(0.05, 0.13), heat: rng.range(0.4, 1), ink: 0.7, spin: 1.8, delay: i * 0.012 })); } // halka parça parça açılır
    for (const y of [1, -1]) for (const [width, heat, ink] of [[0.8, 0.4, 0.9], [0.26, 2, 0]] as const) { BEAM.center.copy(heart); BEAM.x.copy(a.right).multiplyScalar(TILT * y).addScaledVector(UP, y).normalize(); BEAM.y.copy(a.right); belts.add(Object.assign(BEAM, { r0: y > 0 ? s.size * 0.95 : heart.y - base.y, r1: 0, width, heat, ink })); }
    for (let i = 0; i < a.count(s.beats ? 34 : 20); i++) { ring(rng.range(0, TAU), way).multiplyScalar(rng.range(1.5, num.radius)); way.y = rng.range(-1.2, 1.8); twinkle(sky, p.copy(heart).addScaledVector(way, 0.1), { size: rng.range(0.12, 0.42), draw: rng.range(0.5, 1), hold: 0, fade: rng.range(0.3, 0.8), spin: rng.range(-3, 3), ease: 3 }, way); }
    for (let i = 0; i < a.count(s.beats ? 26 : 14); i++) { ring(rng.range(0, TAU), way); const v = rng.range(2, 6); rocks.throw(a.ctx.terrain, heart.x + way.x * 0.6, heart.y + rng.range(-0.5, 0.5), heart.z + way.z * 0.6, way.x * v, rng.range(0, 5), way.z * v, 0.06 + 0.2 * rng.next() ** 2, NIGHT_ROCK, rng); }
    for (let i = 0; i < 12; i++) { ring((i / 12) * TAU + turn, way); p.copy(base).addScaledVector(way, num.radius * rng.range(0.4, 0.75)); p.y = a.ground(p.x, p.z); spire(a, belts, p, way, { tall: rng.range(0.8, 1.9), lean: rng.range(0.7, 1.5), wide: 0.28, heat: rng.range(0.4, 1.1) }); }
    puff(a, dust, base, 22, 0.8, 8, 1.2); a.kick(UP, 0.024, 0.38); a.ctx.cameraFx.shake(0.4, 0.34); a.ctx.cameraFx.punch(3.4, 0.28);
  });
  return (t, dt) => {
    f.fly(t, dt); const age = t - lands, after = t - bursts, grown = ramp(age, 0, s.grow), late = part(t, folds, bursts); glow.position.copy(age < 0 ? f.at : heart); glow.intensity = age < 0 ? 12 : after < 0 ? 18 + 24 * late : 100 * Math.exp(-after * 7); if (age < 0) return;
    if (after < 0) world.show(at.lerpVectors(goal, heart, grown), s.seedling + (s.size - s.seedling) * grown, 1, { phase: 1 + late, pull: PULL * (0.4 + 0.6 * grown) }); else if (after < BURST) star.show(heart, num.radius * 0.8, 0.6, { phase: 1 + after / BURST, spin: turn, pull: PULL });
    if (late > 0) core.show(heart, after < 0 ? 0.6 + 2 * late ** 2 : 2.6 * Math.exp(-after * 6), after < 0 ? late ** 2 : Math.exp(-after * 11), { spin: t * 2, pull: PULL + 1.2 }); if (after >= 0) wave.show(num.radius * 1.25 * (1 - Math.exp(-after * SPREAD)), 0.8 * Math.exp(-after * 3.4));
    pool.show(0.3 + 0.55 * grown - 0.25 * late * (after < 0 ? 1 : 0) + (after < 0 ? 0 : 0.15), after < 0 ? 0.95 * grown : 1 - ramp(after, 0.8, 1.7));
  };
};
export const moonletFall = planetfall(MOONLET);
export const planetFall = planetfall(PLANET);
