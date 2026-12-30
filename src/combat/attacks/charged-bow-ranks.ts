/** Yüklü yayın kademeleri: çift halkalı ağır ok · hedefte kalkan hortum · üçe ayrılıp birleşen tüylü ok · hedefin ardında açılıp çarpan turna kanatları. */
import * as THREE from 'three';
import type { Act, Stage } from '../act';
import { MOTE, TAU } from '../kit';
import { SHAPE, cardSpec, cards, type Cards } from './cards';
import { SEEN, beam, dart, hoop, light, line, pierce, twine, type Line } from './charged-bow';
import { shatter } from './charged-staff';
import { drip, embers, puff, spire } from './flourish';
import { orb } from './orb';
import { ribbonSpec } from './ribbon';
import { UP } from './strike';

const p = new THREE.Vector3();
const q = new THREE.Vector3();
const way = new THREE.Vector3();
/** Hedefin ayağı: süs yerden kalkacaksa kalbin altındaki toprak */
const footOf = (a: Act, l: Line, out: THREE.Vector3): THREE.Vector3 => out.copy(l.heart).setY(Math.max(a.ground(l.heart.x, l.heart.z), l.heart.y - 1.6));

// --- 1. kademe, ikinci basamak: ağır ok iç içe iki halka açar, ışık haçı bırakır ---

const LOOP = ribbonSpec({ draw: 0.2, hold: 0.12, fade: 0.42, belly: 0.7, ink: 0.7 });
/** Hedefteki iki halka: yarıçap (m), en (m), ısı, eğiklik, gecikme (sn) */
const LOOPS = [{ r: 2.2, width: 0.85, heat: 0.15, tilt: 0.35, delay: 0 }, { r: 2.1, width: 0.24, heat: 1.1, tilt: 0.35, delay: 0.02 }, { r: 1.3, width: 0.5, heat: 0.4, tilt: -0.5, delay: 0.05 }] as const;
const RAY = ribbonSpec({ sweep: 0, draw: 0.1, hold: 0.06, fade: 0.36, belly: 0.3 });
/** Haçın kolları: sağ, sol, üst, alt boyu, m */
const CROSS = [3.4, 3.1, 2.6, 1.5] as const;
export const ironShaft: Stage = (a) => {
  const paints = light(a), { belts, dust, tone } = paints, l = line(a), { rng, num } = a, fly = dart(a, paints, l, 0.7, 60), core = orb(a, 'tip'), burst = orb(a, 'star'), seen = Math.min(SEEN, l.length);
  a.at(0, () => { a.sound('sword_wind_cast', a.origin, 0.6, 0, 0.8); beam(a, paints, l, seen, 1.3, 0.14); for (let i = 0; i < 5; i++) { const at = 1.8 + i * i * 1.3; if (at < seen) hoop(a, paints, l, p.copy(l.from).addScaledVector(l.way, at), 0.75 + i * 0.12, i * 0.015); } });
  a.at(num.impactAt, () => { pierce(a, paints, l, 1, 0.03); a.ctx.cameraFx.punch(3, 0.24); a.ctx.atmosphere.impulse(l.heart.x, l.heart.z, 4.5, 2.2, 0.8); });
  a.at(l.meets, () => {
    for (const { r, tilt, ...look } of LOOPS) { LOOP.center.copy(l.heart); LOOP.x.copy(l.side).addScaledVector(l.way, tilt).normalize(); LOOP.y.copy(l.top); belts.add(Object.assign(LOOP, look, { r0: r * 0.7, r1: r * 1.15, from: rng.range(0, TAU), sweep: Math.sign(tilt) * 6.1, spin: tilt * 2 })); }
    CROSS.forEach((long, i) => { RAY.center.copy(l.heart); RAY.x.copy(i < 2 ? l.side : l.top).multiplyScalar(i % 2 ? -1 : 1); RAY.y.copy(i < 2 ? l.top : l.side); for (const [width, heat, ink] of [[0.7, 0.2, 0.7], [0.26, 1.5, 0]] as const) belts.add(Object.assign(RAY, { r0: long, r1: rng.range(-0.05, 0.05), width, heat, ink })); drip(a, dust, p.copy(l.heart).addScaledVector(RAY.x, long * 0.6), RAY.x, 6, 6, 0.05); });
    footOf(a, l, q); puff(a, dust, q, 12, 0.4, 5); embers(a, dust, tone, l.heart, 40, 8, 0.8, 0.4); for (let i = 0; i < 9; i++) { const s = rng.range(0, TAU); way.set(Math.cos(s), 0, Math.sin(s)); spire(a, belts, p.copy(q).addScaledVector(way, 0.7), way, { tall: rng.range(0.8, 1.9), lean: 1, wide: 0.22, heat: 0.7 }); }
  });
  return (t) => { fly(t); const age = t - l.meets; if (age < 0) return; core.show(l.heart, 2.4, 1.1 * Math.exp(-age * 7), { spin: 0.2, pull: 1.4 }); if (age < 0.5) burst.show(l.heart, 3, 0.9, { phase: 1 + age / 0.5, spin: 0.4, pull: 1.2 }); };
};

