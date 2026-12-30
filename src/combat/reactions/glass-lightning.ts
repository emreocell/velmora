/** Cam şimşek: düşmandan düşmana seker; geçtiği yol havada dikenli buz dalı kesilir, sonra hepsi birden kırılır. */
import * as THREE from 'three';
import type { Combatant } from '../../contracts';
import { brushSpec } from '../../fx/arcane/brush';
import { petalSpec } from '../../fx/arcane/petals';
import type { BoltLook } from '../../fx/bolt/bolt';
import { CELL } from '../../fx/particles/atlas';
import { particleSpec } from '../../fx/particles/particles';
import type { Stage } from '../act';
import { MOTE, TAU, bolt, motes } from '../kit';
import { GOLDEN, UP, brushes, groundPaint, orbitStroke, petals } from '../spells/arcane-kit';

const LOOK: BoltLook = { core: '#ffffff', sky: '#7fd0ff', ground: '#9a86ff', haloWidth: 12, haloPower: 0.55, root: 0.1 };
const HOPS = 5;
const HOP_GAP = 0.085;
const KNOTS = 7;
const FROZEN_SECONDS = 0.42;
const HOP_FRAME = 0.018;
const STAR_SPIKES = 11;
const BOUGH = { bits: 3, rough: 0.1, width: [0.07, 0.05] as [number, number], along: [0, 1] as [number, number], level: 1 };
const TWIG = { bits: 3, rough: 0.12, width: [0.045, 0.006] as [number, number], along: [0, 1] as [number, number], level: 1 };
const SPIKE = petalSpec({ cup: 0.5, lean: 0, bend: 0, tip: 0, grow: 0.07, fade: 0.32 });
const ARC = brushSpec({ fray: 0.5 });
const SPLIT = brushSpec({ fray: 0.4, draw: 0.05, hold: 0.02, fade: 0.22 });
const SHARD = particleSpec({ cell: CELL.chip, gravity: 9, drag: 0.6, stretch: 0.045, endSize: 0.1 });
const SHARD_LIGHT = new THREE.Color(1.7, 2, 2.3);
const SHARD_DEEP = new THREE.Color(0.35, 0.75, 1.7);
const p = new THREE.Vector3();
const q = new THREE.Vector3();
const u = new THREE.Vector3();

