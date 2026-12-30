/** Yüklü kılıcın kademeleri: kopup yürüyen hilal · bedeni saran ikinci kesik ve yuvarlanan teker · kısa yarık · ayakta duran yıldız ve gecikmeli patlaması. */
import * as THREE from 'three';
import type { Combatant } from '../../contracts';
import type { Act, Frame, Stage } from '../act';
import { TAU, debris, motes, part, ramp } from '../kit';
import { SHAPE, cardSpec, cards } from './cards';
import { REACH, crescent, cut, rift, type Burst } from './charged-sword';
import { drip, embers, puff, spire } from './flourish';
import { constellation, twinkle } from './heavens';
import { orb } from './orb';
import { toneOf } from './palette';
import { ribbonSpec, ribbons, type Ribbons } from './ribbon';
import { sigil } from './sigil';
import { UP, nick, paint, scatter } from './strike';
import { CHEST } from './sword';

const p = new THREE.Vector3();
const q = new THREE.Vector3();
const way = new THREE.Vector3();
const side = new THREE.Vector3();

/** Bedenden kopup ileri yürüyen vuruşun yolu (m), süresi (sn) ve payı */
interface Road { from: number; to: number; wide: number; delay: number; seconds: number; share: number }
const place = (r: Road, t: number): number => r.from + (r.to - r.from) * (1 - (1 - part(t, 0, r.seconds)) ** 1.6);
/** Yoldakiler, vuruş üstlerinden geçerken vurulur. Yer tarafını `step` sürer. */
const march = (a: Act, road: Road, starts: number, step: (forward: number, dt: number) => void): Frame => {
  const paints = paint(a), tone = toneOf(a), from = new THREE.Vector3(), to = new THREE.Vector3(), ahead: { u: Combatant; at: number }[] = [];
  a.at(starts, () => { a.spot(road.from, 0, from); a.spot(road.to, 0, to); from.y += 0.7; to.y += 0.7; a.along(from, to, road.wide, (u, at) => ahead.push({ u, at: road.from + at })); });
  return (t, dt) => {
    const age = t - starts; if (age < 0) return; const forward = place(road, age); if (age <= road.seconds) step(forward, dt);
    for (; ahead.length && forward >= ahead[0]!.at - ahead[0]!.u.radius;) { const { u } = ahead.shift()!; if (!u.alive) continue; q.copy(u.position).setY(u.position.y + u.height * 0.5); embers(a, paints.dust, tone, q, 16, 5); nick(a, paints, u, way.copy(a.dir), 1.1); a.hurt(u, road.share, a.dir.x, a.dir.z, a.num.push * 0.6); a.sound('sword_hit', q, 0.8, 0, 0.85); }
  };
};

// --- 1. kademe, ikinci basamak: hilal kopar, otları yararak yürür ---

