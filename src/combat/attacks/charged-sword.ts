/** Yüklü kılıç: ekranı kesen ak özlü hilal; ikinci kademede ardından toprağı yarıp yürüyen ışık. */
import * as THREE from 'three';
import type { Act, Stage } from '../act';
import { MOTE, debris, motes, part, ramp } from '../kit';
import { drip, embers, puff, spire } from './flourish';
import { orb } from './orb';
import { toneOf } from './palette';
import { ribbonSpec, ribbons, type Ribbons } from './ribbon';
import { sigil } from './sigil';
import { UP, gasp, nick, paint, scatter, type Paint, type Swing } from './strike';
import { CHEST, SLAB } from './sword';

const p = new THREE.Vector3();
const q = new THREE.Vector3();
const way = new THREE.Vector3();
/** Hilalin yarım açısı 105°: arkada küçük bir dilim boş kalır. */
const HALF = 1.83;
export const REACH = Math.cos(HALF);
const LEAD = 0.05;
/** Hilalin düzlemi sağa kalkar: kesik ekranda çapraz okunur */
const SLANT = 0.3;

/** Hilalin katları: koyu kenarlı geniş gövde, ak öz, içte kuruyan alev kılları, dışa atılan ışık dalgası. `out` yarıçap payı. */
const LAYERS = [
  { out: 0.98, dip: 0.02, width: 2.7, heat: 1, ink: 0.65, belly: 0.62, delay: 0, hold: 0.09, fade: 0.32 },
  { out: 0.94, dip: -0.1, width: 1.25, heat: 2.2, ink: 0, belly: 0.62, delay: 0.004, hold: 0.1, fade: 0.24 },
  { out: 0.74, dip: -0.2, width: 0.9, heat: 0.45, ink: 0.3, belly: 0.5, delay: 0.03, hold: 0.05, fade: 0.32 },
  { out: 1.32, dip: 0.2, width: 1.2, heat: 1.1, ink: 0.4, belly: 0.55, delay: 0.025, hold: 0.06, fade: 0.28 },
  { out: 1.78, dip: 0.35, width: 1.5, heat: 0.95, ink: 0.4, belly: 0.55, delay: 0.055, hold: 0.05, fade: 0.26 },
  { out: 1.75, dip: 0.3, width: 0.5, heat: 2, ink: 0, belly: 0.55, delay: 0.06, hold: 0.04, fade: 0.2 },
  { out: 0.58, dip: -0.2, width: 0.3, heat: 0.8, ink: 0.2, belly: 0.5, delay: 0.05, hold: 0.03, fade: 0.28 },
] as const;
const SLASH = ribbonSpec({ draw: 0.12 });
/** Dış kenardan teğet kopan ışık telleri */
const SHRED = ribbonSpec({ sweep: 0, draw: 0.08, hold: 0.02, fade: 0.24, ink: 0.5, belly: 0.4 });
const SHREDS = 18;
/** Damlalar hilal sönerken kopar, sn */
const DRIP_AT = 0.24;
const GLARE = { intensity: 42, fade: 6 } as const;

