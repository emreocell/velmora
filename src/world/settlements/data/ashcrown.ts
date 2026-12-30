/** Kül Tacı: bazalt hilalin kucağında Korgöz kampı, ateşin başında örs; kraterde kırık mühür. */
import type { Place, SiteData } from '../types';
import { from } from './terrace';

type Spot = readonly [x: number, z: number];
const HEARTH: Spot = [118, -640], CRATER: Spot = [0, -960], FLOOR = 214;

/** Bazalt öbeği: yüksek sütun, dibinde kırık boylar. */
const columns = (x: number, z: number, s: number, tall: number, turn: number): Place[] => [
  ['bazalt-2', x, z, turn, { s: [s, tall, s] }], ['bazalt-2', ...from([x, z], turn, 4.2 * s, 1.2 * s), turn + 120, { s: [s * 0.8, tall * 0.55, s * 0.8] }], ['bazalt-1', ...from([x, z], turn, -3.6 * s, 2.6 * s), turn + 60, { s: [s, s * 1.2, s] }],
];
const crescent = (centre: Spot, r: number, arc: readonly (readonly [deg: number, s: number, tall: number])[]): Place[] => arc.flatMap(([deg, s, tall], i) => { const a = (deg * Math.PI) / 180; return columns(centre[0] + Math.cos(a) * (r + (i % 3) * 1.6), centre[1] + Math.sin(a) * (r + (i % 3) * 1.6), s, tall, 90 - deg); });

/** Dik duran mühür çemberinin parçaları: açı tepeden ölçülür, boşluklar kırıktır. */
const SEAL: { at: Spot; s: number; r: number; hub: number; tilt: number } = { at: [0, -1040], s: 7.4, r: 34, hub: FLOOR + 25, tilt: -7 };
const sealArc = (part: string, deg: number, out = 0, slip = 0): Place => {
  const a = (deg * Math.PI) / 180, r = SEAL.r + out, high = Math.cos(a) * r;
  return [part, SEAL.at[0] - Math.sin(a) * r, SEAL.at[1] + high * Math.tan((SEAL.tilt * Math.PI) / 180), 0, { y: SEAL.hub + high, held: true, s: SEAL.s, roll: deg + slip, pitch: SEAL.tilt }];
};
/** Yere düşmüş mühür parçası: yarısı küle gömülü, yana yatık. */
const shard = (kind: 1 | 2 | 3, deg: number, r: number, s: number, turn: number, roll: number, sunk: number): Place => { const a = (deg * Math.PI) / 180; return [`muhur-${kind}`, CRATER[0] + Math.cos(a) * r, CRATER[1] + Math.sin(a) * r, turn, { y: FLOOR - sunk, held: true, s, roll, pitch: -14 }]; };

