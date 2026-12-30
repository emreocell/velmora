/** Gök gözü: iç içe fırça halkaları, iki kapak, gökada bebeği ve çevresindeki yıldızlar. Ölçüler gözün yarı enine oranlıdır. */
import * as THREE from 'three';
import { Galaxy } from '../../../fx/brush/galaxy';
import { glintSpec } from '../../../fx/brush/glints';
import { sashSpec } from '../../../fx/brush/sash';
import type { Act } from '../../act';
import { TAU } from '../../kit';
import { glints, golden } from '../brushes';

/** Gözün kahramana en az uzaklığı, hedefin ötesine payı, yükselme oranı, yarı en oranı */
const PLACE = { near: 56, past: 36, climb: 0.35, wide: 0.31 } as const;
/** Göz ve halka düzleminin yataydan bakana doğru kalkması, rad */
const EYE_LEAN = 0.2;
const RING_LEAN = 0.02;
const RINGS = [{ r: 1.42, w: 0.1, arcs: 4, spin: 0.1 }, { r: 2, w: 0.2, arcs: 4, spin: -0.07 }, { r: 2.7, w: 0.16, arcs: 5, spin: 0.05 }, { r: 3.6, w: 0.24, arcs: 5, spin: -0.035 }] as const;
const LID = 0.5;

const RING = sashSpec({ face: 1, dry: 0.42, heat: 0.75, x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0) });
const LASH = sashSpec({ face: 1, dry: 0.22, heat: 0.9, x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0) });
const LEAF = sashSpec({ dry: 0.3, heat: 0.8, draw: 0.25, fade: 0.8 });
const STAR = glintSpec({ ease: 0.12 });
const p = [0, 1, 2, 3].map(() => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];

export interface SkyEye { /** Bebeğin yeri ve göğe bakan yön */ center: THREE.Vector3; axis: THREE.Vector3; wide: number; draw(at: number, stay: number): void; /** Kapak aralığı, örtü, ısı */ set(open: number, fade: number, heat: number): void }

