/** Gök Adaları'nın yerleşimi: iki adada doğal kemer ve çanlar, bulutun içinden yükselen uzak kaya dişleri. */
import type { Place, SiteData } from '../../../world/settlements/types';
import { ARCHES } from './field';

const WARM = '#f2e2c4', COOL = '#c8c4d4';
const degrees = (yaw: number): number => (yaw * 180) / Math.PI;
/** Bulutun altından çıkan dişler: açı (derece), uzaklık, ölçek, dip yüksekliği (m). */
const TEETH = [[18, 150, 4.2, -26], [52, 235, 6.4, -40], [96, 176, 4.8, -34], [139, 260, 7.5, -44], [171, 140, 3.4, -24], [207, 215, 5.8, -36], [246, 165, 4.4, -22], [288, 250, 7, -42], [322, 185, 5.2, -36], [349, 300, 8.2, -48]] as const;

export const GOK_SITE: SiteData = {
  id: 'gok-adalari', region: 'windteeth', set: 'bolge/windteeth', centre: [0, 0], radius: 40, wear: 0,
  trees: [['mossoak', 30.6, -11, 0.62], ['mossoak', -30.6, 11, 0.62], ['hazel', 6.6, -31.8, 0.75], ['hazel', -6.6, 31.8, 0.75]],
  places: [
    ...ARCHES.flatMap(({ x, y, z, yaw, s }): Place[] => [['dogal-kemer', x, z, degrees(yaw), { s, y: y - 0.25, held: true, tint: WARM }], ['can-2', x, z, degrees(yaw), { s: 0.52, y: y + 7.6 * s, held: true }]]),
    ...TEETH.map(([a, r, s, y], i): Place => [i % 2 ? 'dis-2' : 'dis-1', Math.cos((a * Math.PI) / 180) * r, Math.sin((a * Math.PI) / 180) * r, a * 3, { s, y, held: true, tint: i % 3 ? COOL : WARM }]),
  ],
};
