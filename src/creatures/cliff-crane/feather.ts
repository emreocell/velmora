import * as T from 'three';
import { paintMaterial } from '../../render/paintMaterial';

const LENGTH = 1.9, WIDTH = 0.2, STEPS = 12, NOTCH = 0.35;
const ROOT = new T.Color('#e9e1d2'), TIP = new T.Color('#2f3350'), QUILL = new T.Color('#c9a66a');

/** Mızrak gibi savrulan telek; +z yönüne bakar, ortasından hafif katlıdır. */
export function featherShape(): T.BufferGeometry {
  const at: number[] = [], tint: number[] = [], index: number[] = [], c = new T.Color();
  for (let i = 0; i <= STEPS; i++) {
    const u = i / STEPS, barb = 1 - NOTCH * (i % 3 === 1 ? 1 : 0) * u * (1 - u), wide = WIDTH * Math.min(1, u * 7) * (1 - u ** 3.2) ** 0.8 * barb, z = (u - 0.3) * LENGTH, bow = 0.07 * Math.sin(u * 2.6);
    at.push(-wide, bow + wide * 0.35, z - wide * 0.7, 0, bow, z, wide * 0.8, bow + wide * 0.3, z - wide * 0.6);
    c.copy(ROOT).lerp(TIP, T.MathUtils.smoothstep(u, 0.12, 0.6));
    tint.push(c.r, c.g, c.b);
    tint.push(...c.clone().lerp(QUILL, 0.75 * (1 - u)).toArray(), c.r, c.g, c.b);
    if (i === STEPS) break;
    const n = i * 3;
    index.push(n, n + 3, n + 1, n + 1, n + 3, n + 4, n + 1, n + 4, n + 2, n + 2, n + 4, n + 5);
  }
  const g = new T.BufferGeometry().setIndex(index);
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(tint, 3));
  g.computeVertexNormals();
  return g;
}
export const featherPaint = (): T.Material => paintMaterial({ vertexColors: true, color: '#ffffff', side: T.DoubleSide, space: 'object', brush: 0.6, brushScale: 0.5, rim: 1, through: 0.25 });
