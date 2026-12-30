/** Yay dalışının üst kademeleri: çembere saçılan oklar · geri sekerken önden kapanan ok perdesi · yıldız yağmuru. */
import * as THREE from 'three';
import type { Act, Stage } from '../act';
import { TAU, arrow, part, ramp } from '../kit';
import { SHAPE, cardSpec, cards } from './cards';
import { embers, puff, spire } from './flourish';
import { twinkle } from './heavens';
import { crash, weigh, widest, type Manner } from './plunge-land';
import { ribbonSpec } from './ribbon';
import { sigil } from './sigil';
import { UP, paint, scatter } from './strike';

const p = new THREE.Vector3();
const q = new THREE.Vector3();
const way = new THREE.Vector3();
const side = new THREE.Vector3();
const foot = (a: Act, s: number, r: number, out: THREE.Vector3): THREE.Vector3 => { a.spot(Math.cos(s) * r, Math.sin(s) * r, out); return out; };
const loose = (a: Act, met: boolean, rate: number): void => { a.sound('bow_loose', a.origin, 0.6, 0, rate); a.sound('bow_hit', a.origin, met ? 0.7 : 0.3, 0, rate); };

// --- 2. kademe: oklar merkezden çembere fırlar, saplandıkları yerde halka kapanır ---

const CIRCLE: Manner = { share: 0.8, flash: 0.45, crowns: 0.25, hems: 0.2, ring: 0.4, cracks: 0.4 };
/** Ok sayısı, saplandığı yarıçap payı, boyu (m), uçuşu (sn), tepe yüksekliği (m), yerde kalışı (sn) */
const SPOKES = { n: 12, at: 0.92, long: 2, flies: 0.16, high: 2.2, stays: 0.95 } as const;
const PINNED = cardSpec({ shape: SHAPE.arrow, draw: 0.05, fade: 0.4, heat: 0.75 });
const STREAK = ribbonSpec({ sweep: 0, draw: SPOKES.flies, hold: 0.06, fade: 0.4, belly: 0.82 });
const ROPE = ribbonSpec({ draw: 0.2, hold: 0.22, fade: 0.45, belly: 0.5, spin: 0.5 });
export const arrowCircle: Stage = (a) => {
  const w = weigh(a), { fire, strike, frame } = crash(a, w, CIRCLE), { belts, dust, tone } = fire, darts = cards(a), { rng, num } = a, turn = rng.range(0, TAU), r = w.radius * SPOKES.at, closes = num.impactAt + SPOKES.flies; a.end = 3;
  a.at(num.impactAt, () => {
    loose(a, strike(), 0.8);
    for (let i = 0; i < SPOKES.n; i++) {
      const s = turn + (i / SPOKES.n) * TAU, tip = foot(a, s, r * rng.range(0.94, 1.06), q), start = p.copy(a.origin).addScaledVector(UP, 1), long = start.distanceTo(tip); way.subVectors(tip, start).divideScalar(long);
      for (const [width, heat, ink] of [[0.36, 0.45, 0.75], [0.13, 1.7, 0]] as const) { STREAK.center.copy(start); STREAK.x.copy(way); STREAK.y.copy(UP); belts.add(Object.assign(STREAK, { r0: long, r1: SPOKES.high * 0.5, width, heat, ink, delay: (i % 2) * 0.02 })); }
      side.subVectors(tip, a.origin).setY(0).normalize(); way.copy(side).multiplyScalar(-0.62).addScaledVector(UP, 1).normalize(); const size = SPOKES.long * rng.range(0.85, 1.15); PINNED.at.copy(tip).addScaledVector(way, size * 0.86); PINNED.axis.copy(way).negate(); darts.add(Object.assign(PINNED, { long: size, wide: 0.17, delay: SPOKES.flies, hold: SPOKES.stays + i * 0.018 })); // kart dipten uca çizilir: temreni toprakta
    }
  });
  a.at(closes, () => {
    a.blast(a.origin, w.radius, 1 - CIRCLE.share, num.push * 0.5); a.sound('step_wood', a.origin, 0.9, 0, 1.1); a.sound('sword_wind_hit', a.origin, 0.6, 0.03, 1.1); a.ctx.atmosphere.impulse(a.origin.x, a.origin.z, w.radius * 1.7, 2.4, 0.8);
    for (const [k, y, width, heat] of [[1, 0.5, 0.5, 0.45], [1, 1.15, 0.2, 1.2], [0.86, 0.25, 0.26, 0.8]] as const) for (let j = 0; j < 2; j++) { ROPE.center.copy(a.origin); ROPE.center.y += y; ROPE.x.copy(a.right); ROPE.y.copy(a.dir); belts.add(Object.assign(ROPE, { r0: r * k, r1: r * k * 1.05, from: turn + j * Math.PI, sweep: 3.5, width, heat, ink: 0.5 })); }
    for (let i = 0; i < SPOKES.n; i++) { const s = turn + (i / SPOKES.n) * TAU; foot(a, s, r, p); side.subVectors(p, a.origin).setY(0).normalize(); spire(a, belts, p, side, { tall: 1.2, lean: 1.2, wide: 0.24, heat: 0.7 }); embers(a, dust, tone, p, 5, 4); puff(a, dust, p, 1, 0.2, 2.4); }
  });
  return frame;
};

