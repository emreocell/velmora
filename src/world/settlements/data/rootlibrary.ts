/** Kök Kütüphane: kara gölün adasında köklerin sardığı yıkık okuma sarayı; ortası açık, çevresi raflı kemerler. */
import { ANCHORS } from '../../layout';
import type { Place, PlaceMore, SiteData } from '../types';
import { drawn } from './moved';
import { pavedPath, pavedRound } from './paving';
import { ring } from './ring';
import { from, onto } from './terrace';

export const ISLE = 47, HALL: readonly [number, number] = [-480, -628];
const LAKE_BED = 36, FACING = 45;
/** Kıyı okuma odalarının ölçüleri. */
const ARCH = { wide: 5.1, tall: 7.45 };
const SLAB = { wide: 5.5, deep: 2.96, high: 0.5 }, SHELF = 3.25;
const RISE = 3.64, RUN = 6.5;

type Spot = readonly [number, number];
const local = (x: number, z: number): Spot => from(HALL, FACING, x, z);
const BINDERY = [local(-5, 18), local(-12, 17.8), local(-20, 17), local(-25, 9), [-500, -606]] as const;
const KITCHEN = [local(0, -8), local(0.7, -15), local(0.8, -23), [-500, -640]] as const;
/** Halk arazi kotunda durur. Duraktaki taşın yalnız üst yüzü topraktan çıkar. */
const STOP_RADIUS = 3, LIP = 0.03;
const stops = ANCHORS.filter((a) => a.region === 'rootlibrary' && a.use === 'npc' && !a.lift)
  .map((a) => drawn(a.region, [a.x, 0, a.z]));
const flagstones = (tiles: Place[]): Place[] => tiles.map(([, x, z, facing, more]) => {
  const atStop = stops.some(([u, , v]) => Math.hypot(u - x, v - z) < STOP_RADIUS);
  return ['avlu-tasi', x, z, facing, atStop ? { ...more, y: ISLE - SLAB.high + LIP } : more];
});
const light = (u: number, v: number, up = 0, turn = 0): Place => ['fener', u, v, turn, { up }];
const books = (u: number, v: number, turn: number, up = 0, s = 1): Place => ['kitaplar', u, v, turn, { up, s }];

/** Kat: kemerlerin taşıdığı taş döşeme; altı raflı bir okuma odası. */
function gallery(at: Spot, facing: number, ground: number, lift: number, wide: number, deep: number, top: readonly Place[] = [], under: readonly Place[] = []): Place[] {
  const arch: PlaceMore = { s: [wide / ARCH.wide - 0.02, (lift - 0.42) / ARCH.tall, 1] }, side: PlaceMore = { s: [deep / ARCH.wide - 0.04, (lift - 0.42) / ARCH.tall, 1] }, shelf = Math.min(1.5, (lift - 0.7) / SHELF);
  return [
    ...onto(at, facing, ground - 0.06, [
      ['gotik-kemer', 0, deep / 2 - 0.45, 0, arch], ['gotik-kemer', 0, 0.45 - deep / 2, 0, arch], ['gotik-kemer', wide / 2 - 0.5, 0, 90, side], ['gotik-kemer', 0.5 - wide / 2, 0, 90, side],
      ['raf', 0, 0.9 - deep / 2, 0, { s: shelf }], light(wide * 0.2, deep * 0.1), books(-wide * 0.18, deep * 0.16, 30), ...under,
    ]),
    ...onto(at, facing, ground + lift, [['sahanlik', 0, 0, 0, { up: -SLAB.high, s: [wide / SLAB.wide, 1, deep / SLAB.deep] }], ...top]),
  ];
}
/** Kökten merdiven: `foot` dibi, `facing` inişin baktığı yön. */
const rootStairs = (foot: Spot, facing: number, low: number, high: number, flights: number, wide = 1.3): Place[] => Array.from({ length: flights }, (_, i): Place[] => {
  const rise = (high - low) / flights, y = low + rise * i, at = from(foot, facing, 0, -(RUN * (i + 0.5)));
  return [['kok-merdiven', ...at, facing, { y: y - 0.02, held: true, s: [wide, rise / RISE, 1] }], ...(i ? [['sahanlik', ...at, facing, { y: low - 0.4, held: true, s: [0.5, (y - low + 0.4) / SLAB.high, 1.9] }] as Place] : [])];
}).flat();
/** Yazı masası: sandıktan masa, üstünde kitap ve fener. */
const desk = (x: number, z: number, facing: number): Place[] => onto([x, z], facing, ISLE - 0.04, [['koy/sandik', 0, 0, 0, { s: [1.9, 1.2, 1.1] }], books(-0.35, 0.05, 20, 0.86, 0.7), light(0.65, -0.1, 0.86), ['koy/sandik', 0, 1.35, 0, { s: [1.1, 0.6, 0.5] }]]);