/** Hilalin katları tek başına: `slant` yatıklığı, `size` boyu değiştirir; `most` ötesindeki dış dalgalar atılmaz. */
export const cut = (a: Act, belts: Ribbons, radius: number, slant: number, size = 1, most = Infinity): void => {
  const { rng } = a; SLASH.x.copy(a.right).addScaledVector(UP, slant).normalize(); SLASH.y.copy(a.dir);
  for (const { out, dip, ...look } of LAYERS) { if (out > most) continue; const r = radius * out * size; SLASH.center.copy(a.origin).addScaledVector(a.dir, 0.4); SLASH.center.y += CHEST + 0.1 + dip; belts.add(Object.assign(SLASH, look, { r0: r * 0.86, r1: r * 1.04, from: Math.PI / 2 - HALF + rng.range(-0.08, 0.08), sweep: HALF * 2 * rng.range(0.94, 1.02) })); }
};
/** Hilal, ondan kopan teller, damlalar ve yatan ot. Işığı her kare sürülür. */
export const crescent = (a: Act, belts: Ribbons, paints: Paint, share: number): ((t: number) => void) => {
  const { dust } = paints, { rng, num } = a, tone = toneOf(a), lamp = a.lamp(tone.lamp), x = a.right.clone().addScaledVector(UP, SLANT).normalize(), y = a.dir.clone(), chest = a.origin.clone().addScaledVector(a.dir, 0.4).setY(a.origin.y + CHEST + 0.1), arc: Swing = { r0: num.radius * 0.78, r1: num.radius * 0.93, from: Math.PI / 2 - HALF, sweep: HALF * 2, draw: 0.13, wide: 2.1 };
  const rim = (s: number): void => { q.copy(x).multiplyScalar(Math.cos(s)).addScaledVector(y, Math.sin(s)); way.copy(x).multiplyScalar(-Math.sin(s)).addScaledVector(y, Math.cos(s)); };
  a.at(0, () => { a.sound('sword_swing', a.origin, 1, 0, 0.7); a.sound('sword_swing', a.origin, 0.6, 0.05, 1.1); });
  a.at(LEAD, () => {
    cut(a, belts, num.radius, SLANT);
    for (let i = 0; i < SHREDS; i++) { const k = (i + rng.next()) / SHREDS, s = arc.from + arc.sweep * (0.15 + 0.85 * k); rim(s); SHRED.center.copy(chest).addScaledVector(q, num.radius * rng.range(0.82, 1.05)); SHRED.x.copy(way).addScaledVector(q, rng.range(0.25, 0.7)).addScaledVector(UP, rng.range(-0.1, 0.3)).normalize(); SHRED.y.copy(UP); belts.add(Object.assign(SHRED, { r0: rng.range(0.7, 1.9), r1: rng.range(-0.15, 0.15), width: rng.range(0.07, 0.24), heat: rng.range(0.2, 1), delay: 0.02 + k * 0.1 })); }
    for (let i = 0; i < 9; i++) { const k = (i + 0.5) / 9; rim(arc.from + arc.sweep * k); p.copy(chest).addScaledVector(q, num.radius); embers(a, dust, tone, p, 6, 5, 0.5, 0.4); drip(a, dust, p, way.addScaledVector(q, 0.8).normalize(), 7, 5, DRIP_AT + k * 0.06); }
    for (let i = 0; i < a.count(26); i++) { rim(arc.from + arc.sweep * rng.next()); const v = rng.range(3, 8); p.copy(a.origin).addScaledVector(q, rng.range(1.6, num.radius)); MOTE.straw.roll = i; MOTE.straw.size = rng.range(0.16, 0.36); dust.fling(MOTE.straw, p.x, a.ground(p.x, p.z) + rng.range(0.1, 0.5), p.z, q.x * v + way.x * 2, rng.range(0.4, 2.6), q.z * v + way.z * 2, rng.range(0.5, 1.1), 0.1 * rng.next()); } MOTE.straw.size = 0.4;
    a.spot(1.6, 0, p); a.ctx.atmosphere.impulse(p.x, p.z, num.radius + 1.6, 1.7, 0.7);
  });
  a.at(num.impactAt, () => {
    a.spot(2.2, 0, p); a.impact(p, { kind: 'cut', x: p.x, z: p.z, radius: 1.6, strength: 0.45, angle: Math.atan2(a.right.z, a.right.x) }); way.copy(a.right).multiplyScalar(-1).addScaledVector(a.dir, 0.4).normalize(); const cut = way.clone();
    const met = a.sweep(REACH, share, num.radius, (u) => nick(a, paints, u, cut, 1.45)) > 0;
    if (met) { a.sound('sword_hit', p, 1, 0, 0.72); a.sound('sword_hit', p, 0.5, 0.03, 1.2); a.kick(cut, 0.024, 0.32); a.ctx.cameraFx.shake(0.24, 0.2); a.ctx.cameraFx.punch(2.5, 0.22); }
    else { a.sound('sword_swing', p, 0.5, 0, 1.35); gasp(a, paints, chest, x, y, arc); a.kick(cut, 0.006, 0.25); }
  });
  a.spot(num.radius * 0.6, 0, lamp.position); lamp.position.y += CHEST + 0.4;
  return (t) => { lamp.intensity = t < LEAD ? 0 : GLARE.intensity * Math.exp(-(t - LEAD) * GLARE.fade); };
};

export const wideArc: Stage = (a) => { const glare = crescent(a, ribbons(a), paint(a), 1); a.end = 1.8; return glare; };

/** Yarığın başladığı yer, ucuna vardığı süre ve patlamadan önceki sessizlik */
const RIFT = { from: 1.2, wide: 1.35, delay: 0.1, draw: 0.24, hush: 0.16, wave: 0.2 } as const;
/** Yarık boyunca, `from`dan `to`ya `wave` saniyede yürüyen fışkırma */
export type Burst = (from: number, to: number, wave: number) => void;
/** `to` bittiği yer (m), `share` payı, `small` dillerin boyu; `burst` parçasını kurulumda alır, patlarken çağrılır */
export interface Rift { to: number; share: number; small: number; burst(a: Act): Burst }
const SPIRES = 27;
/** Yürüyen uçta kıvılcım aralığı, sn */
const TRAIL_GAP = 0.016;

