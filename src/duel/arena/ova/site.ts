/** Başak Ovası'nın yerleşimi: ulu ağaç, kıyıdaki çit ve arabalar, uzakta ışıkları yanan köy ve dönen değirmen. */
import type { Place, SiteData } from '../../../world/settlements/types';
import { MILL, TREE, VILLAGE } from './ground';

const { x: X, z: Z } = VILLAGE;
const homes: Place[] = [['koy2/ev', X - 4, Z + 6, 200], ['koy2/kucuk', X + 13, Z + 11, 150, { tones: ['#e2ead0', '#6f8fe0'] }], ['koy2/ev', X + 24, Z - 4, 120], ['koy2/kucuk', X - 19, Z + 1, 230], ['koy2/atolye', X + 6, Z - 13, 180], ['koy3/koy-ev', X - 26, Z - 14, 215], ['koy2/kucuk', X + 33, Z + 13, 100], ['koy3/dis-can', X + 14, Z - 26, 190]];

export const OVA_SITE: SiteData = {
  id: 'basak-ovasi', region: 'goldenfield', set: 'koy', centre: [0, 0], radius: 56, wear: 0,
  blooms: [[MILL.x + 7, MILL.z + 9, 4], [TREE.x - 7, TREE.z - 7, 4.5], [47, -6, 4], [-48, 8, 4]],
  trees: [['oak', TREE.x, TREE.z, 2.3], ['poplar', -60, 34, 1], ['poplar', -64, 41, 1.15], ['poplar', -67, 49, 0.95], ['cypress', X - 34, Z + 16, 1.1], ['poplar', X + 44, Z + 2, 1.2], ['poplar', X + 47, Z - 8, 1.1], ['oak', X - 10, Z + 26, 1], ['bush', MILL.x + 5.6, MILL.z + 4.4, 0.8], ['bush', MILL.x - 5.8, MILL.z + 3, 1]],
  places: [
    ['saman-arabasi', 46.5, -17, 62], ['saman-arabasi', -48, 21, 205], ['sandik', MILL.x + 5.4, MILL.z - 2.2, 20], ['fici', MILL.x + 4.9, MILL.z + 1.2],
    ['fener', 4.6, -46.5, 15], ['fener', -4.6, 46.5, 195], ['fener', MILL.x + 5.2, MILL.z + 5.6, 40],
    ...homes, ['koy2/degirmen', 128, -92, [0, 0], { s: 1.15 }],
  ],
  runs: [
    { part: 'cit', step: 3, path: [[45, -44], [52, -30], [54, -14]], skip: [4, 8] }, { part: 'cit', step: 3, path: [[-46, 42], [-53, 30], [-54, 16]], skip: [3, 7] },
    { part: 'duvar', step: 3, path: [[-52, -22], [-49, -38], [-38, -50], [-22, -53]], swap: { 2: 'duvar-yikik', 6: 'duvar-yikik', 11: 'duvar-yikik' }, skip: [8] },
  ],
};
