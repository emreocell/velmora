/** Dalışın çarpışı: donan ak parıltı, yere yayılan ateşli halka, kabaran toprak. `cast.power` yüksekliği taşır; alan ve gösteri onunla büyür. */
import * as THREE from 'three';
import type { Particles } from '../../fx/particles/particles';
import type { Act, Stage } from '../act';
import { PLUNGE } from '../balance';
import { TAU, arrow, debris, part, ramp, stain } from '../kit';
import { SHAPE, cardSpec, cards } from './cards';
import { drip, embers, puff, spire } from './flourish';
import { orb } from './orb';
import { toneOf, type Tone } from './palette';
import { ribbonSpec, ribbons, type Ribbons } from './ribbon';
import { sigil } from './sigil';
import { UP, paint, scatter } from './strike';
import { SLAB } from './sword';

const p = new THREE.Vector3();
const q = new THREE.Vector3();
const way = new THREE.Vector3();

/** Çarpışın boyu: 0..1 yükseklik payı ve vuruş yarıçapı, m */
interface Weight { share: number; radius: number }
const weigh = (a: Act): Weight => { const share = Math.min(1, Math.max(0, (a.cast.power - 1) / (PLUNGE.power - 1))); return { share, radius: a.num.radius * (1 + (PLUNGE.wide - 1) * share) }; };
/** En yüksekten düşüşün vuruş yarıçapı, m */
const widest = (a: Act): number => a.num.radius * PLUNGE.wide;

/** Çarpınca donma: hız payı ve süre, sn */
const FREEZE = { scale: 0.05, seconds: 0.09 } as const;
/** Ateşli halka: diskin yarıçapı (m), vuruş yarıçapına göre varacağı yer, donarken görünen payı, yayılma ve sönme (1/sn) */
const RING = { disc: 11, over: 1.25, more: 0.7, start: 0.42, rate: 4.6, fade: 2.1, light: 1.15 } as const;
/** Topraktan kalkan ışık dillerinin iki sırası: sayı, yarıçap payı, boy (m), yatıklık, en (m), gecikme (sn) */
const CROWNS = [{ n: 22, at: 0.3, tall: 2.6, lean: 0.75, wide: 0.24, delay: 0 }, { n: 26, at: 0.72, tall: 1.3, lean: 1.2, wide: 0.15, delay: 0.09 }] as const;
const HEM = ribbonSpec({ draw: 0.2, hold: 0.03, fade: 0.38, flat: 0.6, belly: 0.55 });
const HEMS = 7;
/** Parıltının boyu (m), sönmesi (1/sn) ve açılma hızı (1/sn) */
const FLASH = { size: 4.6, grow: 2.2, rate: 2.4, high: 1.1 } as const;
const LAMP = { intensity: 36, fade: 5, high: 1.3 } as const;