const GALE: Road = { from: 1.6, to: 11.2, wide: 1.5, delay: 0.06, seconds: 0.42, share: 0.6 };
const WAVE = ribbonSpec({ draw: 0.05, hold: 0.02, fade: 0.2, belly: 0.5 });
/** Dalganın katları: yarıçap (m), en (m), ısı, mürekkep */
const WAVES = [{ r: 2.1, width: 1.05, heat: 0.4, ink: 1 }, { r: 2, width: 0.44, heat: 1.7, ink: 0 }, { r: 1.5, width: 0.22, heat: 0.6, ink: 0.4 }] as const;
/** Hilal yürürken bu kata büyür */
const SWELL = 1.75;
const WAVE_GAP = 0.034;
export const windCrescent: Stage = (a) => {
  const belts = ribbons(a), paints = paint(a), dust = motes(a), tone = toneOf(a), { rng, num } = a, glare = crescent(a, belts, paints, 1 - GALE.share), glow = a.lamp(tone.lamp), starts = num.impactAt + GALE.delay, at = new THREE.Vector3(), angle = Math.atan2(a.dir.z, a.dir.x); a.end = 2.2; let next = 0, scar = GALE.from;
  a.at(starts, () => { a.sound('sword_wind_cast', a.origin, 0.9, 0, 0.9); a.sound('sword_swing', a.origin, 0.8, 0, 0.7); a.ctx.cameraFx.punch(2.5, 0.22); a.ctx.cameraFx.shake(0.2, 0.24); });
  const walk = march(a, GALE, starts, (forward, dt) => {
    a.spot(forward, 0, at); next -= dt; if (next > 0) return; next = WAVE_GAP; const live = 1 + (SWELL - 1) * part(forward, GALE.from, GALE.to);
    for (const { r, ...look } of WAVES) { WAVE.center.copy(at).addScaledVector(UP, 0.35).addScaledVector(a.dir, -r * 0.45); WAVE.x.copy(a.right).addScaledVector(a.dir, 0.12).normalize(); WAVE.y.copy(UP).multiplyScalar(1.05).addScaledVector(a.dir, 0.75).normalize(); belts.add(Object.assign(WAVE, look, { width: look.width * live, r0: r * live, r1: r * live * 1.06, from: -0.35, sweep: Math.PI + 0.7 })); }
    for (const s of [-1, 1]) { side.copy(a.right).multiplyScalar(s); a.spot(forward, s * rng.range(0.5, 1.7), p); spire(a, belts, p, side, { tall: rng.range(0.6, 1.3), lean: rng.range(0.7, 1.6), wide: 0.2, heat: rng.range(0.3, 1), ink: 0.5 }); embers(a, dust, tone, p, 4, 4); }
    puff(a, dust, at, 4, 0.4, 3); scatter(a, paints, at, 5, 3.4); if (forward > scar) { scar = forward + 2.6; a.mark({ kind: 'cut', x: at.x, z: at.z, radius: 2, strength: 0.6, angle }); a.ctx.atmosphere.impulse(at.x, at.z, 3.2, 1.9, 0.7); }
  });
  return (t, dt) => { glare(t); walk(t, dt); const age = t - starts; glow.position.copy(at); glow.position.y += 1.2; glow.intensity = age < 0 ? 0 : 26 * Math.exp(-Math.max(0, age - GALE.seconds) * 9); };
};

// --- 2. kademe: ikinci kesik bedenin çevresinde döner ---

const WHEEL = ribbonSpec({ draw: 0.13, hold: 0.07, fade: 0.26, spin: -3 });
/** Dönen kesiğin katları; ilk hilalin tersine yatar */
const WHEELS = [{ out: 1, width: 1.3, heat: 0.7, ink: 0.9, delay: 0 }, { out: 0.97, width: 0.5, heat: 2, ink: 0, delay: 0.01 }, { out: 0.7, width: 0.34, heat: 0.6, ink: 0.4, delay: 0.04 }, { out: 1.25, width: 0.24, heat: 1, ink: 0.3, delay: 0.05 }] as const;
const SCROLL = ribbonSpec({ draw: 0.16, hold: 0.08, fade: 0.32, belly: 0.4, ink: 0.35 });
const SCROLLS = 7;
/** İkinci kesiğin ilkinden sonraki anı (sn) ve payı */
const SECOND = { delay: 0.14, share: 0.4, tilt: 0.62, r: 2.5 } as const;
/** Dik duran dönen kesik ve ondan taşan altın kıvrımlar. */
const whirl = (a: Act, belts: Ribbons, tilt: number): void => {
  const { rng } = a, turn = rng.range(-0.3, 0.3); q.copy(a.right).addScaledVector(UP, -tilt).normalize(); way.copy(a.dir).addScaledVector(UP, tilt * 0.35).normalize();
  for (const { out, ...look } of WHEELS) { WHEEL.center.copy(a.origin).addScaledVector(UP, CHEST + 0.15); WHEEL.x.copy(q); WHEEL.y.copy(way); belts.add(Object.assign(WHEEL, look, { r0: SECOND.r * out, r1: SECOND.r * out * 1.08, from: Math.PI + turn, sweep: -5.7 })); }
  for (let i = 0; i < SCROLLS; i++) { const s = (i / SCROLLS) * TAU + turn, r = rng.range(0.35, 0.6); side.copy(q).multiplyScalar(Math.cos(s)).addScaledVector(way, Math.sin(s)); SCROLL.center.copy(a.origin).addScaledVector(UP, CHEST + 0.15).addScaledVector(side, SECOND.r * 1.12); SCROLL.x.copy(side); SCROLL.y.copy(UP).addScaledVector(side, -side.y).normalize(); belts.add(Object.assign(SCROLL, { r0: r * 1.3, r1: r * 0.12, from: -1.2, sweep: 6.6, width: 0.13, heat: rng.range(0.6, 1.4), delay: 0.03 + i * 0.012 })); }
};
export const twinCut: Stage = (a) => {
  const belts = ribbons(a), paints = paint(a), dust = motes(a), tone = toneOf(a), { num } = a, wave = sigil(a, 'blaze', 5), glare = crescent(a, belts, paints, 1 - SECOND.share), again = num.impactAt + SECOND.delay; a.end = 1.9;
  a.at(0, () => wave.place(a.ctx.terrain, a.origin.x, a.origin.z, a.cast.seed));
  a.at(again - 0.05, () => { whirl(a, belts, SECOND.tilt); a.sound('sword_swing', a.origin, 1, 0, 0.9); a.sound('sword_wind_hit', a.origin, 0.45, 0, 1.2); });
  a.at(again, () => { side.copy(a.right).addScaledVector(UP, 0.5).normalize(); const met = a.sweep(REACH, SECOND.share, num.radius, (u) => nick(a, paints, u, side, 1.3)); a.ctx.atmosphere.impulse(a.origin.x, a.origin.z, num.radius + 1, 1.8, 0.7); embers(a, dust, tone, p.copy(a.origin).addScaledVector(UP, 0.4), 34, 7, 0.5, 2.2); scatter(a, paints, a.origin, 18, 4.4); if (met) { a.sound('sword_hit', a.origin, 0.8, 0, 0.9); a.kick(side, 0.018, 0.28); a.ctx.cameraFx.shake(0.2, 0.18); } });
  return (t) => { glare(t); const age = t - again; wave.show(4.2 * (1 - Math.exp(-Math.max(0, age) * 6)), age < 0 ? 0 : 0.8 * Math.exp(-age * 4)); };
};

