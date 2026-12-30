/** Eski Gözlemevi: yarık kubbe, altında dönen gök aleti, kubbenin omzuna dolanan taş merdiven. */
import type { Place, SiteData } from '../types';
import { pavedPath } from './paving';
import { ring } from './ring';
import { block, from, onto } from './terrace';

const HILL = 90, HUB = [0, 0] as const, DOME = 2.05, FLOOR = 0.56 * DOME;
/** Kubbenin taş döşemesi: bir basamak yüksek. */
const PAVE = HILL + 0.36;
const STONE = ['#e6ded0', '#d8d4cc', '#efe4cf'] as const, WARM = '#e8dfd0';
/** Merdiven: kol sayısı, ilk kolun açısı, kolların dizildiği çember, omuz yüksekliği. */
const STAIR = { flights: 4, start: 122, turn: 23, r: 19.4, run: 7.6, rise: 3.74, wide: 1.02 }, SHOULDER = 14, LANDING = 218.7;

const polar = (deg: number, r: number): [number, number] => [Math.cos((deg * Math.PI) / 180) * r, Math.sin((deg * Math.PI) / 180) * r];
/** Üst üste taş kemerler: merdiveni taşır, altından geçilir. */
function arcade(at: readonly [number, number], facing: number, base: number, top: number, wide: number, deep: number): Place[] {
  const tiers = Math.max(1, Math.round((top - base) / 5.4)), high = (top - base) / tiers;
  return Array.from({ length: tiers }, (_, i): Place => ['bolge/mirrorcove/gecit', ...at, facing, { y: base + high * i - (i ? 0.02 : 0.2), held: true, s: [wide / 6, (high + (i ? 0.02 : 0.2)) / 4.27, deep / 1.7], tint: WARM }]);
}
/** Kubbenin batısından dolanıp omuzdaki sahanlığa çıkan kollar; altları örülü. */
function windingStair(): Place[] {
  const step = SHOULDER / STAIR.flights;
  return [
    ...Array.from({ length: STAIR.flights }, (_, i): Place[] => {
      const deg = STAIR.start + STAIR.turn * i, at = polar(deg, STAIR.r), facing = 180 - deg, low = HILL + step * i, corner = polar(deg + STAIR.turn / 2, STAIR.r + 0.5);
      return [
        ['merdiven', ...at, facing, { y: low - 0.22 * (step / STAIR.rise), held: true, s: [STAIR.wide, step / STAIR.rise, 1], tint: WARM }],
        ...(i ? arcade(at, facing + 90, HILL, low, STAIR.run + 0.6, 4.3) : []),
        ...block(corner, facing - STAIR.turn / 2, HILL, low + step - 0.03, 5, 2.7, WARM),
        ['bolge/mirrorcove/salkim', ...polar(deg + STAIR.turn / 2, STAIR.r + 3.2), 90 - deg - STAIR.turn / 2, { y: low + step - 2.3, held: true, s: 1.25 }],
      ];
    }).flat(),
    ...arcade(polar(LANDING, 18.8), 90 - LANDING, HILL, HILL + SHOULDER - 0.04, 8.4, 4.6),
    ['bolge/rootlibrary/sahanlik', ...polar(LANDING, 16.1), 90 - LANDING, { y: HILL + SHOULDER - 0.5, held: true, s: [1.5, 1, 2.6], tint: STONE[0] }],
    ...onto(polar(LANDING, 18.6), 90 - LANDING, HILL + SHOULDER, [['bolge/mirrorcove/korkuluk', 0, 2.1, 0], ['bolge/rootlibrary/fener', -3.2, 1.4], ['bolge/rootlibrary/kitaplar', 2.6, 1, 30], ['koy/sandik', 1.4, 1.3, 10, { s: 0.8 }]]),
  ];
}
/** Gökbilimcinin çalışma köşesi: sandıktan masa, defterler, fener. */
const study = (x: number, z: number, facing: number): Place[] => onto([x, z], facing, PAVE - 0.02, [['koy/sandik', 0, 0, 0, { s: [2, 1.2, 1.1] }], ['bolge/rootlibrary/kitaplar', -0.4, 0, 25, { up: 0.86, s: 0.7 }], ['bolge/rootlibrary/fener', 0.75, -0.1, 0, { up: 0.86, s: 0.7 }], ['koy/sandik', 0.2, 1.4, 5, { s: [1, 0.55, 0.5] }], ['bolge/rootlibrary/kitaplar', 1.9, 0.4, 70, { s: 1.1 }]]);