// --- 3. kademe: beden geri sekerken önündeki yaya oklardan perde iner ---

const CURTAIN: Manner = { share: 0.76, flash: 0.4, crowns: 0.2, hems: 0.2, ring: 0.35, cracks: 0.4 };
/** Perdenin tepesi (geri ve yukarı, m), tel sayısı, yayın yarı açısı (rad), inişi, bütün perdenin süresi (sn), tellerin yerde kalışı (sn) */
const VEIL = { back: 2.2, high: 4.6, n: 15, half: 1.45, falls: 0.13, lasts: 0.3, stays: 0.75, long: 1.7 } as const;
const THREAD = ribbonSpec({ sweep: 0, draw: VEIL.falls, hold: 0.14, fade: 0.42, belly: 0.8 });
const QUILL = cardSpec({ shape: SHAPE.feather, draw: 0.9, hold: 0, fade: 0.5, ease: 1.4 });
const BOW = ribbonSpec({ draw: 0.18, hold: 0.14, fade: 0.4, belly: 0.5, ink: 0.7 });
export const arrowCurtain: Stage = (a) => {
  const w = weigh(a), { fire, strike, frame } = crash(a, w, CURTAIN), { belts, dust, tone } = fire, darts = cards(a), { rng, num } = a, apex = a.origin.clone().addScaledVector(a.dir, -VEIL.back).addScaledVector(UP, VEIL.high), hand = rng.next() < 0.5 ? -1 : 1, starts = num.impactAt + 0.05; a.end = 3;
  a.at(num.impactAt, () => { loose(a, strike(), 0.75); way.copy(a.dir).negate(); for (let i = 0; i < 3; i++) { a.spot(-0.3, (i - 1) * 0.4, q); spire(a, belts, q, way, { tall: rng.range(2.4, 3.4), lean: 0.7, wide: 0.4, heat: 0.8, delay: i * 0.02 }); } });
  a.at(starts, () => { // tepede gerilen büyük yay ve iki yana açılan tüyler
    for (const [r, width, heat] of [[2.1, 0.5, 0.45], [1.8, 0.16, 1.6]] as const) { BOW.center.copy(apex).addScaledVector(UP, -r * 0.75); BOW.x.copy(a.right); BOW.y.copy(UP); belts.add(Object.assign(BOW, { r0: r, r1: r, from: 0.15, sweep: Math.PI - 0.3, width, heat })); }
    for (let i = 0; i < 12; i++) { const s = hand * (i / 11 - 0.5) * 2.6, long = rng.range(0.6, 1.2); QUILL.at.copy(apex).addScaledVector(a.right, Math.sin(s) * 1.6).addScaledVector(UP, Math.cos(s) * 0.7 - 1); QUILL.axis.copy(a.right).multiplyScalar(Math.sin(s)).addScaledVector(UP, Math.cos(s)).normalize(); QUILL.move.copy(QUILL.axis).multiplyScalar(0.9).addScaledVector(UP, -rng.range(1.6, 2.8)); darts.add(Object.assign(QUILL, { long, wide: long * 0.18, delay: rng.range(0, 0.1), heat: 0.7 })); }
  });
  for (let i = 0; i < VEIL.n; i++) a.at(starts + (i / (VEIL.n - 1)) * VEIL.lasts, () => { // bir uçtan öbürüne süpürerek iner
    const k = i / (VEIL.n - 1), s = hand * VEIL.half * (2 * k - 1), r = w.radius * (0.82 + 0.2 * (i % 2)); a.spot(Math.cos(s) * r, Math.sin(s) * r, q); p.copy(apex).addScaledVector(a.right, Math.sin(s) * 1.5).addScaledVector(UP, Math.cos(s) * 0.4); way.subVectors(q, p); const long = way.length(); way.divideScalar(long);
    for (const [width, heat, ink] of [[0.42, 0.4, 0.8], [0.15, 1.7, 0]] as const) { THREAD.center.copy(p); THREAD.x.copy(way); THREAD.y.copy(UP); belts.add(Object.assign(THREAD, { r0: long, r1: 0.35, width, heat, ink })); }
    const size = VEIL.long * rng.range(0.85, 1.2); PINNED.at.copy(q).addScaledVector(way, -size * 0.86); PINNED.axis.copy(way); darts.add(Object.assign(PINNED, { long: size, wide: 0.15, delay: VEIL.falls, hold: VEIL.stays - k * 0.2 }));
    side.subVectors(q, a.origin).setY(0).normalize(); spire(a, belts, q, side, { tall: 1.3, lean: 0.9, wide: 0.24, heat: 0.7, delay: VEIL.falls }); if (i % 2) return; embers(a, dust, tone, q, 6, 5, 1.2); puff(a, dust, q, 2, 0.2, 2.6); if (i % 4 === 0) { a.sound('bow_loose', apex, 0.4, 0, 1 + k * 0.4); a.sound('bow_hit', q, 0.35, VEIL.falls, 1.1 + k * 0.3); }
  });
  for (const at of [0.35, 1]) a.at(starts + at * VEIL.lasts + VEIL.falls, () => { a.blast(a.origin, w.radius, (1 - CURTAIN.share) / 2, at === 1 ? num.push * 0.6 : 0); a.ctx.atmosphere.impulse(a.origin.x + a.dir.x * w.radius * 0.7, a.origin.z + a.dir.z * w.radius * 0.7, w.radius, 2, 0.7); a.ctx.cameraFx.shake(0.12, 0.16); });
  return frame;
};