const ROLL: Road = { from: 1.8, to: 11.2, wide: 1.4, delay: 0.16, seconds: 0.55, share: 0.6 };
const TIRE = ribbonSpec({ draw: 0.05, hold: 0.02, fade: 0.13, belly: 0.7 });
const TIRES = [{ r: 1.75, width: 0.8, heat: 0.6, ink: 0.9, sweep: 5.3 }, { r: 1.7, width: 0.34, heat: 2, ink: 0, sweep: 4.8 }, { r: 1.05, width: 0.26, heat: 0.8, ink: 0.3, sweep: 3.6 }] as const;
/** Tekerin dönüşü (rad/sn), eğimi ve kolları */
const TIRE_SPIN = 21;
const TIRE_GAP = 0.028;
/** Çapraz iki hilal; kesişmelerinden doğan dik teker yolu biçer. */
export const rollingWheel: Stage = (a) => {
  const belts = ribbons(a), paints = paint(a), dust = motes(a), tone = toneOf(a), { rng, num } = a, glare = crescent(a, belts, paints, 1 - ROLL.share), glow = a.lamp(tone.lamp), hub = orb(a, 'tip'), starts = num.impactAt + ROLL.delay, at = new THREE.Vector3(), angle = Math.atan2(a.dir.z, a.dir.x); a.end = 2.3; let next = 0, scar = ROLL.from, turn = 0;
  a.at(LEAD_SECOND, () => { cut(a, belts, num.radius, -0.75, 0.9, 1); a.sound('sword_swing', a.origin, 1, 0, 0.8); });
  a.at(starts, () => { a.sound('sword_storm_cast', a.origin, 0.6, 0, 1.2); a.ctx.cameraFx.punch(3, 0.26); a.ctx.cameraFx.shake(0.28, 0.4); });
  const walk = march(a, ROLL, starts, (forward, dt) => {
    a.spot(forward, 0, at); at.y += 1.65; turn -= dt * TIRE_SPIN; next -= dt; if (next > 0) return; next = TIRE_GAP;
    for (const { r, ...look } of TIRES) for (const half of r > 1.5 ? [0] : [0, Math.PI]) { TIRE.center.copy(at); TIRE.x.copy(a.dir).addScaledVector(a.right, 0.42).normalize(); TIRE.y.copy(UP).addScaledVector(a.right, 0.16).normalize(); belts.add(Object.assign(TIRE, look, { r0: r * 0.95, r1: r * 1.08, from: turn + half, sweep: -look.sweep })); }
    a.spot(forward - 0.4, 0, p); for (const s of [-1, 1]) { side.copy(a.right).multiplyScalar(s * 0.8).addScaledVector(a.dir, -0.8).normalize(); spire(a, belts, p, side, { tall: rng.range(0.8, 1.7), lean: rng.range(0.6, 1.2), wide: 0.22, heat: rng.range(0.5, 1.2), ink: 0.4 }); drip(a, dust, p, side, 2, 6); }
    embers(a, dust, tone, p, 9, 6, 0.9); puff(a, dust, p, 3, 0.2, 2.6); scatter(a, paints, p, 4, 4); if (forward > scar) { scar = forward + 2.2; a.mark({ kind: 'cut', x: at.x, z: at.z, radius: 1.9, strength: 0.75, angle }); a.ctx.atmosphere.impulse(at.x, at.z, 3, 1.9, 0.7); }
  });
  a.at(starts + ROLL.seconds, () => { a.spot(ROLL.to, 0, p); a.sound('sword_wind_hit', p, 0.8, 0, 0.8); for (let i = 0; i < 16; i++) { const s = (i / 16) * TAU; side.set(Math.cos(s), 0, Math.sin(s)); spire(a, belts, p, side, { tall: rng.range(1, 2.6), lean: rng.range(0.5, 1.4), wide: 0.3, heat: rng.range(0.5, 1.3), ink: 0.4 }); } embers(a, dust, tone, p, 40, 8, 1); a.ctx.atmosphere.impulse(p.x, p.z, 4.5, 2.1, 0.8); });
  return (t, dt) => { glare(t); walk(t, dt); const age = t - starts, on = age >= 0 && age < ROLL.seconds; if (on) hub.show(at, 1, 0.9, { spin: turn, pull: 0.3 }); glow.position.copy(at); glow.intensity = age < 0 ? 0 : 34 * Math.exp(-Math.max(0, age - ROLL.seconds) * 8); };
};
/** İkinci hilalin çıktığı an, sn */
const LEAD_SECOND = 0.13;

