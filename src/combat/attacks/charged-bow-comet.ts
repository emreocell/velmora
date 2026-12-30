/** Dördüncü kademenin tam gerilmiş oku: çizgi hedefi deler, ardından gökten kuyruklu yıldız iner; kuyruğu havada asılı kalıp yıldız döker. */
import * as THREE from 'three';
import type { Stage } from '../act';
import { TAU, part, ramp } from '../kit';
import { cards } from './cards';
import { SEEN, beam, dart, hoop, light, line, pierce } from './charged-bow';
import { footOf } from './charged-bow-ranks';
import { shatter } from './charged-staff';
import { embers, puff, spire } from './flourish';
import { twinkle } from './heavens';
import { orb } from './orb';
import { ribbonSpec } from './ribbon';
import { sigil } from './sigil';
import { UP, paint, scatter } from './strike';

const p = new THREE.Vector3();
const q = new THREE.Vector3();
const way = new THREE.Vector3();
/** Yıldızın çıktığı yer (hedeften yukarı, yana, ileri; m), kuyruğun kamburu (m), yola çıkışı ve inişi (sn), payı ve vurduğu yarıçap (m) */
const COMET = { high: 11, aside: 8.5, ahead: 5, bow: 1.3, waits: 0.08, falls: 0.32, share: 0.28, radius: 3.8 } as const;
/** Kuyruğun katları: en (m), ısı, mürekkep, yana kayma (m), kalma ve silinme (sn) */
const VEILS = [{ width: 2.1, heat: 0.2, ink: 0.42, off: 0.1, hold: 0.35, fade: 0.75 }, { width: 1.3, heat: 0.6, ink: 0.35, off: 0.25, hold: 0.3, fade: 0.65 }, { width: 0.6, heat: 1.3, ink: 0, off: -0.1, hold: 0.2, fade: 0.5 }, { width: 0.2, heat: 2.3, ink: 0, off: 0, hold: 0.1, fade: 0.4 }] as const;
const VEIL = ribbonSpec({ sweep: 0, belly: 0.93 });
/** Kuyruktan dökülen yıldızlar, yere kapanan ışık dilleri ve gece gölünün yarıçapı, m */
const SHED = 26;
const TONGUES = 16;
const POOL = 3.8;
export const fallingComet: Stage = (a) => {
  const paints = light(a), { belts, dust, tone } = paints, l = line(a), { rng, num } = a, fly = dart(a, paints, l, 0.66, 90), sky = cards(a), chips = paint(a), pool = sigil(a, 'night', POOL), head = orb(a, 'star'), core = orb(a, 'tip'), hand = rng.next() < 0.5 ? -1 : 1, base = footOf(a, l, new THREE.Vector3()), near = l.heart.y - a.ground(l.heart.x, l.heart.z) < COMET.radius, starts = l.meets + COMET.waits, lands = starts + COMET.falls;
  const top = l.heart.clone().addScaledVector(UP, COMET.high).addScaledVector(l.side, hand * COMET.aside).addScaledVector(l.way, COMET.ahead), fall = l.heart.clone().sub(top), long = fall.length(), arch = new THREE.Vector3().copy(l.side).multiplyScalar(hand * 0.8).addScaledVector(UP, 0.6); fall.divideScalar(long);
  const along = (k: number, out: THREE.Vector3): THREE.Vector3 => out.copy(top).addScaledVector(fall, long * k).addScaledVector(arch, COMET.bow * 4 * k * (1 - k));
  a.at(0, () => { a.sound('sword_wind_cast', a.origin, 0.7, 0, 0.7); beam(a, paints, l, Math.min(SEEN, l.length), 1.1, 0.12); for (let i = 0; i < 3; i++) hoop(a, paints, l, p.copy(l.from).addScaledVector(l.way, 1.6 + i * 1.6), 0.7 + i * 0.2, i * 0.015); if (near) pool.place(a.ctx.terrain, l.heart.x, l.heart.z, a.cast.seed); });
  a.at(num.impactAt, () => { pierce(a, paints, l, 1 - COMET.share, 0.03); a.ctx.cameraFx.punch(3, 0.24); });
  a.at(starts, () => {
    a.sound('storm_gather', l.heart, 0.9, 0, 1.3);
    for (const { off, ...look } of VEILS) { VEIL.center.copy(top); VEIL.x.copy(fall); VEIL.y.copy(arch); belts.add(Object.assign(VEIL, look, { r0: long, r1: COMET.bow + off, draw: COMET.falls })); }
    for (let i = 0; i < a.count(SHED); i++) { const k = rng.range(0.1, 0.95); along(k, p).add(q.set(rng.range(-1, 1), rng.range(-0.8, 0.8), rng.range(-1, 1)).multiplyScalar(0.8)); way.set(rng.range(-0.3, 0.3), -rng.range(0.8, 3), rng.range(-0.3, 0.3)); twinkle(sky, p, { size: rng.range(0.16, 0.5), delay: k * COMET.falls + rng.range(0, 0.25), draw: rng.range(0.7, 1.4), hold: 0, fade: rng.range(0.3, 0.6), spin: rng.range(-3, 3), ease: -1.4 }, way); }
  });
  a.at(lands, () => {
    a.blast(l.heart, COMET.radius, COMET.share, num.push * 0.5); a.sound('staff_hit', l.heart, 1, 0, 0.6); a.sound('sword_storm_hit', l.heart, 0.7, 0, 0.8); a.sound('seal_close', l.heart, 0.7, 0.05, 0.8); a.ctx.cameraFx.shake(0.34, 0.3); a.ctx.cameraFx.punch(3, 0.26); a.kick(q.copy(UP).negate(), 0.022, 0.32); shatter(a, paints, l.heart, 3, 14); embers(a, dust, tone, l.heart, 50, 9, 1, 0.5); if (!near) return;
    a.ctx.atmosphere.impulse(base.x, base.z, 6.5, 2.8, 1); a.mark({ kind: 'cut', x: base.x, z: base.z, radius: 2, strength: 0.6 }); puff(a, dust, base, 24, 0.8, 8, 1.2); scatter(a, chips, base, 22, 5);
    for (let i = 0; i < TONGUES; i++) { const s = ((i + rng.range(-0.3, 0.3)) / TONGUES) * TAU; way.set(Math.cos(s), 0, Math.sin(s)); p.copy(base).addScaledVector(way, rng.range(0.9, 1.9)); p.y = a.ground(p.x, p.z); spire(a, belts, p, way, { tall: rng.range(1.1, 2.8), lean: rng.range(0.7, 1.3), wide: 0.3, heat: rng.range(0.4, 1.1), delay: rng.range(0, 0.05) }); }
  });
  return (t) => {
    fly(t); const age = t - starts, after = t - lands; if (age < 0) return;
    if (after < 0) { along(1 - (1 - part(t, starts, lands)) ** 2, q); head.show(q, 1.9, 1, { phase: 0.35, spin: t * 8, pull: 0.4 }); core.show(q, 2.4, 1, { spin: t * 4, pull: 0.5 }); return; }
    if (after < 0.6) head.show(l.heart, 4.6, 1, { phase: 1 + after / 0.6, spin: 0.7, pull: 1.6 }); core.show(l.heart, 3.4, Math.exp(-after * 7), { pull: 1.7 }); if (near) pool.show(1 - Math.exp(-after * 7), 1 - ramp(after, 0.9, 1.7));
  };
};