// --- 2. kademe, ilk basamak: burgu yolda genişler, hedefte hortum olup kalkar ---

const COIL = ribbonSpec({ draw: 0.2, hold: 0.12, fade: 0.4, belly: 0.75 });
/** Yoldaki üç kol: burgu sıklığı (rad/m) ve hedefteki yarıçapı (m) */
const COILS = { count: 3, pitch: 0.8, wide: 1.25 } as const;
/** Hortum: ara halkaları, ana kolları ve turu, boyu, dipteki ve tepedeki yarıçapı (m), ikinci vuruşun payı, anı (sn) ve yarıçapı (m) */
const GYRE = { rows: 6, arms: 4, turns: 1.4, tall: 4.2, foot: 0.45, top: 1.7, share: 0.22, at: 0.3, radius: 1.8 } as const;
const WHIRL = ribbonSpec({ draw: 0.2, hold: 0.16, fade: 0.4, belly: 0.6 });
export const gyreShaft: Stage = (a) => {
  const paints = light(a), { belts, dust, tone } = paints, l = line(a), { rng, num } = a, fly = dart(a, paints, l), base = footOf(a, l, new THREE.Vector3()), far = Math.min(SEEN, l.from.distanceTo(l.heart));
  a.at(0, () => {
    a.sound('sword_wind_cast', a.origin, 0.7, 0, 1.2); beam(a, paints, l, Math.min(SEEN, l.length), 0.42, 0.1);
    for (let i = 0; i < COILS.count; i++) { COIL.center.copy(l.from).addScaledVector(l.way, 0.8); COIL.x.copy(l.side); COIL.y.copy(l.top); belts.add(Object.assign(COIL, { r0: 0.15, r1: COILS.wide, from: (i / COILS.count) * TAU, sweep: COILS.pitch * far, rise: 0.8 - far, width: 0.4 - i * 0.09, heat: 0.4 + i * 0.35, ink: 0.7 - i * 0.2, spin: 3 })); }
  });
  a.at(num.impactAt, () => { pierce(a, paints, l, 1 - GYRE.share, 0.022); });
  a.at(l.meets, () => {
    a.sound('sword_wind_hit', l.heart, 0.9, 0, 0.9); a.ctx.atmosphere.impulse(base.x, base.z, 4, -2, 0.5);
    for (let i = 0; i < GYRE.rows; i++) { const k = i / (GYRE.rows - 1), r = GYRE.foot + (GYRE.top - GYRE.foot) * k ** 1.4; WHIRL.center.copy(base).addScaledVector(UP, 0.1 + GYRE.tall * k); WHIRL.center.addScaledVector(l.side, 0.25 * Math.sin(k * 5)); WHIRL.x.copy(l.side); WHIRL.y.copy(l.way); belts.add(Object.assign(WHIRL, { r0: r * 0.85, r1: r * 1.15, from: rng.range(0, TAU), sweep: -rng.range(3, 5), rise: -rng.range(0.5, 1), width: rng.range(0.16, 0.34) * (0.6 + 0.6 * k), heat: rng.range(0.3, 1.1), ink: rng.range(0.2, 0.8), spin: -7, delay: k * 0.16 })); }
    for (let i = 0; i < GYRE.arms; i++) { WHIRL.center.copy(base); WHIRL.x.copy(l.side); WHIRL.y.copy(l.way); belts.add(Object.assign(WHIRL, { r0: GYRE.foot, r1: GYRE.top * rng.range(0.9, 1.15), from: (i / GYRE.arms) * TAU, sweep: -GYRE.turns * TAU, rise: GYRE.tall * rng.range(0.92, 1.05), width: i % 2 ? 0.3 : 0.62, heat: i % 2 ? 1.1 : 0.35, ink: i % 2 ? 0.1 : 0.85, spin: -5, delay: i * 0.02 })); } // dipten tepeye dolanan ana kollar
  });
  a.at(l.meets + GYRE.at, () => {
    a.blast(l.heart, GYRE.radius, GYRE.share, 0); a.ctx.atmosphere.impulse(base.x, base.z, 4.5, 2.4, 0.8); embers(a, dust, tone, base, 26, 5, 1.6, 0.6); puff(a, dust, base, 12, 0.6, 4, 1.8);
    for (let i = 0; i < a.count(26); i++) { const s = rng.range(0, TAU), r = rng.range(0.4, 1.4), v = rng.range(3, 6), bit = i % 4 ? MOTE.straw : MOTE.leaf; bit.roll = s; dust.fling(bit, base.x + Math.cos(s) * r, base.y + rng.range(0.2, 2.6), base.z + Math.sin(s) * r, -Math.sin(s) * v, rng.range(2, 6), Math.cos(s) * v, rng.range(0.8, 1.6)); }
  });
  return fly;
};