// --- 3. kademe: yarık kristal açar ---

const SHARD = cardSpec({ shape: SHAPE.crystal, draw: 0.13, hold: 0.42, fade: 0.5, ease: 3 });
/** Yarık ilerledikçe kristallerin yana açılması: dipte ve metre başına, m */
const FAN = { near: 0.25, more: 0.15 } as const;
/** Yarığın iki yanından dışa yatarak fışkıran, uzağa doğru büyüyen kırık kristaller. */
const bloomShards = (n: number, tall: number) => (a: Act): Burst => { const glass = cards(a), { rng } = a; return (from, to, wave) => {
  for (let i = 0; i < a.count(n); i++) { const k = (i + rng.next()) / a.count(n), s = i % 2 ? 1 : -1, big = rng.next() ** 1.6, long = tall * (0.45 + 0.75 * big) * (0.5 + 0.7 * k), forward = from + (to - from) * k; a.spot(forward, s * (FAN.near + FAN.more * forward) * rng.range(0.55, 1.15), SHARD.at); SHARD.axis.copy(UP).addScaledVector(a.right, s * rng.range(0.25, 0.75)).addScaledVector(a.dir, rng.range(-0.1, 0.4)).normalize(); SHARD.at.addScaledVector(SHARD.axis, -long); SHARD.move.copy(SHARD.axis).multiplyScalar(long * 0.76); glass.add(Object.assign(SHARD, { long, wide: long * rng.range(0.16, 0.26), heat: rng.range(0.3, 0.7), night: rng.next() < 0.6 ? 0.85 : 0.35, delay: k * wave })); }
}; };
export const shortRift = rift({ to: 6.4, share: 0.3, small: 0.72, burst: bloomShards(16, 2.2) });
export const longRift = rift({ to: 11.2, share: 0.6, small: 1, burst: bloomShards(30, 3.3) });

// --- 4. kademe: üç kesik havada bir yıldız bırakır; yıldız dolar ve patlar ---

