/** Yüklü asanın ortak parçaları ve ilk kademesi: uçan yıldız, patlama, yer tarafı; ikinci basamakta közünü geri çekip yeniden patlayan yıldız. */
import * as THREE from 'three';
import type { Particles } from '../../fx/particles/particles';
import type { Act, Frame, Stage } from '../act';
import { TAU, motes, part } from '../kit';
import { across, aim, type Shot } from '../spells/bow';
import { CROWN } from './charge';
import { drip, embers, puff, spire } from './flourish';
import { orb, type Orb } from './orb';
import { toneOf, type Tone } from './palette';
import { ribbonSpec, ribbons, type Ribbons } from './ribbon';
import { sigil } from './sigil';
import { UP, paint, scatter } from './strike';

const p = new THREE.Vector3();
const q = new THREE.Vector3();
const way = new THREE.Vector3();
const STAR_SPEED = 34;
/** Uçan yıldızın yarıçapı, m */
export const SIZE = { star: 1.1, well: 1.6 } as const;
/** Yıldız gövdesi hedefi delip geçmesin diye göze yaklaşır, m */
export const PULL = 2.6;

export interface Light { belts: Ribbons; dust: Particles; tone: Tone; star: Orb }
/** Sahne kurulurken bir kez alınır; `planet` verilirse yıldızın yerine o uçar. */
export const light = (a: Act, body: 'star' | 'planet' = 'star'): Light => ({ belts: ribbons(a), dust: motes(a), tone: toneOf(a), star: orb(a, body) });

const WAKE = ribbonSpec({ sweep: 0, hold: 0.05, fade: 0.34, belly: 0.8 });
const TWIST = ribbonSpec({ hold: 0.04, fade: 0.4, belly: 0.7, ink: 0.4 });
/** Yıldızın ardındaki burguların sayısı ve tur sıklığı, rad/m */
const TWISTS = { count: 4, pitch: 0.9 } as const;
const EMBER_GAP = 0.45;

export interface Flight { shot: Shot; from: THREE.Vector3; goal: THREE.Vector3; at: THREE.Vector3; lands: number; fly: Frame }
/** Asanın başından hedefe uçan yıldız; ardında ak özlü kuşak ve ona dolanan burgular kalır. */
export const flight = (a: Act, { belts, dust, tone, star }: Light, size: number, phase = 0.35): Flight => {
  const { rng, num } = a, shot = aim(a), side = new THREE.Vector3(), top = new THREE.Vector3(), from = a.spot(CROWN.ahead, CROWN.side, new THREE.Vector3()).setY(a.origin.y + CROWN.high), goal = shot.to.clone(), at = from.clone(); let shed = 0;
  if (!shot.unit) { q.subVectors(goal, from); const free = q.length(); q.normalize(); goal.copy(from).addScaledVector(q, a.reach(from, q, Math.min(num.range, free + 2))); }
  shot.way.subVectors(goal, from).normalize(); across(shot.way, side, top); const length = from.distanceTo(goal), lands = num.impactAt + Math.max(0.06, length / STAR_SPEED);
  a.at(0, () => { a.sound('staff_shot', from, 1, 0, 0.72); a.sound('sword_wind_cast', from, 0.35, 0, 1.3); embers(a, dust, tone, from, 24, 5, 0.7); });
  a.at(num.impactAt, () => {
    for (const [wide, heat, ink] of [[size * 0.7, 0.5, 0.7], [size * 0.28, 2, 0]] as const) { WAKE.center.copy(from); WAKE.x.copy(shot.way); WAKE.y.copy(top); belts.add(Object.assign(WAKE, { r0: length, r1: 0.1, width: wide, heat, ink, draw: lands - num.impactAt })); }
    for (let i = 0; i < TWISTS.count; i++) { TWIST.center.copy(from); TWIST.x.copy(side); TWIST.y.copy(top); belts.add(Object.assign(TWIST, { r0: size * 0.2, r1: size * rng.range(0.4, 0.75), from: (i / TWISTS.count) * TAU, sweep: (i % 2 ? -1 : 1) * TWISTS.pitch * length, rise: -length, width: size * rng.range(0.1, 0.24), heat: rng.range(0.4, 1.1), draw: (lands - num.impactAt) * rng.range(1.02, 1.2) })); }
  });
  return { shot, from, goal, at, lands, fly: (t) => {
    if (t >= lands) return void at.copy(goal); if (shot.unit && a.sees(at, shot.unit)) goal.copy(shot.unit.position).setY(shot.unit.position.y + shot.unit.height * 0.6); else if (shot.unit) { shot.way.subVectors(goal, at).normalize(); goal.copy(at).addScaledVector(shot.way, a.reach(at, shot.way, length)); shot.unit = null; } const k = part(t, num.impactAt, lands); at.lerpVectors(from, goal, k); star.show(at, size * (1 + 0.1 * Math.sin(t * 60)), 1, { phase, spin: t * 9, pull: 0.4 });
    for (; shed < k * length; shed += EMBER_GAP) { q.lerpVectors(from, goal, shed / length); embers(a, dust, tone, q, 2, 1.6, 0.6, size * 0.3); }
  } };
};

