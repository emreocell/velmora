/** Güneş otu: koyu göbekli, canlı sarı iri başlar. Ekin ve çayır saman sarısıdır; bu ondan koyu ve doygundur. */
import * as THREE from 'three';
import { ball, put, tint, tuft } from '../../player/sculpt';

const { sin, cos } = Math;
const PETALS = 13, TURN = (Math.PI * 2) / PETALS;
const PETAL = { length: 0.22, width: 0.062, tip: '#ffe04a', root: '#f39200', back: '#ffc81e' }, HEART = '#4a2010', STEM = '#3f7a34', SHADE = '#234a2c';
/** Sapların yeri, boyu ve başın eğildiği yön. */
const STEMS: readonly (readonly [x: number, z: number, height: number, lean: number])[] = [[0, 0, 1.18, 0.4], [0.24, 0.1, 0.98, 1.7], [-0.24, 0.13, 1.04, 5], [0.08, -0.24, 0.86, 2.9], [-0.16, -0.17, 0.72, 4], [0.3, -0.16, 0.66, 2.2], [-0.34, -0.03, 0.6, 5.6]];

const head = (x: number, y: number, z: number, lean: number): THREE.BufferGeometry[] => {
  const rows = [[1.2, 1, PETAL.tip], [0.75, 0.8, PETAL.back]] as const;
  const parts = [
    tint(put(ball(0.075, 14), { at: [0, 0.015, 0], size: [1, 0.6, 1] }), '#7a3a16', HEART),
    ...rows.flatMap(([open, size, tip], row) => Array.from({ length: PETALS }, (_, i) => {
      const a = (i + row * 0.5) * TURN;
      return tint(put(tuft(PETAL.length * size, PETAL.width, 0.03), { at: [cos(a) * 0.05, 0, sin(a) * 0.05], turn: [sin(a) * open, 0, -cos(a) * open] }), tip, PETAL.root);
    })),
  ];
  // Başlar bir yana değil, bakana da döner: hafifçe dışarı eğik.
  const tilt = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(cos(lean) * 0.6, 0, -sin(lean) * 0.6)).setPosition(x, y, z);
  return parts.map((g) => g.applyMatrix4(tilt));
};
export const sunwort = (): THREE.BufferGeometry[] => STEMS.flatMap(([x, z, h, lean]) => [
  tint(put(new THREE.CylinderGeometry(0.014, 0.022, h, 8), { at: [x, h / 2, z] }), STEM, SHADE),
  ...head(x, h, z, lean),
  ...[0.25, 0.5].map((k, i) => tint(put(tuft(0.32, 0.075, 0.12), { at: [x, h * k, z], turn: [0.8 * (i ? 1 : -1), lean + i * 2, 0.7] }), '#5d9a45', SHADE)),
]);