export const ROOTLIBRARY: readonly SiteData[] = [
  {
    id: 'kok-kutuphane', region: 'rootlibrary', set: 'bolge/rootlibrary', centre: [-480, -622], radius: 46, wear: 0.42, trample: 0.2,
    paths: [
      [3.4, [-446, -590], [-456, -600], [-468, -614], [-475, -622]], [2.2, [-476, -634], [-480, -642]],
      [2.2, ...BINDERY], [2, ...KITCHEN], [2.2, [-474, -626], local(8, 16.8), local(19, 17), [-454, -634]],
    ],
    open: [[-480, -628, 8], [-456, -600, 3], [-480, -642, 3], [-452, -648, 2.4]], arena: [[-480, -628, 7]],
    blooms: [
      ...[[-8, 32], [-6, 39], [-5, 26], [4.5, 22], [4, 31], [4, 38], [-10, 14], [-9, 4], [11, 4], [12, 13], [-19, 24]].map(
        ([u, v]): [number, number, number] => [...local(u!, v!), 3.2]),
      [-460, -616, 3], [-484, -600, 4], [-464, -646, 5], [-492, -648, 4], [-448, -616, 5], [-470, -590, 5], [-520, -630, 5], [-510, -600, 4], [-484, -656, 4],
    ],
    trees: [['hazel', -443, -625, 0.8], ['hazel', -516, -606, 0.8], ['ivystone', -462, -592, 0.8], ['ivystone', -440, -606, 0.7], ['mossoak', -482, -590, 0.75], ['hazel', -522, -640, 0.8], ['ivystone', -466, -652, 0.6], ['hazel', -474, -588, 0.7], ['ivystone', -496, -654, 0.7], ['mossoak', -440, -640, 0.7]],
    places: [
      ...onto(HALL, FACING, ISLE, [
        ['dev-kitap', 3.6, 21.4, -24], ['cam-fener', 2, 21, -8, { s: 0.77 }], books(3.9, 22.4, 12),
        ['dev-kitap', -6.6, 34.2, 34, { s: 1.16 }], ['cam-fener', -5.5, 35.7, 10], books(-7.5, 35.8, 8),
        ['cam-fener', -9, 15.4, 30, { s: 0.84 }], ['dev-kitap', -18.8, 25.2, 64],
        ['kok-gecit', 0, 0, 0, { up: -1.6 }], ['saray', 0, 0, 0, { up: -0.4 }], ['dev-govde', 0, 0, 0, { up: -5.2 }],
        ['cam-fener', -9.3, -9.7], ['cam-fener', 11, 2.3], ['cam-fener', -15, -13, 0, { s: 0.65, up: 6 }],
      ]),
      // Kuytudaki kalıntılar göl tabanına oturur.
      ...onto(HALL, FACING, LAKE_BED, [
        ['uzak-kule-1', -57, -68, 14, { s: 1.34 }], ['uzak-kule-2', -37, -75, 20, { s: 1.12 }],
        ['uzak-kule-3', -79, -51, 0, { s: 1.07 }], ['uzak-kule-1', -91, -41, -30, { s: 0.76 }],
        ['uzak-kule-1', 61, -81, 32, { s: 1.29 }],
        ['uzak-kule-2', 77, -56, 116, { s: 1.45 }], ['uzak-kule-1', 90, -28, 15, { s: 0.88 }],
      ]),
      ...flagstones([
        ...pavedRound(HALL, ISLE, 4, 0.45), ...pavedPath([[-445, -589], [-456, -600], [-465, -611], [-470, -617]], ISLE, 4.4),
        ...pavedPath(BINDERY, ISLE, 2.8), ...pavedPath(KITCHEN, ISLE, 2.6),
      ]),
      ...gallery([-511, -616], 100, ISLE, 5, 8, 6, [books(-2.6, -1.6, 40), light(2.8, -2), ['raf', -0.4, -2.4, 0, { s: 0.85 }], ['koy/merdiven-3', 2.6, 1.1, 262, { s: [1.2, 1, 1] }]]),
      ...gallery([-502.6, -601.4], 140, ISLE, 4.2, 7, 5, [['yikik-duvar', 0, -2, 0, { s: [1, 0.8, 1] }]]), ...desk(-498.6, -610, 10), books(-503.6, -607.4, 60, 0, 1.3),
      ['bolge/ashcrown/ocak', -500.6, -637.6, 30, { s: 0.8 }], ['koy/fici', -502.8, -636.6], ['koy/fici', -503.8, -637.6, 0, { s: 0.8 }], ['koy/sandik', -496.6, -641.4, 50], ['koy/sandik', -502.6, -635.6, 10, { s: [1.3, 0.6, 0.7] }],
      ['bolge/mirrorcove/tekne-2', -434.4, -588.6, 60, { y: 43.2, held: true, tint: '#c9b89a' }], light(-438.4, -594.6),
    ],
  },
  {
    id: 'kutuphane-kapisi', region: 'rootlibrary', set: 'bolge/rootlibrary', centre: [-414, -562], radius: 34, wear: 0.5,
    open: [[-396, -534, 3], [-390, -541, 3]], blooms: [[-384, -530, 4], [-400, -528, 3]], trees: [['ivystone', -382, -546, 0.8], ['hazel', -384, -536, 0.8], ['ivystone', -404, -532, 0.7]],
    places: [
      ['gotik-kemer', -398, -545.6, 47, { s: [1.9, 1.7, 1.8] }], ['yikik-duvar', -392.4, -551.6, 47, { s: 1.3 }], ['yikik-duvar', -403.6, -539.6, 227, { s: 1.3 }], ['govde', -386, -556, 10, { s: 0.7 }],
      // Geçidin iki yanında fenerler ve yarım kemerler.
      ...[0.18, 0.42, 0.66, 0.9].flatMap((t): Place[] => [-1, 1].map((side): Place => ['fener', -392 - 56 * t - 2.05 * side, -540 - 52 * t + 2.2 * side, 47, { s: 1.15 }])),
      ['yikik-duvar', -408.8, -559.2, 133, { s: [0.9, 0.7, 0.8] }], ['yikik-duvar', -424.2, -566.2, 313, { s: [0.9, 0.6, 0.8] }], ['yikik-duvar', -434.6, -583.4, 133, { s: [0.9, 0.6, 0.8] }],
      ['raf', -401.4, -536.4, 50, { s: 1.1 }], ['kitaplar', -399, -535, 60], ['kitaplar', -394.6, -531, 20, { s: 1.3 }], ['koy/sandik', -391.6, -533.6, 40],
    ],
  },
  {
    id: 'bati-raflari', region: 'rootlibrary', set: 'bolge/rootlibrary', centre: [-604, -596], radius: 18, wear: 0.4,
    open: [[-604, -596, 3.4], [-612, -604, 2.6]], blooms: [[-598, -604, 3], [-610, -588, 3]], trees: [['hazel', -616, -590, 0.7], ['ivystone', -596, -608, 0.6]],
    places: [
      ...gallery([-600.6, -586.6], 170, 62, 5, 7.4, 5.4, [books(1.6, -1.2, 40), light(-2.6, 1.6)]), ...rootStairs(from([-591.7, -589], 88, 0, RUN), 88, 62, 67, 2, 1.2),
      ['gotik-kemer', -598, -606, 330, { s: 1.15 }], ['raf', -598.4, -606.6, 330, { s: 1.35 }], ['gotik-kemer', -593, -602.6, 310, { s: 1.15 }], ['kitaplar', -601.4, -603, 20], ['fener', -595.6, -602, 0], ['fener', -608, -599, 0], ['kitaplar', -607.6, -600.6, 70], ['yikik-duvar', -614.4, -596, 90],
    ],
  },
  {
    id: 'kuzey-raflari', region: 'rootlibrary', set: 'bolge/rootlibrary', centre: [-450, -752], radius: 18, wear: 0.4,
    open: [[-450, -752, 3.6]], blooms: [[-442, -746, 3], [-458, -756, 3]], trees: [['hazel', -440, -754, 0.7], ['ivystone', -461, -748, 0.6]],
    places: [
      ...ring('gotik-kemer', [-450, -751], 10.5, [189, 235, 265, 295, 325], { s: 1.05 }), ...ring('raf', [-450, -751], 10.9, [235, 265, 295], { s: 1.25 }), ...ring('fener', [-450, -751], 9, [220, 280]),
      ['okuma-kuyusu', -443.4, -743.6, 0], ['kitaplar', -446.6, -745.6, 30, { s: 1.2 }], ['kitaplar', -454.6, -755.4, 0], ['yikik-duvar', -459, -743.4, 140], ['fener', -453.4, -741.4, 0], ['fener', -446.6, -740.6, 0],
    ],
  },
];
