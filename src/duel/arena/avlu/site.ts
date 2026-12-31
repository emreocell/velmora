/** Yıkık Avlu'nun yerleşimi: avluyu saran kitaplık halkası, içerideki siperlerin modelleri, uzakta dev gövde ve kuleler. */
import type { Place, SiteData } from '../../../world/settlements/types';
import { ring } from '../../../world/settlements/data/ring';
import { STANDS } from './field';
import { COURT, GIANT } from './ground';

const HUB = [0, 0] as const, WARM = '#efe0c4', COOL = '#c9c0c6';
const degrees = (yaw: number): number => (yaw * 180) / Math.PI;
const WALLED = { r: 27.6 } as const;
const covers = (): Place[] => STANDS.flatMap(({ kind, x, z, yaw }, i): Place[] => (kind === 'wall' ? [['bolge/rootlibrary/yikik-duvar', x, z, degrees(yaw), { tint: i % 2 ? COOL : WARM, held: true, y: -0.05 }]]
  : kind === 'arch' ? [['bolge/rootlibrary/gotik-kemer', x, z, degrees(yaw), { tint: WARM, held: true, y: -0.05 }]] : []));

export const AVLU_SITE: SiteData = {
  id: 'yikik-avlu', region: 'rootlibrary', set: 'bolge/rootlibrary', centre: HUB, radius: 34, wear: 0.2,
  blooms: [[25, 12, 3], [-25, -12, 3], [9, 27, 3], [-9, -27, 3]],
  trees: [['hazel', 29, 14, 1.4], ['hazel', -29, -14, 1.5], ['mossoak', 33, -9, 1.1], ['mossoak', -34, 10, 1.15], ['mossoak', 15, 34, 1.2], ['mossoak', -18, 33, 1.05], ['hazel', -12, -31, 1.3], ['hazel', 27, -19, 1.2], ['ivystone', 26.4, 5, 0.8], ['ivystone', -26.4, -5, 0.85], ['ivystone', 11, 25.6, 0.7], ['ivystone', -11.5, -25.6, 0.7]],
  places: [
    ...covers(),
    ...ring('gotik-kemer', HUB, WALLED.r, [11, 34, 146, 169, 191, 326, 349], { s: 1.25, tint: WARM }),
    ...ring('yikik-duvar', HUB, WALLED.r, [56, 124, 214, 304], { s: [1.5, 1.7, 1.4], tint: COOL }), ...ring('yikik-duvar', HUB, WALLED.r, [79, 101, 236], { s: [1.4, 1.15, 1.3], tint: WARM }),
    ...ring('raf', HUB, WALLED.r - 1.3, [50.5, 57.5, 119, 126, 208, 215, 300, 307], { s: 1.25 }),
    ...ring('kitaplar', HUB, WALLED.r - 2.2, [47, 61, 116, 205, 297, 311, 83], { s: 1.15 }, 24),
    ['dev-kitap', 25.4, -13.6, -58, { s: 1.15 }], ['dev-kitap', -26.2, 12.2, 118, { s: 1 }], ['okuma-kuyusu', -29.4, -4, 90, { s: 1.1 }],
    ...ring('fener', HUB, COURT.stone + 0.5, [23, 67, 112, 158, 203, 247, 292, 337], { s: 1.45 }),
    ...ring('cam-fener', HUB, COURT.stone + 0.7, [4, 184], { s: 1.2 }),
    ['dev-govde', GIANT.x, GIANT.z, 0, { y: GIANT.y - 4, held: true }],
    ['uzak-kule-1', 118, -96, 220, { y: 6, held: true, tint: COOL }], ['uzak-kule-3', 96, 118, 200, { y: 4, held: true, tint: COOL }], ['uzak-kule-2', -130, 60, 70, { y: 8, held: true, tint: COOL }], ['uzak-kule-1', -118, 150, 40, { y: 2, held: true, tint: COOL }],
  ],
};