const RAY = ribbonSpec({ sweep: 0, hold: 0.04, belly: 0.35 });
const RAYS = 16;
const HOOP = ribbonSpec({ draw: 0.16, hold: 0.04, fade: 0.36, spin: 1.5, belly: 0.55 });
/** Yıldız patlar: her yana ışık dilimleri, ters dönen halkalar, kıvılcım; en sonda birkaç mürekkep damlası. */
export const shatter = (a: Act, { belts, dust, tone }: Omit<Light, 'star'>, at: THREE.Vector3, size: number, rays = RAYS): void => {
  const { rng } = a, turn = rng.range(0, TAU);
  for (let i = 0; i < rays; i++) {
    const s = turn + (i / rays) * TAU + rng.range(-0.15, 0.15), big = i % 3 === 0; way.copy(a.right).multiplyScalar(Math.cos(s)).addScaledVector(UP, Math.sin(s)).addScaledVector(a.dir, rng.range(-0.8, 0.5)).normalize(); RAY.center.copy(at).addScaledVector(way, size * 0.14); RAY.x.copy(way); RAY.y.copy(UP);
    belts.add(Object.assign(RAY, { r0: size * (big ? rng.range(0.9, 1.25) : rng.range(0.45, 0.85)), r1: size * rng.range(-0.06, 0.06), width: size * (big ? 0.15 : 0.07), heat: big ? 1.4 : rng.range(0.3, 1), ink: big ? 0.2 : 0.7, draw: rng.range(0.1, 0.18), fade: rng.range(0.25, 0.42) }));
    if (big) drip(a, dust, p.copy(at).addScaledVector(way, size * 0.7), way, 7, size * 1.4, 0.2);
  }
  for (let i = 0; i < rays / 4; i++) { HOOP.center.copy(at); HOOP.x.copy(a.right).addScaledVector(UP, rng.range(-0.4, 0.4)).normalize(); HOOP.y.copy(a.dir).addScaledVector(UP, rng.range(0.1, 0.7)).normalize(); belts.add(Object.assign(HOOP, { r0: size * (0.35 + i * 0.12), r1: size * (0.65 + i * 0.16), from: turn + i * 2.1, sweep: i % 2 ? -4.3 : 3.9, width: size * (0.11 - i * 0.015), heat: 0.9 - i * 0.15, ink: 0.7, delay: i * 0.03 })); }
  embers(a, dust, tone, at, 60, size * 2, 0.8, size * 0.2);
};

/** Sürünen halkanın çarpıştan sonraki hızı, 1/sn */
const SPREAD = 5;
interface Landing { base: THREE.Vector3; hit: (at: THREE.Vector3, along: THREE.Vector3, share: number, push?: number) => boolean; frame: (age: number) => void }
/** Uçanın çarpışı: hasar, itme, ses ve yere yayılan halka. Halkayı `frame` sürer. */
export const landing = (a: Act, { dust }: Light): Landing => {
  const paints = paint(a), { num } = a, wave = sigil(a, 'blaze', 5), base = new THREE.Vector3(); let near = false;
  return { base, frame: (age) => { if (near && age >= 0) wave.show(3.6 * (1 - Math.exp(-age * SPREAD)), Math.exp(-age * 4)); }, hit: (at, along, share, push = num.push) => {
    a.impact(at); const met = a.blast(at, num.radius, share, push) > 0; a.ctx.atmosphere.impulse(at.x, at.z, num.radius + 1.5, 1.5, 0.6); a.sound('staff_hit', at, met ? 1 : 0.5, 0, 0.74);
    if (met) { a.sound('seal_close', at, 0.6, 0.03, 1.2); a.kick(along, 0.02, 0.3); a.ctx.cameraFx.shake(0.2, 0.2); a.ctx.cameraFx.punch(2, 0.2); } else a.sound('seal_chalk', at, 0.7, 0.05, 1.3);
    base.copy(at).setY(a.ground(at.x, at.z)); near = at.y - base.y < num.radius; if (near) { wave.place(a.ctx.terrain, base.x, base.z, a.cast.seed); scatter(a, paints, base, met ? 26 : 12, 3.6); puff(a, dust, base, 14, 0.5, 5); } return met;
  } };
};

/** Patlama süresi, sn; `star` evresi bu sürede 1'den 2'ye gider */
export const BURST = 0.55;
/** Uçuş boyunca ve çarpışta lambanın gücü. */
export const flash = (age: number, strong: number): number => (age < 0 ? 16 : strong * Math.exp(-age * 8));

// --- Birinci basamak: yıldız değdiği yerde patlar ---

export const starfall: Stage = (a) => {
  const l = light(a), land = landing(a, l), glow = a.lamp(l.tone.lamp), f = flight(a, l, SIZE.star), { goal, lands, shot } = f; a.end = lands + 1.5; let size = a.num.radius;
  a.at(lands, () => { const met = land.hit(goal, shot.way, 1); size = a.num.radius * (met ? 1.1 : 0.75); shatter(a, l, goal, size); });
  return (t, dt) => { const age = t - lands; f.fly(t, dt); land.frame(age); glow.position.copy(f.at); glow.intensity = flash(age, 70); if (age >= 0 && age < BURST) l.star.show(goal, size * 1.5, 1, { phase: 1 + age / BURST, spin: 0.4, pull: 1.2 }); };
};

