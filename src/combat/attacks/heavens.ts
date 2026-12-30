/** Dördüncü kademenin ortak süsü: ışık telleriyle bağlanan takım yıldızı ve tek tek yanan yıldızlar. */
import * as THREE from 'three';
import type { Act } from '../act';
import { SHAPE, cardSpec, type Cards } from './cards';
import { ribbonSpec, type Ribbons } from './ribbon';

const STAR = cardSpec({ shape: SHAPE.star });
export interface StarLook { size: number; delay?: number; draw?: number; hold: number; fade?: number; heat?: number; spin?: number; ease?: number }
/** `move` boyunca kayan ya da yerinde yanan tek yıldız. */
export const twinkle = (sky: Cards, at: THREE.Vector3, { size, delay = 0, draw = 0.12, hold, fade = 0.4, heat = 0.9, spin = 0, ease = 2 }: StarLook, move?: THREE.Vector3): void => {
  STAR.at.copy(at); if (move) STAR.move.copy(move); else STAR.move.set(0, 0, 0); sky.add(Object.assign(STAR, { long: size, wide: size, delay, draw, hold, fade, heat, spin, ease }));
};

const THREAD = ribbonSpec({ sweep: 0, ink: 0, belly: 0.5, draw: 0.1 });
const link = new THREE.Vector3();
/** Bir takım yıldızı: noktalar yanar, sonra `links` çiftleri sırayla bağlanır. Süreler sn. */
export interface Figure { size: number; delay: number; pace: number; hold: number; fade: number; wide?: number; heat?: number }
export const constellation = (a: Act, belts: Ribbons, sky: Cards, points: readonly THREE.Vector3[], links: readonly (readonly [number, number])[], { size, delay, pace, hold, fade, wide = 0.07, heat = 1.5 }: Figure): void => {
  points.forEach((p, i) => twinkle(sky, p, { size: size * a.rng.range(0.7, 1.35), delay: delay + pace * i * 0.6, hold: hold + a.rng.range(0, 0.15), fade }));
  links.forEach(([i, j], n) => { link.subVectors(points[j]!, points[i]!); const long = link.length(); THREAD.center.copy(points[i]!); THREAD.x.copy(link).divideScalar(long); THREAD.y.set(0, 1, 0); belts.add(Object.assign(THREAD, { r0: long, r1: 0, width: wide, heat, delay: delay + pace * (n + 1), hold, fade })); });
};
