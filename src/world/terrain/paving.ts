/** Yerleşimlerin taş döşemesi: patikalar, meydanlar, kapı önleri ve yolun yerleşim içindeki parçası yer planından okunur. */
import type { RegionId } from '../../contracts';
import { ROAD_LINES } from '../layout';
import { SITES } from '../settlements/data';

/** Aşınmış döşemenin en çok kapladığı pay; kalanı toprak ve ottur. */
const SHARE: Record<RegionId, number> = { goldenfield: 0.86, mirrorcove: 0.97, windteeth: 0.66, rootlibrary: 0.72, observatory: 0.85, ashcrown: 0.28, froststrait: 0 };
/** Evden kapının baktığı yere inen yolun yarı eni ve payı. */
const DOOR = { half: 1.1, share: 0.92 };
/** Döşeme kenarda bu kadar metrede seyrelir; meydan, dövüş alanı ve anayol patikadan daha aşınmıştır. */
const FADE = 3.2, WORN = { open: 0.9, arena: 0.3, road: 0.74 };

type Spot = readonly [x: number, z: number];
/** a-b çizgisinin çevresine payı işler; `keep` yeri sınırlar. */
type Stamp = (a: Spot, b: Spot, half: number, share: number, keep?: (x: number, z: number) => number) => void;

export function pave(cell: number, size: number, extent: number, data: Uint8Array, stride: number, channel: number): void {
  const stamp: Stamp = (a, b, half, share, keep) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], len = dx * dx + dz * dz || 1, reach = half + FADE, index = (v: number): number => Math.min(size - 1, Math.max(0, Math.round((v + extent / 2) / cell - 0.5)));
    for (let j = index(Math.min(a[1], b[1]) - reach); j <= index(Math.max(a[1], b[1]) + reach); j++) for (let i = index(Math.min(a[0], b[0]) - reach); i <= index(Math.max(a[0], b[0]) + reach); i++) {
      const wx = (i + 0.5) * cell - extent / 2, wz = (j + 0.5) * cell - extent / 2, x = wx - a[0], z = wz - a[1], t = Math.min(1, Math.max(0, (x * dx + z * dz) / len));
      const near = Math.min(1, Math.max(0, 1 - (Math.hypot(x - dx * t, z - dz * t) - half) / FADE)), k = (j * size + i) * stride + channel, v = 255 * share * near * near * (3 - 2 * near) * (keep?.(wx, wz) ?? 1);
      if (v > data[k]!) data[k] = v;
    }
  };
  for (const site of SITES) {
    const share = SHARE[site.region], [cx, cz] = site.centre; if (!share) continue;
    for (const [width, ...points] of site.paths ?? []) for (let i = 1; i < points.length; i++) stamp(points[i - 1]!, points[i]!, width / 2, share);
    for (const [x, z, r] of site.open ?? []) stamp([x, z], [x, z], Math.max(0.5, r - FADE / 2), share * WORN.open);
    for (const [x, z, r] of site.arena ?? []) stamp([x, z], [x, z], Math.max(0.5, r - FADE / 2), share * WORN.arena);
    for (const [part, x, z, facing] of site.places) if (typeof facing === 'object' && /(ev|kucuk|han|atolye)(-\d+)?$/.test(part)) stamp([x, z], [facing[0], facing[1]], DOOR.half, share * DOOR.share);
    const inside = (x: number, z: number): number => Math.min(1, Math.max(0, (site.radius - Math.hypot(x - cx, z - cz)) / (site.radius * 0.45)));
    for (const { width, pts } of ROAD_LINES) for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1]!, b = pts[i]!;
      if (Math.hypot((a[0]! + b[0]!) / 2 - cx, (a[1]! + b[1]!) / 2 - cz) < site.radius + 12) stamp([a[0]!, a[1]!], [b[0]!, b[1]!], width / 2 - 0.4, share * WORN.road, inside);
    }
  }
}
