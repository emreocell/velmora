/** Asa dalışının kademeleri: rüzgâr yastığı · açılan mühür ve dalgası · mühürden kalkan ışık sütunları · yere inen takım yıldızı. */
import * as THREE from 'three';
import type { Act, Stage } from '../act';
import { MOTE, TAU, motes, part, ramp } from '../kit';
import { SHAPE, cardSpec, cards } from './cards';
import { embers, puff, spire } from './flourish';
import { constellation, twinkle } from './heavens';
import { crash, weigh, widest, type Manner } from './plunge-land';
import { ribbonSpec } from './ribbon';
import { sigil } from './sigil';
import { UP, paint, scatter } from './strike';

const p = new THREE.Vector3();
const way = new THREE.Vector3();
const side = new THREE.Vector3();
const ring = (s: number, out: THREE.Vector3): THREE.Vector3 => out.set(Math.cos(s), 0, Math.sin(s));
/** Çemberde yere basan nokta. */
const foot = (a: Act, s: number, r: number, out: THREE.Vector3): THREE.Vector3 => { ring(s, out).multiplyScalar(r).add(a.origin); out.y = a.ground(out.x, out.z); return out; };
const chime = (a: Act, met: boolean, rate: number): void => { a.sound('seal_close', a.origin, 0.2, 0, rate); a.sound('staff_hit', a.origin, met ? 0.7 : 0.3, 0, rate * 0.9); };

// --- 1. kademe: hava yastığı ezilir, kenarından kıvrılarak taşar ---

const CUSHION: Manner = { share: 1, flash: 0.3, crowns: 0.25, hems: 0.4, ring: 0.38, cracks: 0.25 };
/** Yastığın alttan üste katları: yarıçap payı, yükseklik (m), en (m), ısı, gecikme (sn) */
const LAYERS = [{ r: 1.05, y: 0.3, width: 0.95, heat: 0.2, delay: 0 }, { r: 0.86, y: 0.7, width: 0.7, heat: 0.45, delay: 0.03 }, { r: 0.62, y: 1.15, width: 0.5, heat: 0.35, delay: 0.06 }, { r: 0.38, y: 1.6, width: 0.36, heat: 0.8, delay: 0.09 }] as const;
const PAD = ribbonSpec({ draw: 0.2, hold: 0.06, fade: 0.5, spin: 2.6, flat: 0.35, belly: 0.55, ink: 0.75 });
/** Kenarda dışa yuvarlanan kıvrımlar: çift sayı ve arkadaki açıklık, kameraya yandan çizgi gibi görüneni önler */
const CURLS = 10;
const CURL_GAP = 0.8;
const CURL = ribbonSpec({ draw: 0.22, hold: 0.06, fade: 0.36, belly: 0.4, ink: 0.55 });
const LEAVES = 46;
export const windCushion: Stage = (a) => {
  const w = weigh(a), { fire, strike, frame } = crash(a, w, CUSHION), bits = motes(a), { rng, num } = a, turn = rng.range(0, TAU), behind = Math.atan2(-a.dir.z, -a.dir.x) + CURL_GAP / 2; a.end = 2.8;
  a.at(num.impactAt, () => {
    const met = strike(); chime(a, met, 0.8); a.sound('sword_wind_hit', a.origin, 1, 0, 0.7); a.sound('sword_wind_cast', a.origin, 0.7, 0.05, 0.8); a.ctx.atmosphere.impulse(a.origin.x, a.origin.z, w.radius * 1.8, 3, 1.1);
    for (const { r, y, ...look } of LAYERS) for (let k = 0; k < 2; k++) { PAD.center.copy(a.origin); PAD.center.y += y; PAD.x.copy(a.right); PAD.y.copy(a.dir); fire.belts.add(Object.assign(PAD, look, { r0: w.radius * r * 0.45, r1: w.radius * r * 1.1, from: turn + r * 5 + k * Math.PI, sweep: rng.range(2.7, 3.6), rise: -y * 0.3 })); }
    for (let i = 0; i < CURLS; i++) { // havanın yere çarpıp geri kıvrılan dudağı
      const s = behind + ((i + 0.5 + rng.range(-0.25, 0.25)) / CURLS) * (TAU - CURL_GAP), size = rng.range(0.5, 1) * (0.8 + 0.4 * w.share); foot(a, s, w.radius * rng.range(0.78, 0.95), p); ring(s, way); CURL.center.copy(p).addScaledVector(UP, size * 0.95); CURL.x.copy(way).negate(); CURL.y.copy(UP).negate();
      for (const [k, width, heat] of [[1, 0.42, 0.5], [0.72, 0.18, 1.3]] as const) fire.belts.add(Object.assign(CURL, { r0: size * 1.5 * k, r1: size * 0.16 * k, from: 0.5, sweep: 5.6, width, heat, delay: 0.05 + rng.range(0, 0.06) }));
      puff(a, fire.dust, p, 3, 0.3, 2.6, 1.2);
    }
    for (let i = 0; i < a.count(LEAVES); i++) { const s = rng.range(0, TAU), r = rng.range(0.4, 1) * w.radius, v = rng.range(3, 8), leaf = i % 3 ? MOTE.straw : MOTE.leaf; foot(a, s, r * 0.6, p); ring(s, way); leaf.roll = s; bits.fling(leaf, p.x, p.y + 0.3, p.z, way.x * v - way.z * 3, rng.range(2.5, 7), way.z * v + way.x * 3, rng.range(0.9, 1.7)); }
  });
  return frame;
};

