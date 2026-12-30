/** Eski taş döşeme: yerden bir karış yüksek, aralarından ot biten levhalar. */
import type { Place } from '../types';

/** Levhanın kendi ölçüsü ve yerden yüksekliği. */
const SLAB = { wide: 5.5, deep: 2.96, high: 0.5 }, PROUD = 0.13, STEP = 2.5, GAP = 0.06;
const MOSSY = ['#a9bda6', '#93ad9c', '#b9bfa0'] as const;
type Spot = readonly [x: number, z: number];

/** Yer ve sıraya bağlı, hep aynı dağınıklık: -1..1. */
export const loose = (x: number, z: number): number => { const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };
const slab = (x: number, z: number, facing: number, level: number, wide: number, deep: number, tints: readonly string[] = MOSSY): Place => ['bolge/rootlibrary/sahanlik', x, z, facing + loose(x, z) * 5, { y: level - SLAB.high + PROUD + loose(z, x) * 0.04, held: true, tint: tints[Math.floor((loose(x + 3, z) + 1) * 1.49)]!, s: [wide / SLAB.wide, 1, deep / SLAB.deep] }];

/** Noktalardan geçen döşeli yol. */
export function pavedPath(points: readonly Spot[], level: number, wide: number, tints?: readonly string[]): Place[] {
  return points.slice(1).flatMap((b, i) => {
    const a = points[i]!, dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz), n = Math.max(1, Math.round(length / STEP)), facing = (Math.atan2(dx, dz) * 180) / Math.PI;
    return Array.from({ length: n }, (_, k): Place => { const t = (k + 0.5) / n, x = a[0] + dx * t, z = a[1] + dz * t; return slab(x, z, facing, level, wide * (1 + loose(x + 1, z) * 0.12), length / n - GAP, tints); });
  });
}

/** İç içe halkalardan yuvarlak taş alan; `missing` 0..1 kadar levha kaybolmuştur. */
export function pavedRound([cx, cz]: Spot, level: number, rings: number, missing: number): Place[] {
  const out: Place[] = [slab(cx - 1.35, cz, 90, level, 4.4, 2.6), slab(cx + 1.35, cz, 90, level, 4.4, 2.6)];
  for (let r = 1; r <= rings; r++) {
    const radius = 1 + r * SLAB.deep, n = Math.round((Math.PI * 2 * radius) / 4.6);
    for (let k = 0; k < n; k++) { const a = ((k + (r % 2) / 2) / n) * Math.PI * 2, x = cx + Math.cos(a) * radius, z = cz + Math.sin(a) * radius; if ((loose(x, z + r) + 1) / 2 > missing * (r / rings)) out.push(slab(x, z, (Math.atan2(Math.cos(a), Math.sin(a)) * 180) / Math.PI, level, (Math.PI * 2 * radius) / n - 0.12, SLAB.deep - GAP)); }
  }
  return out;
}
