/** Levhaların arasına dökülmüş pirinç kakma: üç halka ve sekiz ışın. Taşla aynı düzlemdedir, yer yer yeşermiştir. */
import { BufferAttribute, BufferGeometry, Color, Mesh, Vector2 } from 'three';
import { fbm2, noise2 } from '../../../core/noise';
import { paintMaterial } from '../../../render';

interface Band { r: number; wide: number }
/** Halkaların orta yarıçapı ve eni, ışının eni, m. Döşeme bu yerleri boş bırakır. */
export const INLAY: { rings: readonly [Band, Band, Band]; ray: number } = { rings: [{ r: 3.15, wide: 0.2 }, { r: 9.7, wide: 0.24 }, { r: 18.1, wide: 0.18 }], ray: 0.13 };
/** Üst yüzün yüksekliği, kökü ve pahı. */
const TOP = 0.001, ROOT = 0.16, FLAT = 0.72;
const BRASS = new Color('#b07c34'), PATINA = new Color('#5f8778'), GOLD = new Color('#e9bd68'), DARK = new Color('#7a5a34');

export function inlay(): Mesh {
  const at: number[] = [], normal: number[] = [], color: number[] = [], index: number[] = [], tone = new Color();
  const vertex = (x: number, y: number, z: number, nx: number, up: number, nz: number): void => {
    const l = Math.hypot(nx, up, nz); at.push(x, y, z); normal.push(nx / l, up / l, nz / l);
    tone.copy(BRASS).lerp(GOLD, Math.max(0, noise2(x * 1.9, z * 1.9, 8)) * 0.9).lerp(DARK, Math.max(0, noise2(x * 0.8, z * 0.8, 12)) * 0.8).lerp(PATINA, Math.max(0, Math.min(0.8, fbm2(x * 0.5, z * 0.5, 5, 3) * 1.7)));
    color.push(tone.r, tone.g, tone.b);
  };
  const strip = (path: readonly Vector2[], half: number): void => path.forEach((p, i) => {
    const a = path[Math.max(0, i - 1)]!, b = path[Math.min(path.length - 1, i + 1)]!, l = Math.hypot(b.x - a.x, b.y - a.y), nx = (b.y - a.y) / l, nz = -(b.x - a.x) / l, from = at.length / 3;
    for (const [k, y, side] of [[-1, -ROOT, -1.6], [-1, TOP - 0.014, -0.7], [-FLAT, TOP, -0.12], [FLAT, TOP, 0.12], [1, TOP - 0.014, 0.7], [1, -ROOT, 1.6]] as const) vertex(p.x + nx * half * k, y, p.y + nz * half * k, nx * side, 1, nz * side);
    if (i) for (let k = 0; k < 5; k++) index.push(from + k - 6, from + k, from + k - 5, from + k - 5, from + k, from + k + 1);
  });
  for (const { r, wide } of INLAY.rings) { const n = Math.ceil(r * 12); strip(Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI * 2; return new Vector2(Math.cos(a) * r, Math.sin(a) * r); }), wide / 2); }
  const [heart, middle] = INLAY.rings, steps = 20;
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; strip(Array.from({ length: steps + 1 }, (_, k) => { const r = heart.r + (middle.r - heart.r) * (k / steps); return new Vector2(Math.cos(a) * r, Math.sin(a) * r); }), INLAY.ray / 2); }
  const g = new BufferGeometry(); for (const [name, data] of [['position', at], ['normal', normal], ['color', color]] as const) g.setAttribute(name, new BufferAttribute(new Float32Array(data), 3)); g.setIndex(index);
  const mesh = new Mesh(g, paintMaterial({ vertexColors: true, brush: 0.8, brushScale: 0.7, rim: 0.5 })); mesh.name = 'kakma'; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; return mesh;
}
