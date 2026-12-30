/** Rüzgârdan ejderha başı: iki sınır eğrisinin arası ince fırça vuruşlarıyla taranır. +x burun, +y tepe; boy 1 birim, `size` ile metreye çevrilir. */
import * as THREE from 'three';
import type { Rng } from '../../contracts';
import { sashSpec, type Sashes, type SashSpec } from './sash';

type P2 = readonly [number, number];
type Curve = readonly [P2, P2, P2, P2];
/** `from` ile `to` arası `n` vuruşla doldurulur; ton ve ışık baştan sona kayar. */
interface Hatch { from: Curve; to: Curve; n: number; w: number; tone: P2; heat: P2; /** Yanlara açıklık */ z: number }
const HATCHES: readonly Hatch[] = [ // sıra önemlidir: arkadan öne sürülür
  { from: [[-1.7, -0.75], [-1.1, -0.5], [-0.7, -0.35], [-0.2, -0.25]], to: [[-1.8, 0.15], [-1.2, 0.35], [-0.7, 0.42], [-0.2, 0.4]], n: 9, w: 0.2, tone: [-0.35, 0.3], heat: [0.2, 0.7], z: 0.16 }, // boyun
  { from: [[-0.4, -0.16], [0, -0.26], [0.35, -0.2], [0.72, -0.16]], to: [[-0.3, 0.02], [0.1, -0.02], [0.4, -0.02], [0.8, -0.04]], n: 3, w: 0.13, tone: [1, 1], heat: [1.4, 1.9], z: 0 }, // ağzın içi
  { from: [[-0.5, -0.4], [-0.1, -0.5], [0.4, -0.62], [0.95, -0.5]], to: [[-0.45, -0.2], [-0.05, -0.32], [0.35, -0.42], [0.98, -0.44]], n: 4, w: 0.12, tone: [-0.4, 0.3], heat: [0.3, 0.8], z: 0.09 }, // alt çene
  { from: [[-0.55, -0.22], [-0.1, 0.08], [0.55, -0.02], [1.2, -0.06]], to: [[-0.75, 0.5], [-0.2, 0.66], [0.35, 0.34], [1.3, 0.12]], n: 9, w: 0.17, tone: [0.55, 0.05], heat: [0.35, 0.85], z: 0.13 }, // üst çene ve alın
];
interface Daub { p: Curve; w: number; tone: number; heat: number; z: number; dry?: number }
const DAUBS: readonly Daub[] = [
  { p: [[1.02, 0.12], [1.18, 0.26], [1.26, 0.24], [1.34, 0.44]], w: 0.09, tone: 0.6, heat: 0.7, z: 0.05 }, // burun boynuzu
  { p: [[-0.12, 0.42], [0.06, 0.58], [0.22, 0.46], [0.46, 0.3]], w: 0.13, tone: -0.6, heat: 0.1, z: 0.14 }, // kaş gölgesi
  { p: [[-0.2, 0.52], [0.02, 0.7], [0.2, 0.58], [0.5, 0.4]], w: 0.1, tone: 1, heat: 0.8, z: 0.14 },
  { p: [[1.16, -0.04], [1.17, -0.14], [1.14, -0.22], [1.08, -0.32]], w: 0.055, tone: 0, heat: 1.1, z: 0.07, dry: 0 }, // dişler
  { p: [[0.9, -0.04], [0.9, -0.12], [0.88, -0.17], [0.84, -0.24]], w: 0.045, tone: 0, heat: 1.1, z: 0.09, dry: 0 },
  { p: [[0.66, -0.03], [0.66, -0.1], [0.64, -0.14], [0.6, -0.19]], w: 0.04, tone: 0, heat: 1.1, z: 0.1, dry: 0 },
  { p: [[0.9, -0.46], [0.94, -0.36], [0.96, -0.32], [1.02, -0.22]], w: 0.05, tone: 0, heat: 1.1, z: 0.07, dry: 0 },
  { p: [[-0.4, 0.5], [-0.8, 0.98], [-1.3, 0.85], [-1.9, 1.35]], w: 0.14, tone: 0.9, heat: 0.8, z: 0.17 }, // boynuz
  { p: [[-0.75, 0.74], [-0.95, 0.95], [-1.0, 1.1], [-1.05, 1.4]], w: 0.07, tone: 0.8, heat: 0.8, z: 0.2 },
  { p: [[1.18, 0.0], [1.7, -0.3], [0.9, -1.1], [-0.3, -0.95]], w: 0.045, tone: 0.9, heat: 0.9, z: 0.12 }, // bıyık
  { p: [[0.55, -0.55], [0.6, -0.75], [0.35, -0.95], [0.3, -1.2]], w: 0.07, tone: 0.5, heat: 0.7, z: 0.05 }, // sakal
  { p: [[0.3, -0.52], [0.3, -0.75], [0.05, -0.9], [-0.05, -1.15]], w: 0.08, tone: 0.2, heat: 0.7, z: 0.07 },
];
const MANE = 46;
/** Göz çukurunun mürekkebi ve içindeki köz */
const SOCKET: Daub = { p: [[-0.02, 0.33], [0.12, 0.42], [0.3, 0.4], [0.5, 0.22]], w: 0.3, tone: -1, heat: 0, z: 0.185, dry: 0 };
const EYE: Daub = { p: [[0.08, 0.32], [0.16, 0.37], [0.26, 0.35], [0.38, 0.25]], w: 0.19, tone: 1, heat: 4, z: 0.21, dry: 0 };
const BRUSH = sashSpec({ hold: 1 });
const pts = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const;