export const rift = ({ to: reach, share, small, burst }: Rift): Stage => (a) => {
  const belts = ribbons(a), paints = paint(a), dust = motes(a), tone = toneOf(a), { rng, num } = a, side = new THREE.Vector3(), tip = new THREE.Vector3(), long = (reach - RIFT.from) / 2, spires = Math.round(SPIRES * small), erupt = burst(a), seam = sigil(a, 'cleft', long + 0.6), rocks = debris(a), spark = orb(a, 'tip'), glow = a.lamp(tone.lamp), hub = a.spot(RIFT.from + long, 0, new THREE.Vector3()), turn = Math.atan2(a.dir.z, a.dir.x), opens = num.impactAt + RIFT.delay, bursts = opens + RIFT.draw + RIFT.hush, glare = crescent(a, belts, paints, 1 - share); a.end = bursts + 2.6; let trail = opens;
  a.at(0, () => seam.place(a.ctx.terrain, hub.x, hub.z, a.cast.seed, turn)); a.at(opens, () => a.sound('seal_chalk', hub, 1, 0, 0.75));
  a.at(bursts, () => {
    a.sound('sword_wind_hit', hub, 0.8, 0, 0.7); a.sound('sword_block', hub, 0.7, 0, 0.55); a.kick(UP, 0.022, 0.4); a.ctx.cameraFx.shake(0.42, 0.35); a.ctx.cameraFx.punch(3.5, 0.28); erupt(RIFT.from, reach, RIFT.wave);
    for (let i = 0; i < spires; i++) { // ışık yarıktan iki yana fışkırır, ortada boyu büyür
      const k = (i + rng.range(0, 0.9)) / spires, off = i % 2 ? 1 : -1, swell = Math.sin(Math.PI * Math.min(1, k * 0.8 + 0.16)), big = i % 3 === 0; a.spot(RIFT.from + long * 2 * k, off * rng.range(0, 0.25), p); side.copy(a.right).multiplyScalar(off).addScaledVector(a.dir, rng.range(-0.2, 0.9)).normalize();
      spire(a, belts, p, side, { tall: small * (big ? 1.6 + 1.8 * swell : rng.range(0.6, 1.3) + 0.5 * swell), lean: rng.range(0, big ? 0.35 : 1.4), wide: big ? 0.36 : 0.2, heat: big ? 0.7 : rng.range(0.2, 0.7), ink: big ? 0.45 : 0.6, delay: k * RIFT.wave + (big ? 0 : rng.range(0, 0.1)) });
      embers(a, dust, tone, p, 5, 5 + 3 * swell, 1.1); if (big) { puff(a, dust, p, 5, 0.3, 3.4); drip(a, dust, p, q.copy(side).addScaledVector(UP, 1.6).normalize(), 6, 6, 0.1); }
    }
    for (let i = 0; i < a.count(14); i++) { const k = rng.next(), off = rng.range(-1, 1); a.spot(RIFT.from + long * 2 * k, off * 0.3, p); rocks.throw(a.ctx.terrain, p.x, p.y + 0.1, p.z, a.right.x * off * 4, rng.range(3, 6.5), a.right.z * off * 4, rng.range(0.05, 0.13), SLAB, rng); }
    for (const k of [0.15, 0.5, 0.85]) { a.spot(RIFT.from + long * 2 * k, 0, p); a.mark({ kind: 'cut', x: p.x, z: p.z, radius: 2.4, strength: 0.75, angle: turn }); a.ctx.atmosphere.impulse(p.x, p.z, 4, 1.8, 0.7); scatter(a, paints, p, 8, 3.4); }
    a.spot(RIFT.from, 0, p); a.spot(reach, 0, q); p.y += 0.6; q.y += 0.6; const from = p.clone(), to = q.clone();
    a.along(from, to, RIFT.wide, (u) => { q.copy(u.position).setY(u.position.y + u.height * 0.45); embers(a, dust, tone, q, 14, 5); a.hurt(u, share, a.dir.x * 0.3, a.dir.z * 0.3, num.push * 0.5); });
  });
  return (t) => {
    glare(t); const age = t - bursts, front = part(t, opens, opens + RIFT.draw), flicker = 1 + 0.12 * Math.sin(t * 47); a.spot(RIFT.from + long * 2 * front, 0, tip);
    for (; trail <= Math.min(t, opens + RIFT.draw); trail += TRAIL_GAP) { embers(a, dust, tone, tip, 5, 3.4, 1.2); side.copy(a.right).multiplyScalar(rng.next() < 0.5 ? 1 : -1); spire(a, belts, tip, side, { tall: 0.8, lean: rng.range(0.3, 1.2), wide: 0.2, heat: 0.9, ink: 0.2 }); }
    seam.show(front, t < opens ? 0 : (age < 0 ? 0.75 * flicker : 0.35 + 0.6 * Math.exp(-age * 5)) * (1 - ramp(t, bursts + 0.7, bursts + 1.7)));
    glow.position.copy(tip); glow.position.y += 0.6; glow.intensity = t < opens ? 0 : age < 0 ? 14 : 20 * Math.exp(-age * 6); tip.y += 0.25; if (t >= opens && age < 0) spark.show(tip, 1.1 * flicker, 1, { spin: t * 5, pull: 0.3 });
  };
};
