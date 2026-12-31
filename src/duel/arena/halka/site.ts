/** Halka Tepesi'nin yerleşimi: döşeli düello halkası, alçak korkuluk, yıkık kemer dizisi ve uzak işaretler. */
import type { Place, SiteData } from '../../../world/settlements/types';
import { ring } from '../../../world/settlements/data/ring';
import { FLOOR, MOUNDS } from './ground';

const HUB = [0, 0] as const, WARM = '#efe2cb';
/** Korkuluğun parçaları aynı taştan kesilmemiştir. */
const AGED = [WARM, '#cfc4b4', '#b9b79a', '#d9c39c', '#bdb0b8', '#e4d6bb', '#a9ac8c'];
/** Korkuluk: çember, parça sayısı, kırık yerler ve basamak ağızları (sıra no). */
const RAIL = { r: FLOOR.stone + 0.5, n: 32, broken: [3, 11, 20, 27], gate: [8, 24] } as const;
/** Kemer dizisi; kuzey ve güney açık kalır: iki oyuncunun da arkasında manzara vardır. */
const ARCH = { r: 26, gothic: [4, 176, 213, 327, 32, 148], round: [18, 162, 190, 350, 329, 200, 46, 134] } as const;

const degrees = (i: number): number => (i / RAIL.n) * 360 + 360 / RAIL.n / 2;
const rail = (): Place[] => Array.from({ length: RAIL.n }, (_, i): Place[] => {
  if ((RAIL.gate as readonly number[]).includes(i)) return [];
  const broken = (RAIL.broken as readonly number[]).includes(i), wide = (Math.PI * 2 * RAIL.r) / RAIL.n;
  return broken ? ring('koy/duvar-yikik', HUB, RAIL.r + 0.2, [degrees(i)], { s: [wide / 3, 0.62, 0.8], tint: WARM }) : ring('bolge/mirrorcove/korkuluk', HUB, RAIL.r, [degrees(i)], { s: [wide / 3.8, 1.12, 1.15], tint: AGED[(i * 5) % AGED.length]! });
}).flat();

export const HALKA_SITE: SiteData = {
  id: 'halka-tepesi', region: 'observatory', set: 'bolge/observatory', centre: HUB, radius: 42, wear: 0.35, trample: 0.1,
  open: [[0, 0, FLOOR.stone, 1]],
  paths: [[2.6, [0, 20], [2, 32], [-3, 48]], [2.6, [0, -20], [-3, -32], [2, -48]]],
  blooms: [[24, 10, 4], [-24, -9, 4], [23, -14, 4], [-23, 13, 4], [9, 26, 4], [-10, -26, 4], [-9, 27, 3.5], [11, -26, 3.5], [32, 0, 6], [-32, 2, 6]],
  trees: [
    ['cypress', -31, 21, 1], ['cypressSlim', -35, 16, 0.95], ['cypress', 32, 20, 0.95], ['cypressSlim', 36, 14, 0.9], ['cypress', 31, -22, 1.05], ['cypressSlim', 35, -16, 0.9], ['cypress', -30, -24, 0.95], ['cypressSlim', -34, -19, 1],
    ['ivystone', 24.5, 4.5, 0.6], ['ivystone', -24.5, -5, 0.65], ['bush', 21.8, 13, 0.7], ['bush', -22, -13, 0.7], ['bush', 13, -22.4, 0.6], ['bush', -13, 22.6, 0.65], ['olive', 36, -4, 0.9], ['olive', -37, 6, 0.9], ['bush', 20, -18, 0.8], ['bush', -20.5, 17, 0.8],
  ],
  places: [
    ...rail(),
    ...ring('bolge/rootlibrary/gotik-kemer', HUB, ARCH.r, ARCH.gothic, { s: 1.05, tint: WARM }),
    ...ring('koy/harabe-kemer', HUB, ARCH.r + 0.4, ARCH.round, { s: [1.35, 1.55, 1.4], tint: WARM }),
    ...ring('bolge/rootlibrary/yikik-duvar', HUB, ARCH.r + 1, [60, 120, 236, 304], { s: 0.95, tint: WARM }),
    ...ring('koy/duvar-yikik', HUB, ARCH.r, [72, 109, 249, 292], { s: [1.4, 0.8, 1.3], tint: WARM }),
    ...ring('bolge/mirrorcove/salkim', HUB, ARCH.r - 0.75, [18, 162, 350, 200], { up: 2.6, s: 1.2 }),
    ...ring('bolge/mirrorcove/salkim', HUB, ARCH.r - 0.75, [4, 213, 32, 148], { up: 4.4, s: 1.3 }),
    ...ring('bolge/mirrorcove/salkim', HUB, RAIL.r + 0.18, [22, 58, 122, 158, 206, 239, 301, 338], { up: 0.92, s: 0.8 }),
    ...ring('koy/fener', HUB, 21.4, [66, 114, 246, 294], {}),
    ...ring('bolge/rootlibrary/fener', HUB, 21.5, [10, 170, 215, 325, 35, 145], { s: 1.3 }),
    ['bolge/ashcrown/muhur-1', 27.5, 15.5, 60, { s: 0.8, tint: WARM, pitch: -24, up: -0.1 }],
    ['koy/duvar', -23.4, -12.6, 70, { s: [0.7, 0.7, 1.5], tint: WARM, roll: 9 }], ['koy/duvar', 22.6, -9.4, 120, { s: [0.6, 0.6, 1.4], tint: WARM, roll: -8 }],
    // Kuzeyde yarık kubbe, güneyde kule: iki yöne de bakacak bir şey.
    ['tas-cember', MOUNDS.dome.x, MOUNDS.dome.z, 0, { y: MOUNDS.dome.y - 0.4, held: true, s: [3, 1.6, 3], tint: WARM }], ['yarik-kubbe', MOUNDS.dome.x, MOUNDS.dome.z, 20, { y: MOUNDS.dome.y, held: true, s: 2.8 }],
    ['bolge/rootlibrary/uzak-kule-1', MOUNDS.tower.x, MOUNDS.tower.z, 200, { y: MOUNDS.tower.y - 0.5, held: true, s: 0.95 }],
  ],
};