interface Fire { belts: Ribbons; dust: Particles; tone: Tone }
/** Kademenin ana şekli öne çıksın diye ortak çarpışın katları: hasar payı, parıltı, ışık dilleri, yatık kuşaklar, ateşli halka ve çatlaklar */
interface Manner { share: number; flash: number; crowns: number; hems: number; ring: number; cracks: number }
const PLAIN: Manner = { share: 1, flash: 0.8, crowns: 1, hems: 1, ring: 1, cracks: 1 };
/** Bütün dalışların ortak çarpışı; vuran `strike`, kareyi süren `frame`. */
const crash = (a: Act, w: Weight, manner: Manner = PLAIN): { fire: Fire; strike: () => boolean; frame: (t: number) => void } => {
  const paints = paint(a), { dust } = paints, belts = ribbons(a), tone = toneOf(a), fire: Fire = { belts, dust, tone }, rocks = debris(a), { rng, ctx, num } = a, ring = sigil(a, 'blaze', RING.disc), star = orb(a, 'star'), tip = orb(a, 'tip'), glow = a.lamp(tone.lamp), turn = rng.range(0, TAU), cracks = [0, 1, 2].map((i) => stain(a, 'cut', 3, i ? '#ffcf86' : '#ff9a3c')), edge = w.radius * RING.over + RING.more, big = 0.75 + 0.45 * w.share;
  a.at(0, () => { ring.place(ctx.terrain, a.origin.x, a.origin.z, a.cast.seed); cracks.forEach((c, i) => c.place(ctx.terrain, a.origin.x, a.origin.z, a.cast.seed + i, turn + (i * Math.PI) / 3 + rng.range(-0.2, 0.2))); });
  const strike = (): boolean => {
    a.impact(a.origin, { kind: 'cut', x: a.origin.x, z: a.origin.z, radius: w.radius * 0.42, strength: 0.5 + 0.3 * w.share, angle: turn }); const met = a.blast(a.origin, w.radius, manner.share) > 0;
    for (const { n: most, at, tall, lean, wide, delay } of CROWNS) for (let i = 0, n = Math.round(most * manner.crowns * Math.max(a.rate, 0.6)); i < n; i++) { const s = turn + ((i + rng.range(-0.35, 0.35)) / n) * TAU, r = w.radius * at * rng.range(0.75, 1.2); way.set(Math.cos(s), 0, Math.sin(s)); q.copy(a.origin).addScaledVector(way, r); q.y = a.ground(q.x, q.z); spire(a, belts, q, way, { tall: tall * big * rng.range(0.6, 1.2), lean: lean * rng.range(0.6, 1.4), wide, heat: rng.range(0.4, 1.4), ink: 0.55, delay: delay + rng.range(0, 0.04) }); }
    for (let i = 0; i < Math.round(HEMS * manner.hems); i++) { const r = edge * rng.range(0.3, 0.8); HEM.center.copy(a.origin); HEM.center.y += rng.range(0.15, 0.4); HEM.x.copy(a.right); HEM.y.copy(a.dir); belts.add(Object.assign(HEM, { r0: r * 0.7, r1: r * 1.25, from: turn + i * 2.4, sweep: rng.range(1.6, 3), rise: rng.range(0.1, 0.8), width: rng.range(0.25, 0.6), heat: rng.range(0.4, 1.1), ink: 0.7, delay: i * 0.018 })); }
    for (let i = 0; i < a.count(16 + 22 * w.share); i++) { const s = rng.range(0, TAU), v = rng.range(1.5, 5.5), r = rng.range(0.3, 1.4); rocks.throw(ctx.terrain, a.origin.x + Math.cos(s) * r, a.origin.y + 0.1, a.origin.z + Math.sin(s) * r, Math.cos(s) * v, rng.range(3, 7.5) * big, Math.sin(s) * v, 0.05 + 0.22 * rng.next() ** 2.4, SLAB, rng); }
    embers(a, dust, tone, a.origin, 60 + 40 * w.share, 8 * big, 0.9, 0.6); puff(a, dust, a.origin, 26 + 16 * w.share, 0.8, w.radius * 1.9, 0.9); scatter(a, paints, a.origin, 24 + 26 * w.share, 3.4 + 2.4 * w.share);
    for (let i = 0; i < 6; i++) { const s = turn + (i / 6) * TAU; way.set(Math.cos(s), 1.3, Math.sin(s)).normalize(); drip(a, dust, p.copy(a.origin).addScaledVector(way, 0.7), way, 5, 7, 0.08); }
    ctx.atmosphere.impulse(a.origin.x, a.origin.z, edge + 1.5, 2 + w.share, 0.9); a.kick(q.copy(UP).negate(), 0.016 + 0.014 * w.share, 0.34); ctx.cameraFx.shake(0.22 + 0.36 * w.share, 0.24 + 0.16 * w.share); ctx.cameraFx.punch(2 + 2.5 * w.share, 0.24); ctx.cameraFx.slowmo(FREEZE.scale, FREEZE.seconds);
    a.sound(`plunge_tail_${num.weapon}`, a.origin, 0.6 + 0.4 * w.share); return met;
  };
  const frame = (t: number): void => {
    const age = t - num.impactAt, live = Math.max(0, age), gone = 1 - Math.exp(-live * RING.rate); ring.show(edge * (RING.start + (1 - RING.start) * gone), age < 0 ? 0 : manner.ring * RING.light * Math.exp(-live * RING.fade) * (1 - ramp(t, 1, 1.5)));
    p.copy(a.origin); p.y += FLASH.high; const open = live * FLASH.rate; if (age >= 0 && open < 1) star.show(p, (FLASH.size + FLASH.grow * w.share) * (0.6 + 0.4 * manner.flash) * (1 + open * 0.3), manner.flash, { phase: 1.28 + open * 0.72, spin: turn, pull: -1 });
    p.copy(a.origin); p.y += 0.3; tip.show(p, 1.9 * big, manner.flash * (age < 0 ? 0.8 : 1.1 * Math.exp(-live * 13)), { spin: turn, pull: -0.5 });
    glow.position.copy(a.origin); glow.position.y += LAMP.high; glow.intensity = (0.4 + 0.6 * manner.flash) * (age < 0 ? 12 : LAMP.intensity * Math.exp(-live * LAMP.fade));
    for (const c of cracks) { c.grow = manner.cracks * part(age, 0, 0.09) * (0.75 + 0.25 * w.share); c.glow = age < 0 ? 0 : 1.1 * Math.exp(-age * 2.6); c.fade = 1 - ramp(t, a.end - 0.9, a.end); }
  };
  return { fire, strike, frame };
};

// --- Kılıç: gökten inen tek ışık çizgisi, saplandığı yerde çatlar ---