/** Başı `into` içine çizer; `into.object` başın yerini ve yönünü taşır. */
export const paintWyrm = (into: Sashes, size: number, rng: Rng, times: Pick<SashSpec, 'draw' | 'hold' | 'fade'>): void => {
  const lay = (w: number, tone: number, heat: number, dry: number, delay: number, wobble: number): void => {
    for (const v of pts) v.multiplyScalar(size); into.curve(Object.assign(BRUSH, times, { width: w * size, tone, heat, dry, delay, wobble: wobble * size, seed: rng.range(0, 9), curl: 0, face: 0 }), ...pts);
  };
  const daub = (s: Daub, z: number): void => { pts.forEach((v, i) => v.set(s.p[i]![0], s.p[i]![1], z * (1 - 0.35 * Math.max(0, s.p[i]![0])))); lay(s.w, s.tone, s.heat, s.dry ?? 0.1, 0.05, 0.01); };
  const mane = (n: number, near: number): void => {
    for (let i = 0; i < n; i++) { // enseden geriye ve dışa savrulan teller
      const k = (i + rng.next()) / n, root = -0.25 - 0.8 * rng.next(), lift = 1 - 1.75 * k, far = rng.range(0.9, 2.3), side = rng.range(0.05, 0.3) * near;
      pts[0].set(root + 0.25, lift * 0.4, side * 0.6); pts[1].set(root - far * 0.2, lift * 0.75, side); pts[2].set(root - far * 0.6, lift * 0.62 + rng.range(-0.15, 0.2), side * 1.5); pts[3].set(root - far, lift * 0.95 + rng.range(-0.2, 0.5), side * 2);
      lay(rng.range(0.05, 0.16), rng.next() < 0.4 ? 0.9 : rng.range(-0.3, 0.2), rng.range(0.4, 0.95), 0.3, 0.1 * k, 0.06);
    }
  };
  mane(MANE * 0.6, -1);
  for (const near of [-1, 1]) for (const h of HATCHES) for (let i = 0; i < h.n; i++) {
    const k = i / (h.n - 1), bulge = Math.sin(Math.PI * k) * h.z * near; if (!h.z && near > 0) continue;
    pts.forEach((v, j) => v.set(THREE.MathUtils.lerp(h.from[j]![0], h.to[j]![0], k) + rng.range(-0.04, 0.04), THREE.MathUtils.lerp(h.from[j]![1], h.to[j]![1], k) + rng.range(-0.015, 0.015), bulge * (1 - 0.4 * Math.max(0, h.from[j]![0]))));
    lay(h.w * rng.range(0.85, 1.2), THREE.MathUtils.lerp(...h.tone, k), THREE.MathUtils.lerp(...h.heat, k), 0.08, 0.02, 0.008);
  }
  for (const s of DAUBS) { daub(s, -s.z); daub(s, s.z); }
  mane(MANE * 0.4, 1); daub(SOCKET, -SOCKET.z); daub(SOCKET, SOCKET.z); daub(EYE, -EYE.z); daub(EYE, EYE.z);
};