// --- 2. kademe: mühür açılır, kenarından dalga kalkıp yürür ---

const SEAL: Manner = { share: 0.8, flash: 0.35, crowns: 0.2, hems: 0.2, ring: 0.45, cracks: 0.3 };
/** Mührün açılması, kalması, sönmesi; dalganın kalkışı (sn), adım sayısı ve boyu (m) */
const STAMP = { opens: 0.16, stays: 0.75, fades: 0.7, wave: 0.12, steps: 5, gap: 0.055, tall: 1.9 } as const;
const WALL = ribbonSpec({ draw: 0.16, hold: 0.03, fade: 0.28, belly: 0.5, spin: 1.2 });
const COLLAR = ribbonSpec({ draw: 0.26, hold: 0.05, fade: 0.4, flat: 0.25, spin: 3 });
const COLLARS = 7;
export const sealWave: Stage = (a) => {
  const w = weigh(a), { fire, strike, frame } = crash(a, w, SEAL), stamp = sigil(a, 'seal', w.radius * 1.5, widest(a) * 1.5), { rng, num } = a, starts = num.impactAt + STAMP.wave; a.end = 3;
  a.at(0, () => stamp.place(a.ctx.terrain, a.origin.x, a.origin.z, a.cast.seed));
  a.at(num.impactAt, () => {
    chime(a, strike(), 0.7);
    for (let i = 0; i < COLLARS; i++) { const k = i / COLLARS, r = w.radius * (0.16 + 0.3 * k); COLLAR.center.copy(a.origin); COLLAR.center.y += 0.1; COLLAR.x.copy(a.right); COLLAR.y.copy(a.dir); fire.belts.add(Object.assign(COLLAR, { r0: r, r1: r * rng.range(0.6, 1.1), from: rng.range(0, TAU), sweep: rng.range(2.6, 4.4), rise: rng.range(1.4, 3.2) * (0.8 + 0.4 * w.share), width: rng.range(0.14, 0.4), heat: rng.range(0.4, 1.2), ink: rng.range(0.3, 0.8), delay: k * 0.12 })); }
  });
  for (let n = 0; n < STAMP.steps; n++) a.at(starts + n * STAMP.gap, () => { // her adımda duvar biraz ötede ve daha alçak
    const k = n / (STAMP.steps - 1), r = w.radius * (0.55 + 0.95 * k), tall = STAMP.tall * (1 - 0.55 * k) * (0.8 + 0.4 * w.share); if (n === 1) { a.blast(a.origin, w.radius, 1 - SEAL.share, 0); a.sound('staff_wind_hit', a.origin, 0.9, 0, 0.8); a.ctx.atmosphere.impulse(a.origin.x, a.origin.z, w.radius * 1.7, 2.6, 0.8); }
    for (let j = 0; j < 3; j++) { WALL.center.copy(a.origin); WALL.center.y += tall * (0.25 + j * 0.22); WALL.x.copy(a.right); WALL.y.copy(a.dir); fire.belts.add(Object.assign(WALL, { r0: r, r1: r * 1.12, from: rng.range(0, TAU), sweep: rng.range(3.4, 5), rise: rng.range(-0.2, 0.2), width: tall * (0.62 - j * 0.16), heat: 0.4 + j * 0.5, ink: j ? 0.3 : 0.9 })); }
    const m = 9; for (let i = 0; i < m; i++) { const s = ((i + rng.next()) / m) * TAU; foot(a, s, r, p); ring(s, way); spire(a, fire.belts, p, way, { tall: tall * 0.8, lean: 0.7, wide: 0.22, heat: 0.7 }); if (i % 3 === 0) { embers(a, fire.dust, fire.tone, p, 4, 4); puff(a, fire.dust, p, 1, 0.2, 2.4); } }
  });
  return (t) => { frame(t); const age = t - num.impactAt; stamp.show(0.3 + 0.7 * (1 - (1 - part(age, 0, STAMP.opens)) ** 3), age < 0 ? 0 : (0.72 + 0.6 * Math.exp(-age * 6)) * (1 - ramp(age, STAMP.stays, STAMP.stays + STAMP.fades))); };
};