// --- 3. kademe, ilk basamak: ok yolda üçe ayrılır, hedefte birleşir ---

/** Üç yolun açıldığı yön (rad, 0 sağ) ve kamburu, m */
const PATHS = [{ turn: Math.PI / 2, bulge: 1.5 }, { turn: -0.25, bulge: 1.9 }, { turn: Math.PI + 0.25, bulge: 1.9 }] as const;
/** Üç vuruşun payları, araları (sn) ve yola serpilen tüy sayısı */
const TRINE = { shares: [0.4, 0.3, 0.3], gap: 0.06, plumes: 4, draw: 0.13 } as const;
const TRACK = ribbonSpec({ sweep: 0, belly: 0.7 });
const TRACKS = [{ width: 0.62, heat: 0.45, ink: 0.85, hold: 0.12, fade: 0.44 }, { width: 0.22, heat: 1.6, ink: 0, hold: 0.1, fade: 0.32 }] as const;
const PLUME = cardSpec({ shape: SHAPE.feather, draw: 0.16, ease: 3 });
/** Hedefte açılan tüy tacı: tüy sayısı ve boyu, m */
const CREST = { n: 9, tall: 2.3 } as const;
export const featherSplit: Stage = (a) => {
  const paints = light(a), { belts, dust, tone } = paints, l = line(a), { rng, num } = a, fly = dart(a, paints, l, 0.95, 44), plumes = cards(a), core = orb(a, 'tip'), far = Math.min(SEEN, l.from.distanceTo(l.heart));
  a.at(0, () => { a.sound('sword_swing', a.origin, 0.6, 0, 1.3); hoop(a, paints, l, p.copy(l.from).addScaledVector(l.way, 1), 0.6); beam(a, paints, l, far, 0.24, 0.04); });
  PATHS.forEach(({ turn, bulge }, i) => a.at(i * TRINE.gap, () => {
    const out = q.copy(l.side).multiplyScalar(Math.cos(turn)).addScaledVector(l.top, Math.sin(turn)), wide = bulge * Math.min(1, 0.4 + far / 14); if (i) a.sound('bow_loose', a.origin, 0.6, 0, 1 + i * 0.12);
    for (const look of TRACKS) { TRACK.center.copy(l.from).addScaledVector(l.way, 0.4); TRACK.x.copy(l.way); TRACK.y.copy(out); belts.add(Object.assign(TRACK, look, { r0: far - 0.4, r1: wide, draw: TRINE.draw })); }
    for (let k = 0; k < TRINE.plumes; k++) { const s = 0.42 + (0.5 * k) / TRINE.plumes; PLUME.at.copy(l.from).addScaledVector(l.way, 0.4 + s * far).addScaledVector(out, 4 * wide * s * (1 - s)); PLUME.axis.copy(l.way).multiplyScalar(-0.25).add(out).normalize(); PLUME.move.copy(out).multiplyScalar(0.25).addScaledVector(UP, -0.12); plumes.add(Object.assign(PLUME, { long: rng.range(0.8, 1.2), wide: 0.13, delay: s * TRINE.draw, hold: rng.range(0.08, 0.2), fade: 0.36, heat: 0.4, night: 0.45 })); embers(a, dust, tone, PLUME.at, 2, 2.5); }
  }));
  TRINE.shares.forEach((share, i) => a.at(num.impactAt + i * TRINE.gap, () => { pierce(a, paints, l, share, i ? 0.01 : 0.02); }));
  a.at(l.meets + TRINE.gap * 2, () => {
    a.sound('seal_close', l.heart, 0.6, 0, 1.5); a.ctx.atmosphere.impulse(l.heart.x, l.heart.z, 4, 2, 0.8); footOf(a, l, p); puff(a, dust, p, 10, 0.4, 4);
    for (let i = 0; i < CREST.n; i++) { const k = i / (CREST.n - 1), s = Math.PI * (0.02 + 0.96 * k), long = CREST.tall * (0.65 + 0.45 * Math.sin(k * Math.PI)) * rng.range(0.92, 1.08); way.copy(l.side).multiplyScalar(Math.cos(s)).addScaledVector(l.top, Math.sin(s)); PLUME.at.copy(l.heart).addScaledVector(way, 0.25); PLUME.axis.copy(way); PLUME.move.copy(way).multiplyScalar(0.3); for (const [size, wide, heat, night] of [[1, 0.17, 0.32, 0.55], [0.55, 0.12, 0.7, 0]] as const) plumes.add(Object.assign(PLUME, { long: long * size, wide: long * wide, delay: Math.abs(k - 0.5) * 0.14, hold: 0.3, fade: 0.5, heat, night })); }
    shed(a, plumes, l.heart, 9, 1.2); embers(a, dust, tone, l.heart, 34, 7, 0.9, 0.3);
  });
  return (t) => { fly(t); const age = t - l.meets - TRINE.gap * 2; if (age >= 0) core.show(l.heart, 2, Math.exp(-age * 6), { spin: 0.6, pull: 1 }); };
};