/** Yıldızın yeri, boyu (m), kesik aralığı, patlayana dek beklediği süre (sn) ve patlamanın payı */
interface Polaris { ahead: number; high: number; size: number; gap: number; hush: number; share: number; reach: number; far: number }
const SMALL: Polaris = { ahead: 2.6, high: 1.75, size: 2.5, gap: 0.035, hush: 0.34, share: 0.5, reach: 4.2, far: 0 };
const GREAT: Polaris = { ahead: 3.4, high: 2.35, size: 3.5, gap: 0.04, hush: 0.5, share: 0.6, reach: 4.2, far: 11.2 };
const EDGE = ribbonSpec({ sweep: 0, draw: 0.05, belly: 0.5 });
const EDGES = [{ width: 0.85, heat: 0.3, ink: 1 }, { width: 0.4, heat: 1.2, ink: 0 }, { width: 0.15, heat: 2.6, ink: 0 }] as const;
const RIM = ribbonSpec({ draw: 0.22, belly: 0.5, ink: 0.3 });
/** Patlamanın ak ışığı bu sürede söner, sn */
const BLOW = 0.4;
const NIGHT_ROCK = new THREE.Color('#3b3550');
const starCut = (s: Polaris): Stage => (a) => {
  const belts = ribbons(a), paints = paint(a), { dust } = paints, sky = cards(a), tone = toneOf(a), { rng, num } = a, star = orb(a, 'star'), tip = orb(a, 'tip'), pool = sigil(a, 'night', s.far ? 5.6 : 4.2), glow = a.lamp(tone.lamp), heart = a.spot(s.ahead, 0, new THREE.Vector3()).addScaledVector(UP, s.high), rocks = debris(a), bursts = num.impactAt + s.hush, turn = Math.PI / 2 + rng.range(-0.12, 0.12), stands = bursts - 0.05, back = new THREE.Vector3(); a.end = bursts + 1.9;
  const ray = (angle: number, out: THREE.Vector3): THREE.Vector3 => out.copy(a.right).multiplyScalar(Math.cos(angle)).addScaledVector(UP, Math.sin(angle));
  a.at(0, () => { a.spot(s.ahead, 0, p); pool.place(a.ctx.terrain, p.x, p.z, a.cast.seed); });
  for (let i = 0; i < 3; i++) a.at(0.03 + i * s.gap, () => { // her kesik yıldızın iki kolunu birden çizer
    a.sound('sword_swing', heart, 0.9, 0, 0.75 + i * 0.22); ray(turn + (i * TAU) / 3 + Math.PI, way); for (const look of EDGES) { const long = s.size * (look.ink ? 2.1 : 1.95); EDGE.center.copy(heart).addScaledVector(way, -long / 2); EDGE.x.copy(way); ray(turn + (i * TAU) / 3 + Math.PI / 2, EDGE.y); belts.add(Object.assign(EDGE, look, { r0: long, r1: rng.range(-0.03, 0.03), hold: stands - 0.03 - i * s.gap, fade: 0.2 })); }
    embers(a, dust, tone, p.copy(heart).addScaledVector(way, s.size), 14, 6, 0.6); drip(a, dust, p, way, 7, 6);
  });
  a.at(num.impactAt, () => {
    a.impact(heart, { kind: 'cut', x: heart.x, z: heart.z, radius: 1.8, strength: 0.5, angle: Math.atan2(a.right.z, a.right.x) }); a.sound('seal_chalk', heart, 0.8, 0, 1.3); way.copy(a.right); const met = a.sweep(REACH, 1 - s.share, num.radius, (u) => nick(a, paints, u, way, 1.5)) > 0; if (met) { a.sound('sword_hit', heart, 1, 0, 0.72); a.kick(way, 0.02, 0.3); a.ctx.cameraFx.shake(0.2, 0.18); }
    a.ctx.atmosphere.impulse(heart.x, heart.z, num.radius + 1, -1.2, 0.5); RIM.x.copy(a.right); RIM.y.copy(UP); RIM.center.copy(heart); for (const [r, width] of [[1.02, 0.14], [0.56, 0.09]] as const) belts.add(Object.assign(RIM, { r0: s.size * r, r1: s.size * r, from: turn, sweep: r > 1 ? -6.1 : 6.1, width, heat: 1.1, hold: s.hush - 0.27, fade: 0.2, spin: r > 1 ? 0.6 : -0.9 }));
    const points = Array.from({ length: 6 }, (_, i) => ray(turn + (i * TAU) / 6, new THREE.Vector3()).multiplyScalar(s.size * (i % 2 ? 0.98 : 1.04)).add(heart)); constellation(a, belts, sky, points, s.far ? [[0, 2], [2, 4], [4, 0], [1, 3], [3, 5], [5, 1]] : [[0, 2], [2, 4], [4, 0]], { size: 0.34, delay: 0, pace: 0.03, hold: s.hush - 0.3, fade: 0.25 });
  });
  a.at(bursts, () => {
    const hits = s.far ? burstAhead(a, s) : a.sweep(REACH, s.share, num.radius); a.spot(s.ahead, 0, back); a.sound('seal_close', heart, 1, 0, 0.7); a.sound('sword_storm_hit', heart, 0.6, 0, 1.1); a.kick(q.copy(a.dir), 0.026, 0.36); a.ctx.cameraFx.shake(0.4, 0.32); a.ctx.cameraFx.punch(3.6, 0.28); a.ctx.atmosphere.impulse(heart.x, heart.z, s.size + 3, 2.4, 0.9); if (hits) a.sound('sword_block', heart, 0.6, 0, 0.6);
    for (let i = 0; i < 6; i++) { ray(turn + (i * TAU) / 6, way); for (const [wide, heat, ink] of [[0.7, 0.4, 0.9], [0.24, 2.2, 0]] as const) { EDGE.center.copy(heart).addScaledVector(way, s.size * 0.25); EDGE.x.copy(way).addScaledVector(a.dir, 0.28).normalize(); EDGE.y.copy(a.dir); belts.add(Object.assign(EDGE, { r0: s.size * rng.range(1.2, 1.6), r1: 0, width: wide, heat, ink, hold: 0.04, fade: 0.3, draw: 0.09 })); } }
    for (let i = 0; i < a.count(s.far ? 26 : 16); i++) { const g = rng.range(0, TAU), v = rng.range(1.5, 4.5); ray(g, way).multiplyScalar(v).addScaledVector(a.dir, rng.range(0.5, s.far ? 6 : 3)); if (way.y < 0) way.y *= 0.3; twinkle(sky, p.copy(heart).addScaledVector(way, 0.1), { size: rng.range(0.12, 0.4), draw: rng.range(0.4, 0.8), hold: 0, fade: rng.range(0.3, 0.7), spin: rng.range(-3, 3), ease: 3 }, way); }
    for (let i = 0; i < a.count(10); i++) { const g = rng.range(0, TAU); rocks.throw(a.ctx.terrain, back.x, back.y + 0.1, back.z, Math.cos(g) * 4, rng.range(3, 6), Math.sin(g) * 4, rng.range(0.05, 0.13), NIGHT_ROCK, rng); }
    embers(a, dust, tone, heart, 60, 9, 0.7, 0.6); puff(a, dust, back, 18, 0.6, 7); scatter(a, paints, back, 26, 5); a.mark({ kind: 'cut', x: back.x, z: back.z, radius: 2.4, strength: 0.7, angle: turn });
  });
  return (t) => {
    const age = t - bursts, fill = part(t, num.impactAt, bursts), beat = 1 + 0.06 * Math.sin(t * 43); if (t < num.impactAt) return void (glow.intensity = 14 * part(t, 0, num.impactAt));
    pool.show(age < 0 ? 0.35 + 0.35 * ramp(fill, 0, 1) : 0.7 + 0.3 * (1 - Math.exp(-age * 8)), age < 0 ? 0.9 : 1 - ramp(age, 0.7, 1.5)); if (age < 0) tip.show(heart, (0.6 + 1.6 * fill ** 2) * beat, 0.7 + 0.5 * fill, { spin: t * 2.4, pull: 0.3 }); else if (age < BLOW) star.show(heart, s.size * 1.35, 0.62, { phase: 1.3 + (age / BLOW) * 0.7, spin: turn, pull: -1.5 });
    glow.position.copy(heart); glow.intensity = age < 0 ? 10 + 16 * fill : 44 * Math.exp(-age * 7);
  };
};
/** Büyük yıldız patlayınca ışığı ileri de sürer. */
const burstAhead = (a: Act, s: Polaris): number => { let n = 0; a.spot(1.2, 0, p); a.spot(s.far, 0, q); const from = p.clone(), to = q.clone(); from.y += 0.7; to.y += 0.7; a.along(from, to, 1.6, (u) => { a.hurt(u, s.share, a.dir.x, a.dir.z); n++; }); return n; };
export const starlet = starCut(SMALL);
export const polaris = starCut(GREAT);