export const OBSERVATORY: readonly SiteData[] = [{
  id: 'eski-gozlemevi', region: 'observatory', set: 'bolge/observatory', centre: HUB, radius: 46, wear: 0.4, trample: 0.12,
  paths: [[3.4, [20, 40], [9, 26], [2, 13]], [3.4, [-20, 40], [-7, 26], [-2, 13]], [3, [20, -40], [8, -27], [3, -14]], [3, [-20, -40], [-8, -27], [-3, -14]], [2.2, [-10, 24], [-14, 20]], [2, [-24, 16], [-44, 14]], [2.2, [9, 28], [12, 36]]],
  open: [[0, 0, 15.6, 1], [12, 36, 3.4], [-44, 14, 3]],
  blooms: [[24, 6, 7], [-30, 4, 6], [-27, 26, 6], [28, 26, 6], [26, -20, 7], [-26, -22, 6], [0, 34, 5], [0, -32, 6], [36, -4, 6]],
  trees: [['cypress', -30, 32, 0.9], ['cypressSlim', -35, 27, 0.9], ['cypress', 33, 30, 0.95], ['cypressSlim', 38, 25, 0.8], ['cypress', 32, -26, 1], ['cypressSlim', 36, -20, 0.9], ['cypress', -31, -27, 0.95], ['cypressSlim', -27, -32, 0.9], ['cypressSlim', 40, 4, 0.9], ['ivystone', 27, -8, 0.8], ['ivystone', -30, -12, 0.7], ['bush', 24, 28, 0.8], ['bush', -22, 33, 0.8], ['olive', 33, 10, 0.8]],
  places: [
    ['tas-cember', ...HUB, 0, { y: HILL - 0.38, held: true, s: [2.32, 1.12, 2.32], tint: STONE[1] }],
    ['yarik-kubbe', ...HUB, 0, { y: PAVE - FLOOR, held: true, s: DOME }],
    ['gok-aleti', ...HUB, 20, { y: PAVE - 0.02, held: true, s: 2.3 }],
    ...windingStair(),
    // Kubbenin içi: çalışma köşeleri ve sütun aralarında raflar.
    ...study(9.4, 2.4, 250), ...study(-7.6, 5.4, 110), ...ring('bolge/rootlibrary/raf', HUB, 10.4, [250, 290, 324], { y: PAVE - 0.02, held: true, s: 1.35 }), ...ring('bolge/rootlibrary/kitaplar', HUB, 8.9, [243, 282, 316], { y: PAVE, held: true, s: 1.1 }), ...ring('bolge/rootlibrary/fener', HUB, 9.4, [262, 305, 335, 200], { y: PAVE - 0.02, held: true }),
    // Döşeli yollar kubbenin ağzında birleşir.
    ...pavedPath([[20, 40], [9, 26], [2.6, 16.6]], HILL, 4, STONE), ...pavedPath([[-20, 40], [-7, 26], [-1.6, 16.6]], HILL, 4, STONE), ...pavedPath([[20, -40], [8, -27], [3.4, -17]], HILL, 3.4, STONE), ...pavedPath([[-20, -40], [-8, -27], [-3.4, -17]], HILL, 3.4, STONE),
    ['koy/fener', 13.6, 26.8, 220], ['koy/fener', -12.4, 27.6, 140], ['koy/fener', 24.6, 38, 220], ['koy/fener', -24.6, 38, 140], ['koy/fener', 12.4, -27.6, 320], ['koy/fener', -12.4, -27.6, 40],
    // Tepeyi saran yıkık kemer dizisi: bir zamanlar bütün bir çemberdi.
    ...ring('koy/harabe-kemer', HUB, 40, [152, 163, 174, 192, 203, 338, 349, 0], { s: [1.5, 1.7, 1.6], tint: WARM }), ...ring('koy/duvar-yikik', HUB, 40, [141, 214, 327, 11], { s: [2, 1.9, 1.7], tint: WARM }), ...ring('bolge/rootlibrary/yikik-duvar', HUB, 39, [134, 222, 316, 20], { s: 1.1, tint: WARM }),
    ...ring('koy/duvar', HUB, 38.4, [166, 184, 198, 343, 355], { s: [0.7, 0.6, 1.2], tint: WARM }, 25),
    // Bakış yeri: oturak, defter, unutulmuş sepet.
    ['koy/sandik', -42.6, 10.6, 80, { s: [1.7, 0.5, 0.7] }], ['bolge/rootlibrary/kitaplar', -42.4, 17, 200], ['koy/fener', -40.6, 18.6, 230], ...pavedPath([[-23.4, 16.4], [-40, 14.4]], HILL, 2.6, STONE),
    // Kubbeden düşmüş kaburga taşları.
    ['bolge/ashcrown/muhur-1', ...from([0, 0], 28, 1, 23), 60, { s: 0.9, tint: WARM, pitch: -24, up: -0.1 }], ['koy/duvar', 19.4, 8.6, 70, { s: [0.8, 0.8, 1.6], tint: WARM, roll: 9 }], ['koy/duvar', 18.8, -6.4, 120, { s: [0.6, 0.7, 1.5], tint: WARM, roll: -8 }],
    ['koy/fici', 17.2, 11.4], ['koy/fici', 18.2, 12.4, 0, { s: 0.8 }], ['koy/sandik', 16.8, 13.2, 40],
  ],
}];
