/** Çember üstüne dizilen parçalar: açı derece, 0 = doğu, 90 = güney; ön yüz içe bakar. */
import type { Place, PlaceMore } from '../types';

export const ring = (part: string, [cx, cz]: readonly [number, number], r: number, angles: readonly number[], more: PlaceMore = {}, turn = 0): Place[] => angles.map((deg) => {
  const a = (deg * Math.PI) / 180, x = Math.cos(a), z = Math.sin(a);
  return [part, cx + x * r, cz + z * r, (Math.atan2(-x, -z) * 180) / Math.PI + turn, more];
});