// --- 4. kademe: yıldızlar aynı yamaçtan yağar, en sonuncusu ortaya düşer ---

const RAIN: Manner = { share: 0.72, flash: 0.32, crowns: 0.2, hems: 0.2, ring: 0.4, cracks: 0.3 };
/** Yıldız sayısı, yağış süresi (sn), birinin inişi (sn), yüksekliği (m); hasarın bölündüğü vuruş sayısı; saplı kalan gerçek ok */
const STARS = { n: 26, lasts: 0.8, falls: 0.17, high: 10, beats: 4, stuck: 3 } as const;
const METEOR = ribbonSpec({ sweep: 0, draw: STARS.falls, hold: 0.03, fade: 0.38, belly: 0.9 });
const SPLASH = ribbonSpec({ draw: 0.14, hold: 0.03, fade: 0.32, belly: 0.5, flat: 0.5, ink: 0.4 });
/** Yağmurun en geniş çemberi, vuruş yarıçapının katı */
const SPREAD = 1.15;
export const starRain: Stage = (a) => {
  const w = weigh(a), { fire, strike, frame } = crash(a, w, RAIN), { belts, dust, tone } = fire, sky = cards(a), chips = paint(a), pool = sigil(a, 'night', w.radius * 1.4, widest(a) * 1.4), shafts = Array.from({ length: STARS.stuck }, () => arrow(a)), { rng, num } = a, hand = rng.next() < 0.5 ? -1 : 1, slant = a.right.clone().multiplyScalar(hand * 0.55).addScaledVector(a.dir, 0.2).addScaledVector(UP, -1).normalize(), starts = num.impactAt + 0.04, n = Math.max(12, a.count(STARS.n)); a.end = 3.2;
  const tips = shafts.map((_, i) => foot(a, 0.8 + (i / STARS.stuck) * TAU, w.radius * 0.4, new THREE.Vector3()));
  a.at(0, () => pool.place(a.ctx.terrain, a.origin.x, a.origin.z, a.cast.seed)); a.at(num.impactAt, () => { loose(a, strike(), 0.7); a.sound('storm_gather', a.origin, 0.6, 0, 1.6); shafts.forEach((s) => { s.tint('#ffe2a3'); s.object.visible = true; }); });
  for (let i = 0; i < n; i++) {
    const last = i === n - 1, k = i / (n - 1), s = i * 2.4 + rng.range(-0.4, 0.4), r = last ? 0 : w.radius * SPREAD * Math.sqrt(rng.range(0.06, 1)), big = last ? 2.1 : rng.range(0.6, 1.15), at = starts + k * STARS.lasts, tip = foot(a, s, r, new THREE.Vector3());
    a.at(at, () => { // aynı yamaçtan inen kuyruklu yıldız
      const long = STARS.high * rng.range(0.75, 1.1); p.copy(tip).addScaledVector(slant, -long); way.copy(slant).multiplyScalar(long); twinkle(sky, p, { size: 0.75 * big, draw: STARS.falls, hold: 0.03, fade: 0.2, spin: 6, ease: -1.3 }, way);
      for (const [width, heat, ink] of [[0.6, 0.35, 0.45], [0.2, 1.7, 0]] as const) { METEOR.center.copy(p); METEOR.x.copy(slant); METEOR.y.copy(UP); belts.add(Object.assign(METEOR, { r0: long, r1: 0.2, width: width * big, heat, ink })); }
    });
    a.at(at + STARS.falls, () => {
      p.copy(tip).addScaledVector(UP, 0.2); SPLASH.center.copy(p); SPLASH.x.copy(a.right); SPLASH.y.copy(a.dir); belts.add(Object.assign(SPLASH, { r0: 0.45 * big, r1: 0.95 * big, from: s, sweep: 5.6, width: 0.2 * big, heat: 0.9 })); twinkle(sky, p.addScaledVector(UP, 0.2), { size: 0.9 * big, draw: 0.05, hold: 0.04, fade: 0.28, spin: 2 });
      side.copy(slant).negate(); spire(a, belts, tip, side, { tall: 1.3 * big, lean: 0.8, wide: 0.22, heat: 0.8 }); embers(a, dust, tone, tip, last ? 40 : 5, last ? 8 : 4, 1.2); puff(a, dust, tip, last ? 12 : 1, 0.2, last ? 6 : 2); if (i % 5 === 0) { a.sound('seal_close', tip, 0.4, 0, 1.3 + k * 0.6); scatter(a, chips, tip, 6, 3.4); }
      if (last) { a.sound('staff_hit', tip, 0.9, 0, 0.7); a.ctx.cameraFx.shake(0.24, 0.24); a.ctx.atmosphere.impulse(tip.x, tip.z, w.radius * 1.6, 2.6, 0.8); }
    });
  }
  for (let i = 0; i < STARS.beats; i++) { const k = (i + 1) / STARS.beats; a.at(starts + STARS.falls + k * STARS.lasts, () => { a.blast(a.origin, w.radius, (1 - RAIN.share) / STARS.beats, k === 1 ? num.push : 0); a.ctx.cameraFx.shake(0.1, 0.14); }); }
  return (t) => { frame(t); const age = t - num.impactAt, sunk = ramp(t, a.end - 0.6, a.end); pool.show(0.3 + 0.7 * part(age, 0, 0.5), age < 0 ? 0 : 1 - ramp(age, 1.3, 2)); shafts.forEach((s, i) => { s.aim(q.copy(tips[i]!).addScaledVector(slant, 0.16 + sunk), slant); s.heat = 0.6 * Math.exp(-t * 5); }); };
};