const FALLING = cardSpec({ shape: SHAPE.feather, hold: 0, ease: 1.3 });
/** Dağılan küçük tüyler süzülerek iner. */
const shed = (a: Act, plumes: Cards, at: THREE.Vector3, n: number, wide: number): void => {
  const { rng } = a; for (let i = 0; i < a.count(n); i++) { const s = rng.range(0, TAU), long = rng.range(0.28, 0.6); way.set(Math.cos(s), 0, Math.sin(s)); FALLING.at.copy(at).addScaledVector(way, wide * rng.range(0.2, 1)).addScaledVector(UP, rng.range(0, wide * 0.9)); FALLING.axis.copy(way).addScaledVector(UP, rng.range(-0.3, 0.8)).normalize(); FALLING.move.copy(way).multiplyScalar(rng.range(0.5, 1.6)).addScaledVector(UP, -rng.range(0.6, 1.5)); plumes.add(Object.assign(FALLING, { long, wide: long * 0.2, delay: rng.range(0.05, 0.3), draw: rng.range(0.9, 1.5), fade: 0.5, heat: rng.range(0.45, 0.8) })); }
};

// --- 3. kademe, ikinci basamak: hedefin ardında iki kanat açılır, öne çarpar ---

/** Kanadın teli, kemiğinin eni ve yüksekliği (m), en kısa ve en uzun tel (m), açılması ve çarpması (sn), çarpmanın payı ve yarıçapı (m) */
const WING = { n: 10, out: 1.9, up: 1.5, short: 1.3, long: 3.6, opens: 0.16, claps: 0.34, share: 0.25, radius: 2.8 } as const;
const QUILL = cardSpec({ shape: SHAPE.feather, ease: 3 });
const BONE = ribbonSpec({ sweep: 0, draw: 0.12, hold: 0.24, fade: 0.36, belly: 0.4, ink: 0.4 });
const CLAP = ribbonSpec({ draw: 0.12, hold: 0.05, fade: 0.36, belly: 0.7 });
export const craneWings: Stage = (a) => {
  const paints = light(a), { belts, dust, tone } = paints, l = line(a), { rng, num } = a, fly = dart(a, paints, l, 0.72, 70), quills = cards(a), core = orb(a, 'tip'), base = footOf(a, l, new THREE.Vector3()), seen = Math.min(SEEN, l.length), root = new THREE.Vector3(), clap = l.meets + WING.claps;
  a.at(0, () => { a.sound('sword_wind_cast', a.origin, 0.8, 0, 0.9); beam(a, paints, l, seen, 1, 0.12); for (let i = 0; i < 3; i++) twine(a, paints, l, 0.8, seen * 0.7, 0.7, 0.12, 0.2); hoop(a, paints, l, p.copy(l.from).addScaledVector(l.way, 1.8), 0.9); });
  a.at(num.impactAt, () => { pierce(a, paints, l, 1 - WING.share, 0.03); a.ctx.cameraFx.punch(3, 0.24); });
  a.at(l.meets, () => {
    root.copy(base).addScaledVector(UP, 1.5).addScaledVector(l.way, 0.5); a.sound('sword_wind_hit', l.heart, 0.9, 0, 0.8);
    for (const hand of [-1, 1]) {
      way.copy(l.side).multiplyScalar(hand * WING.out).addScaledVector(UP, WING.up); BONE.center.copy(root); BONE.x.copy(way).normalize(); BONE.y.copy(UP).multiplyScalar(0.8).addScaledVector(l.side, -hand * 0.6); belts.add(Object.assign(BONE, { r0: way.length(), r1: 0.4, width: 0.34, heat: 1.2 }));
      for (let i = 0; i < WING.n; i++) for (const [size, wide, heat, back] of [[1, 0.13, 0.3, 0.12], [0.52, 0.17, 0.62, 0]] as const) { // uzun teller arkada, örtü tüyleri önde
        const k = i / (WING.n - 1), s = -1.15 + 2.3 * k ** 0.85, long = size * (WING.short + (WING.long - WING.short) * Math.sin(Math.min(1, k * 1.12) * Math.PI * 0.62)) * rng.range(0.95, 1.05); QUILL.at.copy(root).addScaledVector(l.side, hand * (0.2 + WING.out * k)).addScaledVector(UP, WING.up * Math.sin(k * Math.PI * 0.6)).addScaledVector(l.way, back);
        QUILL.axis.copy(l.side).multiplyScalar(hand * Math.cos(s)).addScaledVector(UP, Math.sin(s)).normalize(); QUILL.move.copy(QUILL.axis).multiplyScalar(0.18); quills.add(Object.assign(QUILL, { long, wide: long * wide, delay: k * 0.07, draw: WING.opens, hold: WING.claps - 0.12, fade: 0.55, heat, night: 0 }));
      }
    }
  });
  a.at(clap, () => { // kanatlar öne kapanır: iki yandan gelen hava duvarı
    a.blast(l.heart, WING.radius, WING.share, 0); a.sound('sword_storm_hit', l.heart, 0.6, 0, 1.2); a.kick(l.way, 0.02, 0.3); a.ctx.atmosphere.impulse(base.x, base.z, 6, 2.6, 0.9); a.ctx.cameraFx.shake(0.22, 0.22);
    for (const hand of [-1, 1]) for (let i = 0; i < 5; i++) { CLAP.center.copy(l.heart).addScaledVector(l.way, -0.3 - i * 0.12); CLAP.x.copy(l.side).multiplyScalar(hand).addScaledVector(l.way, -0.25).normalize(); CLAP.y.copy(l.top); const r = 3 - i * 0.42; belts.add(Object.assign(CLAP, { r0: r, r1: r * 0.55, from: 1.5, sweep: -2.9 + i * 0.16, rise: 0, width: 0.72 - i * 0.12, heat: 0.3 + i * 0.25, ink: 0.8 - i * 0.18, delay: i * 0.018 })); }
    shed(a, quills, l.heart, 20, 2.4); embers(a, dust, tone, l.heart, 50, 9, 0.8, 0.4); puff(a, dust, base, 18, 0.6, 6);
  });
  return (t) => { fly(t); const age = t - l.meets, after = t - clap; if (age >= 0) core.show(l.heart, 2.6, Math.max(0.9 * Math.exp(-age * 8), after < 0 ? 0 : 1.1 * Math.exp(-after * 7)), { spin: 0.3, pull: 1.4 }); };
};