export const glassLightning: Stage = (a) => {
  const line = bolt(a, 'glass', LOOK), ice = petals(a, 'ice'), arc = brushes(a, 'storm'), frost = brushes(a, 'ice'), lake = groundPaint(a, 'lake', 5), dust = motes(a), glow = a.lamp('#b8dcff'), { rng, num } = a, first = num.impactAt;
  const stops: THREE.Vector3[] = [], units: (Combatant | null)[] = [], knots = Array.from({ length: KNOTS + 1 }, () => new THREE.Vector3()), start = a.target.clone(); start.y += 1.1; a.end = 2.2; let lit = -1, broke = false;
  /** `from` noktasından `way` yönüne buz dikeni. */
  const spike = (from: THREE.Vector3, way: THREE.Vector3, length: number, width: number, delay: number, stay: number, heat: number): void => {
    SPIKE.root.copy(from); SPIKE.up.copy(way); SPIKE.out.crossVectors(way, Math.abs(way.y) > 0.9 ? a.right : UP).normalize().applyAxisAngle(way, rng.range(0, TAU)); ice.add(Object.assign(SPIKE, { length, width, delay, stay, heat, bend: rng.range(-0.25, 0.25) }));
  };
  const clear = (): number => first + (stops.length - 1) * HOP_GAP + FROZEN_SECONDS;
  a.at(0, () => { // sıra, vuruş başlamadan bellidir: hep en yakındaki
    a.sound('react_frost_storm', start); lake.place(a.ctx.terrain, a.target.x, a.target.z, a.cast.seed); const left = (['enemy', 'neutral'] as const).flatMap((team) => a.ctx.combat.query(a.target, num.radius, team, []).slice()); let at = start;
    while (stops.length < HOPS && left.length) { let k = 0; left.forEach((c, i) => { if (c.position.distanceToSquared(at) < left[k]!.position.distanceToSquared(at)) k = i; }); const c = left.splice(k, 1)[0]!; units.push(c); stops.push(at = c.position.clone().setY(c.position.y + c.height * 0.6)); }
    for (let i = stops.length; i < 3; i++) { const s = i * 2.1 + rng.range(-0.4, 0.4), r = rng.range(3, 5.5), x = a.target.x + Math.cos(s) * r, z = a.target.z + Math.sin(s) * r; units.push(null); stops.push(new THREE.Vector3(x, a.ground(x, z) + 0.1, z)); }
  });
  for (let hop = 0; hop < HOPS; hop++) a.at(first + hop * HOP_GAP, () => {
    const to = stops[hop], from = hop ? stops[hop - 1]! : start; if (!to) return;
    const unit = units[hop]!, span = Math.max(0.5, from.distanceTo(to)), stay = clear() - first - hop * HOP_GAP; lit = first + hop * HOP_GAP; line.paths.clear();
    knots.forEach((k, i) => { const s = i / KNOTS, arch = Math.sin(s * Math.PI), wide = arch * Math.min(1.1, span * 0.16); k.lerpVectors(from, to, s).add(q.set(rng.range(-1, 1), rng.range(-0.7, 1.3), rng.range(-1, 1)).multiplyScalar(wide)); k.y += arch * (0.5 + span * 0.26); });
    for (let i = 0; i < KNOTS; i++) { // şimşek ile buzu aynı kırık çizgi taşır
      const b = knots[i]!, e = knots[i + 1]!, len = q.subVectors(e, b).length(); q.divideScalar(len); line.paths.add(b.x, b.y, b.z, e.x, e.y, e.z, BOUGH, rng); spike(b, q, len * 1.6, rng.range(0.7, 1), 0.01 + i * 0.004, stay, rng.range(0.7, 1.35));
      for (let j = 0; j < 2; j++) { u.set(rng.range(-1, 1), rng.range(-0.9, 1.1), rng.range(-1, 1)).addScaledVector(q, 0.7).normalize(); const l = rng.range(0.9, 2.4); spike(e, u, l, l * 0.26, 0.03 + i * 0.004, stay, rng.range(0.55, 1.2)); line.paths.add(e.x, e.y, e.z, e.x + u.x * l, e.y + u.y * l, e.z + u.z * l, TWIG, rng); }
    }
    line.commit(); ARC.a.copy(from); ARC.b.copy(knots[2]!); ARC.c.copy(knots[KNOTS - 2]!); ARC.d.copy(to); for (let i = 0; i < 2; i++) arc.add(Object.assign(ARC, { width: 1.5 - i * 0.7, delay: i * 0.02, draw: 0.06, hold: 0.05, fade: 0.34, heat: 0.9 + i * 0.5, lift: 0.3 }));
    for (let i = 0; i < STAR_SPIKES; i++) { const s = i * GOLDEN, h = 1 - (1.7 * (i + 0.5)) / STAR_SPIKES, l = !i ? rng.range(4, 5.6) : i % 3 ? rng.range(1.2, 2.4) : rng.range(2.6, 3.8), flat = Math.sqrt(1 - h * h); q.set(Math.cos(s) * flat, h, Math.sin(s) * flat).normalize(); spike(p.copy(to).addScaledVector(q, 0.12), q, l, l * 0.28, 0.02 + rng.range(0, 0.03), stay, rng.range(0.45, 1.1)); } // vurduğu yerde dikenli yıldız
    for (let i = 0; i < 3; i++) orbitStroke(i % 2 ? arc : frost, to, rng.range(0, TAU), rng.range(0.3, 1.4), 0.5, rng.range(1.6, 2.5), rng.range(0, TAU), rng.range(1.2, 2), 0.3, { width: rng.range(0.3, 0.55), draw: 0.1, hold: 0.03, fade: 0.26 });
    for (let i = 0; i < a.count(18); i++) { MOTE.spark.size = rng.range(0.05, 0.1); dust.fling(MOTE.spark, to.x, to.y, to.z, rng.range(-7, 7), rng.range(-1, 7), rng.range(-7, 7), rng.range(0.25, 0.7)); }
    if (unit) a.hurt(unit, hop ? 0.75 : 1, to.x - from.x, to.z - from.z); a.sound('sword_storm_hit', to, 0.5); a.ctx.cameraFx.shake(0.22, 0.12); a.ctx.atmosphere.flash = Math.max(a.ctx.atmosphere.flash, 0.22); a.ctx.atmosphere.impulse(to.x, to.z, 4, 1.4, 0.5);
    if (!hop) { a.impact(a.target); a.ctx.cameraFx.punch(2.5, 0.2); } a.mark({ kind: 'glass', x: to.x, z: to.z, radius: 1, strength: 0.7 }); a.mark({ kind: 'frost', x: to.x, z: to.z, radius: 1.8, strength: 0.7 });
  });
  const shatter = (): void => {
    broke = true; a.sound('sword_frost_hit', stops[0]); a.ctx.cameraFx.shake(0.3, 0.2);
    stops.forEach((to, k) => {
      const from = k ? stops[k - 1]! : start;
      for (let i = 0; i < a.count(44); i++) { p.lerpVectors(from, to, i % 3 ? rng.next() : 1); p.y += rng.range(-0.2, 0.9); SHARD.size = rng.range(0.1, 0.34); SHARD.color.copy(rng.next() < 0.3 ? SHARD_DEEP : SHARD_LIGHT); dust.fling(SHARD, p.x, p.y, p.z, rng.range(-5, 5), rng.range(-0.5, 6), rng.range(-5, 5), rng.range(0.6, 1.4)); }
      for (let i = 0; i < 6; i++) { q.set(rng.range(-1, 1), rng.range(-0.3, 1), rng.range(-1, 1)).normalize(); const l = rng.range(1.3, 2.8); SPLIT.a.copy(to).addScaledVector(q, 0.3); SPLIT.b.copy(to).addScaledVector(q, l * 0.5); SPLIT.c.copy(to).addScaledVector(q, l * 0.8); SPLIT.d.copy(to).addScaledVector(q, l); frost.add(Object.assign(SPLIT, { width: rng.range(0.12, 0.26) })); }
      for (let i = 0; i < a.count(12); i++) { p.lerpVectors(from, to, rng.range(0.6, 1.1)); MOTE.rime.size = rng.range(0.5, 0.9); MOTE.rime.endSize = rng.range(1.6, 2.8); dust.fling(MOTE.rime, p.x, p.y - 0.2, p.z, rng.range(-4, 4), rng.range(-0.8, 1.6), rng.range(-4, 4), rng.range(0.6, 1.2)); }
    });
  };
  return (t) => {
    if (!broke && stops.length && t >= clear()) shatter(); const age = lit < 0 ? Infinity : t - lit; line.set(age < HOP_FRAME ? 1.25 : age < HOP_FRAME * 2.5 ? 0.45 : 0, age < HOP_FRAME ? 1.1 : 0.5); ice.flash = 0.5 * Math.exp(-age * 9);
    const at = stops[Math.max(0, Math.min(stops.length - 1, Math.floor((lit - first) / HOP_GAP + 0.5)))]; if (at) { glow.position.copy(at); glow.position.y += 0.8; } glow.intensity = 130 * Math.exp(-age * 9);
    lake.grow = t < first ? 0 : 1 - Math.exp((first - t) * 7); lake.glow = 0.5 * Math.exp(-Math.max(0, t - first) * 4); lake.fade = 0.5 * (1 - (t > 1.3 ? (t - 1.3) / 0.9 : 0));
  };
};