export const skyEye = (a: Act, hub: THREE.Vector3): SkyEye => {
  const rings = golden(a, 'rings', 90, 72), lids = golden(a, 'lids', 24, 64), iris = a.take('galaxy', () => new Galaxy()), stars = glints(a), { rng, dir, right, origin } = a;
  const away = Math.max(PLACE.near, hub.distanceTo(origin) + PLACE.past), wide = away * PLACE.wide, center = origin.clone().addScaledVector(dir, away), basis = new THREE.Matrix4(), up = new THREE.Vector3(), out = new THREE.Vector3(), axis = new THREE.Vector3();
  let land = origin.y; for (let i = 1; i <= 6; i++) land = Math.max(land, a.ground(origin.x + (dir.x * away * i) / 6, origin.z + (dir.z * away * i) / 6)); center.y = land + away * PLACE.climb; axis.copy(center).sub(origin).normalize();
  const lean = (o: THREE.Object3D, angle: number): void => { up.copy(dir).multiplyScalar(-Math.cos(angle)); up.y = Math.sin(angle); out.crossVectors(right, up); o.position.copy(center); o.quaternion.setFromRotationMatrix(basis.makeBasis(right, up, out)); };
  /** Halka düzleminde dal: sap ve iki yanında yapraklar */
  const sprig = (r: number, angle: number, long: number, delay: number, stay: number): void => {
    const c = Math.cos(angle), s = Math.sin(angle), at = (k: number, off: number, v: THREE.Vector3): THREE.Vector3 => { const n = angle + k * long; return v.set(Math.cos(n) * (r + off + 0.12 * k * k), Math.sin(n) * (r + off + 0.12 * k * k), 0).multiplyScalar(wide); };
    LEAF.hold = stay; rings.curve(Object.assign(LEAF, { width: wide * 0.012, delay, seed: rng.range(0, 9), tone: 0.6 }), at(0, 0, p[0]), at(0.33, 0, p[1]), at(0.66, 0, p[2]), at(1, 0, p[3]));
    for (let i = 0; i < 8; i++) { const k = 0.2 + i * 0.105, flip = i % 2 ? 1 : -1; at(k, 0, p[0]); at(k + 0.12, flip * 0.05, p[1]); at(k + 0.28, flip * 0.12, p[2]); at(k + 0.44, flip * 0.1, p[3]); rings.curve(Object.assign(LEAF, { width: wide * 0.05, delay: delay + 0.1 + k * 0.3, seed: c * 5 + s + i }), p[0], p[1], p[2], p[3]); }
  };
  return {
    center, axis, wide,
    draw(at, stay) {
      lean(rings.object, RING_LEAN); lean(lids.object, EYE_LEAN); lean(iris.object, EYE_LEAN); iris.object.scale.setScalar(wide); iris.seed(a.cast.seed);
      RINGS.forEach((ring, k) => { for (let i = 0; i < ring.arcs; i++) for (let j = 0; j < 3; j++) { // her yay bir kalın, iki ince vuruş
        const thick = j === 0, start = (i / ring.arcs) * TAU + rng.range(-0.25, 0.25) + j * 0.3; RING.r0 = wide * (ring.r + (thick ? 0 : rng.range(-0.13, 0.13))); RING.r1 = RING.r0 * rng.range(0.97, 1.05);
        rings.add(Object.assign(RING, { from: start, sweep: (TAU / ring.arcs) * rng.range(0.8, 1.35) * Math.sign(ring.spin), width: wide * ring.w * (thick ? rng.range(0.9, 1.5) : rng.range(0.12, 0.4)), delay: at + (RINGS.length - 1 - k) * 0.22 + i * 0.07 + j * 0.06, draw: 0.6, hold: stay + rng.range(-0.3, 0.2), fade: rng.range(0.7, 1.4), spin: ring.spin, seed: rng.range(0, 9), tone: rng.next() * 0.7, dry: thick ? 0.34 : 0.5, heat: rng.range(0.6, 1) }));
      } });
      for (const flip of [1, -1]) for (let j = 0; j < 4; j++) { const long = 1 + j * 0.035 + (j > 1 ? 0.12 : 0); LASH.center.set(-wide * long, flip * wide * 0.012 * j, 0); // kapaklar uçta birleşir
        lids.add(Object.assign(LASH, { r0: wide * long * 2, r1: flip * wide * (LID + j * 0.045), width: wide * [0.2, 0.08, 0.04, 0.03][j]!, delay: at + 0.75 + j * 0.06, draw: 0.42, hold: stay, fade: 0.5, seed: rng.range(0, 9), tone: [0, 0.7, 0.4, 0.9][j]!, dry: 0.2 + j * 0.08 })); }
      sprig(1.6, 0.5, 0.5, at + 0.8, stay); sprig(1.6, Math.PI - 0.5, -0.5, at + 0.8, stay); sprig(2.25, -0.7, -0.4, at + 0.7, stay); sprig(2.25, Math.PI + 0.7, 0.4, at + 0.7, stay);
      const star = (x: number, y: number, size: number, tall: number, roll: number, wait: number): void => { STAR.at.copy(center).addScaledVector(right, x * wide); STAR.at.y += y * wide; stars.add(Object.assign(STAR, { size: size * wide, tall, roll, delay: at + wait, life: stay + 0.9 - wait * 0.4 })); };
      star(0, 0.38, 0.14, 2.1, 0, 1.15); star(-1.42, 0.02, 0.5, 0.2, 0, 0.9); star(1.42, 0.02, 0.5, 0.2, 0, 0.95); // tepe yıldızı, iki yan ışık çizgisi
      for (let i = 0; i < 9; i++) { const s = (i / 9) * TAU + 0.35, k = rng.range(0.9, 1.6); star(Math.cos(s) * k * 1.5, Math.sin(s) * k * 0.42 + 0.05, rng.range(0.03, 0.05), rng.range(4, 8), Math.cos(s) > 0 ? rng.range(0.4, 0.8) : -rng.range(0.4, 0.8), rng.range(0.6, 1.3)); }
      for (let i = 0; i < a.count(46); i++) star(rng.range(-2.6, 2.6), rng.range(-0.35, 1.1), rng.range(0.012, 0.045), rng.range(1, 1.8), 0, rng.range(0.2, 1.6));
    },
    set(open, fade, heat) { iris.open = open * LID * 2; iris.fade = fade; iris.heat = heat; lids.object.scale.set(1, Math.max(0.03, open), 1); lids.fade = fade; rings.fade = fade; },
  };
};