// --- 4. kademe, ilk basamak: ok hedefi geçer, gökte halka çizip kuyruklu yıldız olarak döner ---

/** Halkanın yarıçapı (m), dönüş süresi (sn), dönüşte vurma payı ve yarıçapı (m), yola saçılan yıldız sayısı */
const LOOPED = { r: 2.3, seconds: 0.36, share: 0.3, radius: 2, stars: 14 } as const;
const TAIL = ribbonSpec({ belly: 0.92, draw: LOOPED.seconds, hold: 0.16, fade: 0.55 });
const TAILS = [{ width: 1.05, heat: 0.3, ink: 0.95 }, { width: 0.5, heat: 1, ink: 0.1 }, { width: 0.16, heat: 2.1, ink: 0 }] as const;
const SPARK = cardSpec({ shape: SHAPE.star, draw: 0.14 });
export const loopingComet: Stage = (a) => {
  const paints = light(a), { belts, dust, tone } = paints, l = line(a), { rng, num } = a, fly = dart(a, paints, l, 0.8, 50), stars = cards(a), head = orb(a, 'star'), core = orb(a, 'tip'), eye = new THREE.Vector3(), up = new THREE.Vector3().copy(UP).addScaledVector(l.side, 0.25).normalize(), hand = rng.next() < 0.5 ? -1 : 1, back = l.meets + LOOPED.seconds;
  const round = (k: number, out: THREE.Vector3): THREE.Vector3 => { const s = -Math.PI / 2 + hand * k * TAU; return out.copy(eye).addScaledVector(l.side, Math.cos(s) * LOOPED.r).addScaledVector(up, Math.sin(s) * LOOPED.r); };
  a.at(0, () => { a.sound('staff_shot', a.origin, 0.5, 0, 1.4); beam(a, paints, l, Math.min(SEEN, l.length), 0.6, 0.08); hoop(a, paints, l, p.copy(l.from).addScaledVector(l.way, 1.4), 0.6); });
  a.at(num.impactAt, () => { pierce(a, paints, l, 1 - LOOPED.share, 0.022); });
  a.at(l.meets, () => {
    eye.copy(l.heart).addScaledVector(up, LOOPED.r); a.sound('storm_gather', l.heart, 0.5, 0, 1.9); embers(a, dust, tone, l.heart, 24, 6);
    for (const look of TAILS) { TAIL.center.copy(eye); TAIL.x.copy(l.side); TAIL.y.copy(up); belts.add(Object.assign(TAIL, look, { r0: LOOPED.r, r1: LOOPED.r, from: -Math.PI / 2, sweep: hand * TAU })); }
    for (let i = 0; i < LOOPED.stars; i++) { const k = (i + rng.next()) / LOOPED.stars; round(k, SPARK.at).addScaledVector(l.top, rng.range(-0.5, 0.5)).addScaledVector(l.side, rng.range(-0.5, 0.5)); SPARK.move.set(rng.range(-0.3, 0.3), -rng.range(0.4, 1.2), rng.range(-0.3, 0.3)); const size = rng.range(0.14, 0.42); stars.add(Object.assign(SPARK, { long: size, wide: size, delay: k * LOOPED.seconds, draw: rng.range(0.6, 1.1), hold: 0, fade: 0.4, heat: 0.95, spin: rng.range(-3, 3), ease: 1.4 })); }
  });
  a.at(back, () => { a.blast(l.heart, LOOPED.radius, LOOPED.share, 0); shatter(a, paints, l.heart, 2.4, 12); a.sound('seal_close', l.heart, 0.8, 0, 1.3); a.sound('staff_hit', l.heart, 0.8, 0, 1.1); a.kick(l.way, 0.02, 0.28); a.ctx.cameraFx.shake(0.2, 0.2); a.ctx.atmosphere.impulse(l.heart.x, l.heart.z, 4.5, 2.2, 0.8); footOf(a, l, p); puff(a, dust, p, 12, 0.4, 5); });
  return (t) => {
    fly(t); const age = t - l.meets, after = t - back; if (age < 0) return;
    if (after < 0) { const k = age / LOOPED.seconds; round(1 - (1 - k) ** 2, q); head.show(q, 1, 1, { phase: 0.35, spin: t * 9, pull: 0.5 }); core.show(q, 1.3, 1, { spin: t * 5, pull: 0.6 }); }
    else { if (after < 0.55) head.show(l.heart, 3.4, 1, { phase: 1 + after / 0.55, spin: 0.4, pull: 1.2 }); core.show(l.heart, 2.2, Math.exp(-after * 8), { pull: 1.3 }); }
  };
};

export { footOf };