// --- 3. kademe: mühürde sırayla ışık sütunları kalkar ---

const PILLARS: Manner = { share: 0.76, flash: 0.35, crowns: 0.2, hems: 0.3, ring: 0.4, cracks: 0.3 };
/** Sütun halkaları: sayı, yarıçap payı, boy (m), ilk sütun ve aralık (sn) */
const COURTS = [{ n: 3, at: 0.36, tall: 7.5, delay: 0.06, gap: 0.03 }, { n: 7, at: 0.86, tall: 5.6, delay: 0.17, gap: 0.028 }] as const;
const SHAFT = cardSpec({ shape: SHAPE.pillar, draw: 0.16, fade: 0.5, ease: 3 });
const HALO = ribbonSpec({ draw: 0.14, hold: 0.12, fade: 0.34, spin: 2, belly: 0.5 });
export const lightCourt: Stage = (a) => {
  const w = weigh(a), { fire, strike, frame } = crash(a, w, PILLARS), beams = cards(a), stamp = sigil(a, 'seal', w.radius * 1.1, widest(a) * 1.1), { rng, num } = a, turn = rng.range(0, TAU); a.end = 3;
  a.at(0, () => stamp.place(a.ctx.terrain, a.origin.x, a.origin.z, a.cast.seed)); a.at(num.impactAt, () => chime(a, strike(), 0.7));
  COURTS.forEach(({ n, at, tall, delay, gap }, row) => a.at(num.impactAt + delay, () => {
    a.blast(a.origin, w.radius, (1 - PILLARS.share) / COURTS.length, row ? num.push * 0.6 : 0); a.sound('seal_close', a.origin, 0.3, 0, 1.2 + row * 0.3); a.sound('staff_wind_hit', a.origin, 0.6, 0, 1.3 - row * 0.2); a.ctx.cameraFx.shake(0.14, 0.18);
    for (let i = 0; i < n; i++) {
      const s = turn + row * 0.4 + (i / n) * TAU, late = i * gap, long = tall * rng.range(0.8, 1.15) * (0.8 + 0.3 * w.share), wide = long * 0.13; foot(a, s, w.radius * at, p); ring(s, way); SHAFT.at.copy(p); SHAFT.at.y -= 0.2; SHAFT.axis.copy(way).multiplyScalar(0.07).add(UP).normalize();
      beams.add(Object.assign(SHAFT, { long, wide, delay: late, hold: 0.42 + rng.range(0, 0.12), heat: 0.62 })); beams.add(Object.assign(SHAFT, { long: long * 0.7, wide: wide * 0.4, delay: late + 0.02, hold: 0.36, heat: 1.1 })); // geniş turuncu gövde, içinde ak öz
      for (let k = 0; k < 2; k++) { HALO.center.copy(p); HALO.center.y += 0.25 + k * long * 0.3; HALO.x.copy(a.right); HALO.y.copy(a.dir); fire.belts.add(Object.assign(HALO, { r0: wide * (1.5 - k * 0.4), r1: wide * (1.9 - k * 0.4), from: s, sweep: 5.4, rise: 0.3, width: 0.13, heat: 1, ink: 0.4, delay: late + k * 0.06 })); }
      for (let k = 0; k < 2; k++) { ring(s + Math.PI * k, side); spire(a, fire.belts, p, side, { tall: 1, lean: 1.1, wide: 0.2, heat: 0.7, delay: late }); } embers(a, fire.dust, fire.tone, p, 7, 5, 1.6); puff(a, fire.dust, p, 1, 0.2, 2);
    }
  }));
  return (t) => { frame(t); const age = t - num.impactAt; stamp.show(0.4 + 0.6 * part(age, 0, 0.12), age < 0 ? 0 : (0.9 + 0.5 * Math.exp(-age * 6)) * (1 - ramp(age, 0.8, 1.5))); };
};

// --- 4. kademe: takım yıldızı gökten iner, yere basınca telleri gerilir ---