export const ASHCROWN: readonly SiteData[] = [
  {
    id: 'korgoz-kampi', region: 'ashcrown', set: 'bolge/ashcrown', centre: [118, -636], radius: 32, wear: 0.25, trample: 0.7,
    paths: [[2.2, [114, -636], [108, -632], [103, -634]], [2.4, [118, -642], [126, -648]], [2, [130, -641], [142, -626]]],
    open: [[114, -638, 4], [126, -647, 3], [121.5, -644.5, 2.4], [142, -624, 3]],
    places: [
      // Ocak başı: bütün kamp buraya bakar.
      ['ocak', 112.4, -643.4, 20, { s: 1.35 }], ['koy/sandik', 108.8, -642.6, 80, { s: [1.7, 0.5, 0.7] }], ['koy/sandik', 111.6, -647, 170, { s: [1.7, 0.5, 0.7] }], ['koy/fici', 109.4, -645.6, 0, { s: 0.7 }], ['koy/fener', 117.6, -646.6, 200],
      // Demirci: örs, ikinci ocak, sundurmalı çadır, alet sandıkları.
      ['cadir-2', 128.4, -655, [124, -644], { s: 1.7 }], ['ors', 129.4, -648.4, 210, { s: 1.35 }], ['ocak', 122.6, -651.8, 60, { s: 1.6 }], ['koy/fici', 133.6, -650.8, 0, { s: 1.1 }], ['koy/fici', 132.6, -652, 40], ['koy/sandik', 134.6, -648.4, 70, { s: 1.2 }], ['koy/sandik', 119.8, -654.4, 20, { s: 1.1 }],
      ['muhur-1', 121.6, -656.4, 25, { s: 1.2, up: 0, pitch: -16 }], ['koy/fener', 134.4, -645, 260],
      // Çadırlar: her birinin önünde bir şey bırakılmış.
      ['cadir-1', 101.8, -634.6, [112, -640], { s: 1.55, with: [['koy/sandik', 2.6, 5, 30], ['koy/fici', -3, 4.8]] }], ['cadir-1', 101.2, -645.8, [112, -643], { s: 1.4, tint: '#d8b8a8', with: [['koy/fici', 2.8, 4.6], ['bolge/rootlibrary/kitaplar', -1.8, 5, 30]] }], ['cadir-1', 97, -622.6, [108, -629], { s: 1.3, tint: '#c8c0d0', with: [['koy/sandik', 4.6, 1.4, 15], ['koy/sandik', 4.6, 1.4, 40, { up: 0.86, s: 0.7 }]] }],
      ['cadir-2', 125.6, -628.4, [117, -637], { s: 1.5, with: [['koy/fici', 3.4, 5], ['koy/sandik', -3.4, 4.6, 60]] }], ['cadir-1', 134.4, -632.2, [124, -640], { s: 1.3, tint: '#e0c0a0', with: [['koy/fici', 2.6, 4.4, 0, { s: 0.85 }]] }],
      ['koy/camasir', 107.6, -652.4, 25], ['bolge/mirrorcove/ag', 116.6, -626, 200], ['koy/fener', 107.6, -636.2, 130], ['koy/fener', 121.6, -633.4, 330], ['koy/saman-arabasi', 90, -615.4, 150], ['koy/fener', 108, -614.4, 220],
      // Kayalar durağı: güney vadisine bakan taş oturak.
      ['bazalt-1', 148, -619.6, 40, { s: 1.3 }], ['bazalt-1', 138.4, -620.4, 200, { s: 1.1 }], ['koy/sandik', 144.8, -626.4, 60, { s: [1.4, 0.5, 0.6] }], ['koy/fener', 139.6, -625, 60],
      ...crescent(HEARTH, 25, [[196, 1.3, 1.1], [214, 1.5, 1.5], [234, 1.4, 1.25], [252, 1.7, 2], [270, 1.5, 1.6], [288, 1.8, 2.3], [306, 1.5, 1.7], [324, 1.6, 1.9], [340, 1.2, 1.1]]),
      ...columns(120.6, -612, 1.1, 0.75, 30), ...columns(131, -616.4, 1.2, 1, 80), ...columns(90.6, -628, 1.1, 0.9, 10),
    ],
  },
  {
    id: 'sicak-pinar', region: 'ashcrown', set: 'bolge/ashcrown', centre: [82, -600], radius: 14, wear: 0.2, trample: 0.3,
    open: [[84, -604, 2.6]],
    places: [['koy/camasir', 88.4, -597.4, 40], ['koy/fici', 86.8, -600.4], ['koy/sandik', 85.4, -599.6, 20, { s: [1.4, 0.5, 0.6] }], ...columns(94.6, -594.6, 1, 0.8, 60), ['bazalt-1', 81.6, -597.2, 100, { s: 0.9 }], ['koy/fener', 88.4, -608.6, 120]],
  },
  {
    id: 'kul-sirti', region: 'ashcrown', set: 'bolge/ashcrown', centre: [206, -694], radius: 40, wear: 0.1,
    open: [[196, -664, 2.6], [214, -722, 2.6]],
    places: [...columns(213.4, -669, 1.2, 1.2, 20), ['koy/fener', 190.4, -665.4, 40], ['koy/sandik', 193.4, -667.8, 30, { s: 0.9 }], ...columns(219.6, -726.6, 1.4, 1.5, 70), ['muhur-1', 209, -725.6, 150, { s: 1.6, up: -0.5, roll: 14, pitch: -10 }], ['koy/fener', 217.4, -718.6, 200]],
  },
  {
    id: 'kirik-muhur', region: 'ashcrown', set: 'bolge/ashcrown', centre: [0, -966], radius: 92, wear: 0, arena: [[0, -960, 56]],
    places: [
      // Karşı duvara yaslanmış dev mühür: eteği küle gömülü, tepesinde iki dişi eksik.
      sealArc('muhur-2', 14), sealArc('muhur-3', 72), sealArc('muhur-3', 116), sealArc('muhur-2', 160), sealArc('muhur-3', 203), sealArc('muhur-1', 247), sealArc('muhur-3', 286), sealArc('muhur-1', 38, 7, 16), sealArc('muhur-1', 332, 5, -14),
      ...columns(-33, -1036, 3, 2.3, 20), ...columns(34, -1037, 3, 2.7, 200), ...columns(-19, -1048, 2.4, 1.2, 80), ...columns(20, -1047, 2.6, 1.4, 130),
      shard(2, 246, 64, 6.4, 30, 38, 4), shard(1, 294, 63, 6, 200, -52, 3.6), shard(3, 204, 68, 5.4, 100, 24, 3.4), shard(1, 172, 66, 5, 60, 70, 2.6), shard(2, 340, 68, 6, 290, -30, 4), shard(1, 12, 64, 4.6, 250, 48, 2.6), shard(3, 134, 70, 4.4, 140, -20, 2.8), shard(1, 42, 68, 5, 230, 36, 3),
      ...crescent(CRATER, 76, [[150, 2, 1.6], [166, 1.7, 1.1], [186, 2.4, 2.2], [198, 1.8, 1.3], [216, 2.6, 2.6], [232, 2, 1.7], [310, 2.2, 1.9], [326, 2.7, 2.8], [344, 1.9, 1.4], [356, 2.4, 2.1], [20, 2, 1.5], [34, 1.6, 1]]),
      // Kraterin kapısı: yolun iki yanında sütun, üstünde mührün düşmüş yayı.
      ...columns(37.2, -893.6, 1.8, 1.9, 60), ...columns(11.8, -893.4, 1.8, 1.8, 240), ['muhur-3', 24.5, -893.5, 0.4, { y: FLOOR + 10.5, held: true, s: [3.95, 2.6, 3.1], roll: 2 }],
    ],
  },
];
