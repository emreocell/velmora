/** Oda'nın bahçedeki masası: çaydanlık ve bardaklar. Üçüncüsü başka bir elin işidir: mavi sırlı, ince, ağzı çatlak. */
import * as THREE from 'three';
import { ball, fuse, painted, put, tint, tuft, turned } from '../../player/sculpt';
import type { SetPieceMaker } from '../setpieces';

const TOP = 0.72, WOOD = ['#a8743f', '#4d2c1c'] as const, CLAY = ['#d58b52', '#7a3f2a'] as const, POT = ['#8f4a35', '#3f2029'] as const, GLAZE = ['#7fc4cf', '#2d5f86'] as const, RIM = '#f2d9a0', TEA = '#d99a2b';
const { sin, cos, PI } = Math;

const table = (): THREE.BufferGeometry[] => [
  tint(put(turned([[0.02, 0.05], [0.5, 0.045], [0.56, 0.02], [0.55, -0.02], [0.02, -0.03]], 36), { at: [0, TOP - 0.03, 0] }), '#c08a50', WOOD[1]),
  ...[0, 1, 2].map((i) => { const a = i * 2.09 + 0.4; return tint(put(turned([[0.012, 0.72], [0.035, 0.6], [0.028, 0.3], [0.036, 0.05], [0.02, 0]], 12), { at: [cos(a) * 0.36, 0, sin(a) * 0.36], turn: [sin(a) * 0.14, 0, -cos(a) * 0.14] }), ...WOOD); }),
  // Keten örtünün ucu masadan sarkar.
  tint(put(turned([[0.02, 0.012], [0.3, 0.01], [0.33, 0.004], [0.335, -0.004], [0.02, -0.004]], 30), { at: [0.02, TOP + 0.004, 0] }), '#f1e2bf', '#c9ab86'),
];
const pot = (): THREE.BufferGeometry[] => [
  tint(put(turned([[0.02, 0.2], [0.07, 0.19], [0.13, 0.13], [0.135, 0.07], [0.09, 0.01], [0.02, 0]], 26), { at: [0, TOP + 0.01, 0] }), ...POT),
  tint(put(ball(0.022, 12), { at: [0, TOP + 0.225, 0] }), RIM),
  tint(put(tuft(0.17, 0.026, 0.05), { at: [0.1, TOP + 0.08, 0], turn: [0, PI / 2, -0.85] }), ...POT),
  tint(put(new THREE.TorusGeometry(0.062, 0.012, 8, 20), { at: [-0.14, TOP + 0.11, 0] }), ...POT),
];
const cup = (x: number, z: number, colors: readonly [string, string], tall: number): THREE.BufferGeometry[] => [
  tint(put(turned([[0.034, 0.076 * tall], [0.043, 0.08 * tall], [0.044, 0.05 * tall], [0.03, 0.008], [0.004, 0]], 22), { at: [x, TOP + 0.01, z] }), ...colors),
  tint(put(turned([[0.002, 0.004], [0.035, 0.003], [0.002, 0]], 18), { at: [x, TOP + 0.01 + 0.066 * tall, z] }), TEA),
  tint(put(new THREE.TorusGeometry(0.041, 0.0045, 7, 24), { at: [x, TOP + 0.01 + 0.079 * tall, z], turn: [PI / 2, 0, 0] }), RIM),
];
const PLACES: readonly (readonly [number, number])[] = [[0.24, 0.2], [-0.2, 0.26], [0.06, -0.31]];

export const makeTea: SetPieceMaker = (_ctx, cups, at) => {
  const skin = painted({ vertexColors: true }), object = new THREE.Group();
  const mesh = new THREE.Mesh(fuse([...table(), ...pot(), ...PLACES.slice(0, cups).flatMap(([x, z], i) => cup(x, z, i === 2 ? GLAZE : CLAY, i === 2 ? 1.35 : 1))]), skin);
  mesh.castShadow = mesh.receiveShadow = true;
  object.add(mesh); object.position.copy(at);
  return { object, dispose: () => { mesh.geometry.dispose(); skin.dispose(); } };
};