const BOLT = ribbonSpec({ sweep: 0, draw: 0.02, hold: 0.05, belly: 0.75 });
/** Çizginin katları: en (m), ısı, mürekkep, silinme (sn) */
const BOLTS = [{ width: 1.5, heat: 0.5, ink: 0.9, fade: 0.42 }, { width: 0.75, heat: 1.4, ink: 0, fade: 0.32 }, { width: 0.28, heat: 2.4, ink: 0, fade: 0.24 }] as const;
const steelfall: Stage = (a) => {
  const w = weigh(a), { fire, strike, frame } = crash(a, w), tall = 5 + 7 * w.share; a.end = 3;
  a.at(0, () => { for (const look of BOLTS) { BOLT.x.copy(UP).negate().addScaledVector(a.dir, 0.12).normalize(); BOLT.y.copy(a.right); BOLT.center.copy(a.origin).addScaledVector(BOLT.x, -tall); fire.belts.add(Object.assign(BOLT, look, { r0: tall + 0.3, r1: a.rng.range(-0.15, 0.15) })); } });
  a.at(a.num.impactAt, () => { const met = strike(); a.sound('sword_hit', a.origin, met ? 0.7 : 0.25, 0, 0.6); });
  return frame;
};

// --- Yay: son ok demeti yere saplanır, beden geri seker ---

const STUCK = 3;
const TRIAD: Manner = { ...PLAIN, crowns: 0.5, hems: 0.5, ring: 0.5 };
/** Demetin çıktığı yükseklik (m) ve ışıklı ok sayısı */
const NOCK = 2.6;
const VOLLEY = 12;
const DART = ribbonSpec({ sweep: 0, draw: 0.04, hold: 0.04, belly: 0.8 });
/** Üç okun ışıktan gövdesi: boyu (m), saplanmadan aldığı yol (m) */
const SPEAR = { long: 3, falls: 2.4 } as const;
const LANCE = cardSpec({ shape: SHAPE.arrow, long: SPEAR.long, wide: 0.24, ease: -1.2, draw: 0.05, hold: 0.95, fade: 0.55, heat: 0.75 });
const arrowfall: Stage = (a) => {
  const w = weigh(a), { fire, strike, frame } = crash(a, w, TRIAD), { belts, dust, tone } = fire, lances = cards(a), shafts = Array.from({ length: STUCK }, () => arrow(a)), { rng } = a, tips = shafts.map((_, i) => { const s = (i / STUCK) * TAU + rng.range(-0.2, 0.2), r = w.radius * rng.range(0.55, 0.68); return a.spot(Math.cos(s) * r, Math.sin(s) * r, new THREE.Vector3()); }), ways = tips.map((t) => t.clone().sub(a.origin).setY(0).normalize().multiplyScalar(0.45).setY(-1).normalize()); a.end = 3.4;
  a.at(0, () => { for (let i = 0; i < VOLLEY; i++) { const s = (i / VOLLEY) * TAU + rng.range(-0.15, 0.15), r = w.radius * rng.range(0.35, 1); a.spot(Math.sin(s) * r, Math.cos(s) * r, q); p.copy(a.origin).setY(a.origin.y + NOCK); way.subVectors(q, p); const len = way.length(); way.divideScalar(len); DART.center.copy(p).addScaledVector(way, 0.4); DART.x.copy(way); DART.y.copy(UP); belts.add(Object.assign(DART, { r0: len - 0.4, r1: 0, width: i % 3 ? 0.13 : 0.3, heat: i % 3 ? 1.8 : 0.8, ink: i % 3 ? 0 : 0.5, fade: rng.range(0.18, 0.34) })); if (i % 3 === 0) embers(a, dust, tone, q, 6, 4, 1); } });
  a.at(a.num.impactAt, () => {
    tips.forEach((tip, i) => { const along = ways[i]!; LANCE.axis.copy(along); LANCE.move.copy(along).multiplyScalar(SPEAR.falls); LANCE.at.copy(tip).addScaledVector(along, 0.3 - SPEAR.long - SPEAR.falls); lances.add(LANCE); way.copy(along).setY(0).normalize(); for (let j = 0; j < 4; j++) spire(a, belts, tip, q.copy(way).applyAxisAngle(UP, (j - 1.5) * 0.9), { tall: rng.range(1, 1.8), lean: 0.9, wide: 0.24, heat: 0.7, delay: 0.05 }); });
    const met = strike(); a.sound('bow_loose', a.origin, 0.6, 0, 0.75); a.sound('bow_hit', a.origin, met ? 0.7 : 0.3, 0, 0.8); shafts.forEach((s) => { s.tint('#ffe2a3'); s.object.visible = true; });
    way.copy(a.dir).negate(); for (let i = 0; i < 3; i++) { a.spot(-0.3, (i - 1) * 0.4, q); spire(a, belts, q, way, { tall: rng.range(1.8, 2.8), lean: rng.range(0.9, 1.6), wide: 0.4, heat: 1, ink: 0.4, delay: i * 0.02 }); } // geri sekişin izi
  });
  return (t) => { frame(t); const sunk = 1 - ramp(t, a.end - 0.6, a.end); shafts.forEach((s, i) => { s.aim(q.copy(tips[i]!).addScaledVector(ways[i]!, 0.16 + (1 - sunk)), ways[i]!); s.heat = 0.6 * Math.exp(-t * 5); }); };
};

export { steelfall, arrowfall, crash, weigh, widest, type Fire, type Manner };
