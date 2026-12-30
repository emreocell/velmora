/** Bırakış ve çarpışların ortak süsü: topraktan fışkıran ışık dilleri, kıvılcım, savrulan krem toz ve mürekkep damlası. */
import * as THREE from 'three';
import { CELL } from '../../fx/particles/atlas';
import { particleSpec, type Particles } from '../../fx/particles/particles';
import type { Act } from '../act';
import { TAU } from '../kit';
import type { Tone } from './palette';
import { ribbonSpec, type Ribbons } from './ribbon';
import { UP } from './strike';

const q = new THREE.Vector3();
const side = new THREE.Vector3();

const SPIRE = ribbonSpec({ hold: 0.03, belly: 0.14 });
/** Bir ışık dilinin boyu (m), `out` yönüne yatıklığı (0 dik), eni (m), ısısı ve gecikmesi */
export interface Spire { tall: number; lean: number; wide: number; heat?: number; ink?: number; delay?: number }
export const spire = (a: Act, belts: Ribbons, at: THREE.Vector3, out: THREE.Vector3, { tall, lean, wide, heat = 0.6, ink = 0.5, delay = 0 }: Spire): void => {
  const { rng } = a, long = tall * rng.range(0.75, 1.2); SPIRE.center.copy(at); SPIRE.center.y -= 0.15; SPIRE.x.copy(out).multiplyScalar(lean).add(UP).normalize(); SPIRE.y.copy(out).addScaledVector(UP, -lean).normalize();
  belts.add(Object.assign(SPIRE, { r0: long, r1: long * rng.range(-0.12, 0.05), width: wide * rng.range(0.7, 1.3), heat, ink, delay, draw: rng.range(0.08, 0.14), fade: rng.range(0.22, 0.42) }));
};

const EMBER = particleSpec({ cell: CELL.ember, gravity: 5, drag: 1.3, glow: 1, drift: 0.4, endSize: 0.02, stretch: 0.035 });
/** Noktadan her yana sıçrayan kıvılcım; `up` yukarı payı. */
export const embers = (a: Act, dust: Particles, tone: Tone, at: THREE.Vector3, n: number, v: number, up = 0.7, spread = 0.2): void => {
  const { rng } = a;
  for (let i = 0; i < a.count(n); i++) {
    const s = rng.range(0, TAU), k = rng.range(0.25, 1) * v; EMBER.color.copy(rng.next() < 0.35 ? tone.core : tone.gold).multiplyScalar(1.7); EMBER.size = rng.range(0.05, 0.12);
    dust.fling(EMBER, at.x + Math.cos(s) * spread, at.y + 0.1, at.z + Math.sin(s) * spread, Math.cos(s) * k, rng.range(0.1, 1.2) * up * v, Math.sin(s) * k, rng.range(0.35, 1));
  }
};

const CREAM = [new THREE.Color('#8a6a55'), new THREE.Color('#e0bd8c')] as const;
const PUFF = particleSpec({ gravity: 0.2, drag: 2.6 });
/** Yere yakın, dışa yuvarlanan ince krem toz; hiçbir yerde örtecek kadar koyulaşmaz. */
export const puff = (a: Act, dust: Particles, at: THREE.Vector3, n: number, from: number, v: number, up = 0.8): void => {
  const { rng } = a;
  for (let i = 0; i < a.count(n); i++) {
    const s = rng.range(0, TAU), c = Math.cos(s), z = Math.sin(s), k = rng.next(); PUFF.color.lerpColors(CREAM[0], CREAM[1], rng.next()); Object.assign(PUFF, { cell: i % 3, roll: s, alpha: rng.range(0.1, 0.26), size: rng.range(0.25, 0.6), endSize: rng.range(0.9, 1.8) });
    dust.fling(PUFF, at.x + c * from, at.y + 0.15, at.z + z * from, c * v * (0.4 + k), up * rng.range(0.4, 1.6), z * v * (0.4 + k), rng.range(0.5, 1.1));
  }
};

const DROP = particleSpec({ cell: CELL.fleck, color: new THREE.Color('#1d0f14'), gravity: 10, drag: 0.7, stretch: 0.16, alpha: 1 });
/** Kuşağın dış kenarından kopup savrulan mürekkep damlaları. */
export const drip = (a: Act, dust: Particles, at: THREE.Vector3, way: THREE.Vector3, n: number, v: number, delay = 0): void => {
  const { rng } = a; side.crossVectors(way, UP).normalize();
  for (let i = 0; i < a.count(n); i++) {
    const big = rng.next() ** 3; DROP.size = 0.03 + 0.1 * big; DROP.endSize = DROP.size * 0.6; q.copy(way).multiplyScalar(v * rng.range(0.4, 1)).addScaledVector(side, rng.range(-0.25, 0.25) * v); DROP.roll = rng.range(0, TAU);
    dust.fling(DROP, at.x + rng.range(-0.2, 0.2), at.y + rng.range(-0.15, 0.15), at.z + rng.range(-0.2, 0.2), q.x, q.y + rng.range(0, 0.3) * v, q.z, rng.range(0.3, 0.7), delay);
  }
};