const DESCENT: Manner = { share: 0.74, flash: 0.32, crowns: 0.2, hems: 0.25, ring: 0.45, cracks: 0.3 };
/** Yıldızların başladığı yükseklik (m), inişi, aralığı (sn), yerdeki kalışı (sn) ve göğe uzanan ışık izinin eni (m) */
const FALL = { high: 9, seconds: 0.2, gap: 0.026, delay: 0.04, stays: 0.85, trail: 0.34 } as const;
/** Büyük kepçe değil, bize ait bir şekil: halka ve ortasından çıkan yay. Kutupsal: açı payı, yarıçap payı */
const FIGURE = [[0, 0], [0.02, 0.5], [0.17, 0.95], [0.36, 0.72], [0.52, 1], [0.66, 0.6], [0.83, 0.92], [0.93, 0.62]] as const;
const LINKS = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 1], [0, 3], [0, 5]] as const;
const TRAIL = ribbonSpec({ sweep: 0, draw: FALL.seconds, hold: 0.05, fade: 0.45, belly: 0.85, ink: 0.35 });
const LAND = ribbonSpec({ draw: 0.16, hold: 0.04, fade: 0.36, belly: 0.5, flat: 0.5, ink: 0.4 });
export const starDescent: Stage = (a) => {
  const w = weigh(a), { fire, strike, frame } = crash(a, w, DESCENT), sky = cards(a), paints = paint(a), pool = sigil(a, 'night', w.radius * 1.5, widest(a) * 1.5), { rng, num } = a, turn = rng.range(0, TAU), starts = num.impactAt + FALL.delay, lands = starts + FALL.seconds, points = FIGURE.map(([s, r]) => { const at = foot(a, turn + s * TAU, w.radius * r, new THREE.Vector3()); at.y += 0.55; return at; }), slant = a.right.clone().multiplyScalar(0.28).addScaledVector(UP, -1).normalize(); a.end = 3.2;
  a.at(0, () => pool.place(a.ctx.terrain, a.origin.x, a.origin.z, a.cast.seed)); a.at(num.impactAt, () => { chime(a, strike(), 0.62); a.sound('sword_storm_hit', a.origin, 0.6, 0, 0.8); });
  points.forEach((at, i) => {
    a.at(starts + i * FALL.gap, () => { const high = FALL.high * rng.range(0.7, 1); p.copy(at).addScaledVector(slant, -high); way.copy(slant).multiplyScalar(high); twinkle(sky, p, { size: rng.range(0.7, 1.1), draw: FALL.seconds, hold: 0.05, fade: 0.25, spin: 4, ease: -1.6 }, way); for (const [width, heat, ink] of [[FALL.trail, 0.5, 0.7], [FALL.trail * 0.4, 1.9, 0]] as const) { TRAIL.center.copy(p); TRAIL.x.copy(slant); TRAIL.y.copy(a.right); fire.belts.add(Object.assign(TRAIL, { r0: high, r1: 0, width, heat, ink })); } });
    a.at(lands + i * FALL.gap, () => { // yere basan yıldızın halkası ve kıvılcımı
      for (const [r, width] of [[0.95, 0.2], [0.5, 0.12]] as const) { LAND.center.copy(at); LAND.center.y -= 0.35; LAND.x.copy(a.right); LAND.y.copy(a.dir); fire.belts.add(Object.assign(LAND, { r0: r * 0.7, r1: r * 1.15, from: rng.range(0, TAU), sweep: 5.8, width, heat: 0.9 })); }
      embers(a, fire.dust, fire.tone, at, 9, 5, 1.1); p.copy(at).setY(at.y - 0.5); puff(a, fire.dust, p, 2, 0.2, 2.6); if (i % 3 === 0) { a.sound('seal_close', at, 0.45, 0, 1.5 + i * 0.08); scatter(a, paints, p, 6, 3.4); } });
  });
  a.at(lands, () => { a.blast(a.origin, w.radius, (1 - DESCENT.share) * 0.5, 0); constellation(a, fire.belts, sky, points, LINKS, { size: 0.62, delay: 0.02, pace: FALL.gap, hold: FALL.stays, fade: 0.5, wide: 0.17, heat: 1.5 }); a.ctx.cameraFx.shake(0.16, 0.24); });
  a.at(lands + points.length * FALL.gap, () => {
    a.blast(a.origin, w.radius, (1 - DESCENT.share) * 0.5, num.push * 0.6); a.sound('seal_close', a.origin, 0.4, 0, 0.9); a.ctx.atmosphere.impulse(a.origin.x, a.origin.z, w.radius * 1.6, 2.2, 0.8);
    for (let i = 0; i < a.count(26); i++) { foot(a, rng.range(0, TAU), w.radius * rng.range(0.1, 1.1), p); p.y += 0.3; way.set(rng.range(-0.4, 0.4), rng.range(0.8, 3), rng.range(-0.4, 0.4)); twinkle(sky, p, { size: rng.range(0.1, 0.32), draw: rng.range(0.7, 1.3), hold: 0, fade: rng.range(0.3, 0.6), spin: rng.range(-3, 3), delay: rng.range(0, 0.3), ease: 1.4 }, way); } // gölden göğe dönen yıldızlar
  });
  return (t) => { frame(t); const age = t - num.impactAt; pool.show(0.35 + 0.65 * (1 - Math.exp(-Math.max(0, age) * 7)), age < 0 ? 0 : 1 - ramp(age, 1.3, 2.1)); };
};
