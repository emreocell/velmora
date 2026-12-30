/** Dolumun salınışı: bedendeki ışık bir anda açılıp savrulur; ağır büyüde göğe fırlar ve inene dek yerdeki halka yanar. */
import * as THREE from 'three';
import type { Weapon } from '../../../contracts';
import { particleSpec } from '../../../fx/particles/particles';
import { CELL } from '../../../fx/particles/atlas';
import type { Act, Frame } from '../../act';
import { SPELLS, type HeldTier, type SpellId } from '../../balance';
import { facing } from '../../attacks/aura';
import { Grip } from '../../attacks/grip';
import { orb } from '../../attacks/orb';
import { toneOf } from '../../attacks/palette';
import { ribbonSpec, ribbons } from '../../attacks/ribbon';
import { sigil } from '../../attacks/sigil';
import { UP } from '../../attacks/strike';
import { TAU, motes } from '../../kit';
import { omen } from './landing';

const FLARE = ribbonSpec({ draw: 0.13, hold: 0.02, fade: 0.34, heat: 0.95, ink: 0.5, spin: 1.8, belly: 0.55 });
const FLARES = 4;
/** Yayda göz omuzdadır: açılan kuşaklar dizin altında kalır, m */
const HIGH: Record<Weapon, number> = { sword: 1, staff: 1.1, bow: 0.35 };
/** Bu kadar geç inen büyünün ışığı göğe fırlar, sn */
const SLOW = 0.7;
const LAUNCH = ribbonSpec({ sweep: 0, draw: 0.22, hold: 0.05, fade: 0.5, heat: 1, ink: 0.45, belly: 0.7 });
const LAUNCHES = 4;
const SKY = 17;
const SPARK = particleSpec({ cell: CELL.ember, gravity: 2, drag: 1.6, glow: 1.3, drift: 0.3, size: 0.09, endSize: 0.02, stretch: 0.04 });
const RING = { reach: 3.4, rate: 9, fade: 5, light: 0.9 } as const;
const STAR = { size: 1.5, fade: 9 } as const;

export const loose = (a: Act, id: SpellId, tier: HeldTier): Frame => {
  const weapon = a.num.weapon as Weapon, belts = ribbons(a), dust = motes(a), ring = sigil(a, 'blaze', RING.reach + 1), star = orb(a, 'star'), grip = new Grip(a, weapon), tone = toneOf(a), slow = SPELLS[id].impactAt > SLOW, mark = slow ? omen(a, id, tier) : null, { rng, cast } = a, high = cast.origin.y - a.ground(cast.origin.x, cast.origin.z), way = new THREE.Vector3();
  a.at(0, () => {
    facing(a); grip.update(0); if (high < 1) ring.place(a.ctx.terrain, cast.origin.x, cast.origin.z, cast.seed); a.ctx.cameraFx.shake(0.12 * tier, 0.2);
    for (let i = 0; i < FLARES + tier; i++) {
      FLARE.center.copy(a.origin); FLARE.center.y += HIGH[weapon] * rng.range(0.4, 1.3); FLARE.x.copy(a.right).addScaledVector(UP, rng.range(-0.3, 0.3)).normalize(); FLARE.y.copy(a.dir).addScaledVector(UP, rng.range(-0.15, 0.3)).normalize();
      belts.add(Object.assign(FLARE, { r0: rng.range(0.5, 0.8), r1: rng.range(1.3, 1.7) + 0.35 * tier, from: rng.range(0, TAU), sweep: rng.range(1.8, 3.6), width: rng.range(0.12, 0.3), delay: i * 0.012 }));
    }
    for (let i = 0; i < a.count(24 * tier); i++) { const s = rng.range(0, TAU), v = rng.range(3, 8); SPARK.color.copy(i % 2 ? tone.core : tone.gold).multiplyScalar(1.6); dust.fling(SPARK, grip.tip.x, grip.tip.y, grip.tip.z, Math.cos(s) * v, rng.range(0, 5), Math.sin(s) * v, rng.range(0.3, 0.9)); }
    if (!slow) return; way.copy(a.target).addScaledVector(UP, SKY).sub(grip.tip); const long = Math.min(way.length(), SKY * 1.6); way.normalize();
    for (let i = 0; i < LAUNCHES * tier; i++) {
      const s = rng.range(0, TAU); LAUNCH.center.copy(grip.tip); LAUNCH.x.copy(way).addScaledVector(a.right, Math.cos(s) * 0.07 * tier).addScaledVector(UP, Math.sin(s) * 0.07 * tier).normalize(); LAUNCH.y.copy(a.right).multiplyScalar(Math.cos(s)).addScaledVector(UP, Math.sin(s)).normalize();
      belts.add(Object.assign(LAUNCH, { r0: long * rng.range(0.7, 1.05), r1: rng.range(0.3, 1.2) * tier, width: rng.range(0.24, i ? 0.42 : 0.7) * (0.7 + 0.3 * tier), delay: i * 0.02 }));
    }
  });
  return (t, dt) => {
    grip.update(dt); mark?.(t); star.show(grip.tip, STAR.size * (0.6 + 0.4 * tier), Math.exp(-t * STAR.fade), { phase: 1, spin: 0.6 });
    if (high < 1) ring.show(RING.reach * (0.7 + 0.3 * tier) * (1 - Math.exp(-t * RING.rate)), RING.light * Math.exp(-t * RING.fade));
  };
};