// --- İkinci basamak: yıldız közünü geri çeker, yeniden patlar ---

/** İlk patlamanın payı, köz toplanma süresi (sn), ikinci patlamanın yerden yüksekliği ve boyu (m) */
const ECHO = { share: 0.55, gather: 0.44, high: 1.9, size: 6, tongues: 20 } as const;
const REEL = ribbonSpec({ hold: 0.03, fade: 0.24, belly: 0.75 });
const REELS = 14;
export const echoStar: Stage = (a) => {
  const l = light(a), { belts, dust, tone, star } = l, land = landing(a, l), glow = a.lamp(tone.lamp), wave = sigil(a, 'blaze', 9.5), core = orb(a, 'tip'), f = flight(a, l, SIZE.well), { goal, lands, shot } = f, { rng, num } = a, heart = new THREE.Vector3(), again = lands + ECHO.gather; a.end = again + 1.8;
  a.at(lands, () => { land.hit(goal, shot.way, ECHO.share, -2); shatter(a, l, goal, num.radius * 0.5, 9); heart.copy(land.base); heart.y = Math.max(heart.y + ECHO.high, goal.y); wave.place(a.ctx.terrain, heart.x, heart.z, a.cast.seed); });
  a.at(lands + 0.08, () => { // köz dışarıdan burularak geri akar
    a.sound('storm_gather', heart, 0.7, 0, 1.6); a.ctx.atmosphere.impulse(heart.x, heart.z, num.radius + 1, -1.8, 0.4);
    for (let i = 0; i < REELS; i++) { const s = (i / REELS) * TAU + rng.range(-0.2, 0.2), r = num.radius * rng.range(0.5, 0.95); REEL.center.copy(heart); REEL.x.copy(a.right).multiplyScalar(Math.cos(s)).addScaledVector(a.dir, Math.sin(s)).addScaledVector(UP, rng.range(-0.25, 0.35)).normalize(); REEL.y.copy(UP).multiplyScalar(0.8).addScaledVector(a.right, -Math.sin(s)).normalize(); belts.add(Object.assign(REEL, { r0: r, r1: 0.1, from: 0, sweep: rng.range(1.1, 2.2), width: rng.range(0.12, 0.4), heat: rng.range(0.3, 1.1), ink: rng.range(0.2, 0.8), delay: rng.range(0, 0.14), draw: rng.range(0.18, 0.26) })); }
  });
  a.at(again, () => {
    const met = a.blast(land.base, num.radius, 1 - ECHO.share) > 0; shatter(a, l, heart, num.radius * 0.9); a.sound('staff_hit', heart, met ? 1 : 0.5, 0, 0.55); a.sound('seal_close', heart, 0.9, 0, 0.8); a.ctx.atmosphere.impulse(heart.x, heart.z, num.radius + 3, 2.3, 0.8); a.mark({ kind: 'cut', x: heart.x, z: heart.z, radius: 2, strength: 0.5 });
    for (let i = 0; i < ECHO.tongues; i++) { const s = (i / ECHO.tongues) * TAU + rng.range(-0.15, 0.15); way.set(Math.cos(s), 0, Math.sin(s)); p.copy(land.base).addScaledVector(way, num.radius * rng.range(0.25, 0.7)); p.y = a.ground(p.x, p.z); spire(a, belts, p, way, { tall: rng.range(0.9, 2.4), lean: rng.range(0.5, 1.3), wide: rng.range(0.16, 0.4), heat: rng.range(0.4, 1.3), delay: rng.range(0, 0.07) }); }
    puff(a, dust, land.base, 26, 0.8, 9, 1.3); if (met) { a.kick(UP, 0.02, 0.36); a.ctx.cameraFx.shake(0.34, 0.3); a.ctx.cameraFx.punch(3, 0.26); }
  });
  return (t, dt) => {
    const age = t - lands, after = t - again, fold = part(t, lands, again); f.fly(t, dt); land.frame(age); glow.position.copy(age < 0 ? f.at : heart); glow.intensity = after < 0 ? (age < 0 ? 16 : 40 * Math.exp(-age * 9) + 26 * fold) : 110 * Math.exp(-after * 7); if (age < 0) return;
    if (after < BURST) star.show(heart, after < 0 ? ECHO.size * (1 - 0.35 * fold) : ECHO.size * 1.05, after < 0 ? 0.8 : 0.75, { phase: after < 0 ? 0.25 + 0.75 * fold : 1 + after / BURST, spin: t * 1.2, pull: PULL });
    core.show(heart, after < 0 ? 0.5 + 1.7 * fold ** 2 : 2.8 * Math.exp(-after * 6), after < 0 ? fold : Math.exp(-after * 11), { spin: -t * 2, pull: PULL }); if (after >= 0) wave.show(7.2 * (1 - Math.exp(-after * SPREAD)), 1.05 * Math.exp(-after * 3));
  };
};
