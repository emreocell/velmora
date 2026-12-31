/** Ayaz Boğazı: buza saplanmış gemiler, dalgıç kampı ve geyiğin çevresi buz kaleli meydanı. */
import type { Place, PlaceMore, SiteData } from '../types';
import { ring } from './ring';
import { ropeSpan } from './ropeway';
import { from, onto } from './terrace';

type Spot = readonly [x: number, z: number];
const ICE = 0.75;
/** Oturulan gemi: teknesi buza biraz gömülü, güvertesi durakların tam altında. */
const SHIP: { at: Spot; facing: number; s: number; y: number; deck: number } = { at: [648.6, -499.2], facing: 121, s: 2.75, y: -1.33, deck: 7.68 };
/** Rüzgârın teknenin dibine yığdığı kar. */
const DRIFTS: readonly Place[] = ([[-6.6, -13, 80, 1.5], [-7.4, -4, 96, 1.7], [-6.8, 9, 84, 1.5], [6.4, -14, 270, 1.6], [7.2, -3, 262, 1.8], [6.6, 8, 280, 1.7], [-3.4, 19, 60, 1.3], [2.6, -23.6, 10, 1.4]] as const).map(([u, v, turn, s]): Place => ['buz-1', ...from(SHIP.at, SHIP.facing, u, v), SHIP.facing + turn, { s: [s, 0.62, s * 0.62], up: -0.16 }]);
const aboard = (items: readonly Place[]): Place[] => onto(SHIP.at, SHIP.facing, SHIP.deck, items);
const GANG = { foot: from(SHIP.at, SHIP.facing, -24, 2.4), head: from(SHIP.at, SHIP.facing, -6.6, 2.4) };

const COLD = ['#ffffff', '#dcecff', '#eaf4ff'] as const;
/** Buz kabarması: gövdenin çevresinde irili ufaklı, yatık bloklar. */
const heave = (x: number, z: number, s: number, turn: number, k = 0): Place[] => {
  const more = (size: number, lean: number, high = 1): PlaceMore => ({ s: [size, size * high, size], roll: lean, pitch: lean * 0.6, up: -0.5 * size, tint: COLD[k % 3]! });
  return [['buz-1', x, z, turn, more(s, 6)], ['buz-1', ...from([x, z], turn, 3.6 * s, 1.4 * s), turn + 70, more(s * 0.66, -9, 1.4)], ['buz-2', ...from([x, z], turn, -2.6 * s, 1.8 * s), turn + 130, more(s * 0.5, 11, 0.7)]];
};
/** Buz kale: uzun bloklardan küme. */
const keep = (x: number, z: number, s: number, tall: number, turn: number): Place[] => [
  ['buz-2', x, z, turn, { s: [s * 1.3, tall, s * 1.2], tint: COLD[1] }], ['buz-2', ...from([x, z], turn, 5.4 * s, -1.2 * s), turn + 95, { s: [s, tall * 0.62, s * 1.1], tint: COLD[2] }], ['buz-2', ...from([x, z], turn, -5 * s, 1.4 * s), turn + 200, { s: [s * 1.1, tall * 0.42, s], tint: COLD[0] }], ['buz-1', ...from([x, z], turn, 1.6 * s, 5 * s), turn + 40, { s: s * 1.4, tint: COLD[0] }],
];
/** Yol feneri: kırık direkte asılı ışık, dibinde kar topağı. */
const beacon = (x: number, z: number, facing: number): Place[] => [['koy/fener', x, z, facing, { s: 1.1 }], ['buz-1', x - 0.5, z + 0.4, facing + 30, { s: [0.42, 0.5, 0.4], up: -0.2 }]];

const ARENA: Spot = [785, -560];

const SITES: readonly SiteData[] = [
  {
    id: 'ayaz-inisi', region: 'froststrait', set: 'bolge/froststrait', centre: [620, -406], radius: 24, wear: 0, trample: 0.6,
    open: [[622, -404, 5]],
    places: [
      ['dalgic-kampi', 612.6, -398.6, [622, -406], { s: 1.35 }], ['dalgic-kampi', 627.4, -396.4, [621, -405], { s: 1.2, tint: '#d9c7b4' }],
      ['bolge/ashcrown/ocak', 619.6, -401.6, 20, { s: 0.85 }], ['koy/sandik', 616.6, -403.6, 60, { s: [1.5, 0.5, 0.6] }], ['koy/sandik', 621.6, -398.8, 170, { s: [1.4, 0.5, 0.6] }],
      ['koy/camasir', 607.6, -406.8, 118, { tint: '#ffd9c4' }], ['bolge/mirrorcove/ag', 631.4, -403, 250, { s: 1.1 }],
      ['koy/sandik', 609.4, -394.4, 15], ['koy/sandik', 608.6, -395.9, 40, { s: 0.8 }], ['koy/fici', 610.8, -393.4], ['koy/fici', 630.6, -392.8], ['koy/fici', 631.8, -393.6, 0, { s: 0.85 }], ['koy/sandik', 629.8, -391.4, 80, { s: 1.2 }],
      ['kirik-direk', 604.6, -400.6, 30, { s: 1.15 }], ['bolge/windteeth/serit', 604.6, -400.6, 300, { up: 5.2 }], ['kirik-direk', 634.4, -399, 160, { s: 0.9 }],
      ['bolge/mirrorcove/tekne-1', 634.8, -411.4, 200, { roll: 8, up: 0.1 }], ...beacon(626.6, -412.4, 190), ...beacon(616.4, -414.4, 160),
      ...keep(598.4, -392, 1.1, 1.5, 40), ...heave(639.6, -404.6, 1.1, 20, 1), ...heave(597.4, -402.4, 1.1, 200, 2),
    ],
  },
  {
    id: 'sanna-gemisi', region: 'froststrait', set: 'bolge/froststrait', centre: SHIP.at, radius: 34, wear: 0, trample: 0.5,
    open: [[626, -484, 6]],
    spans: [ropeSpan([GANG.foot[0], ICE + 0.1, GANG.foot[1]], [GANG.head[0], SHIP.deck + 0.12, GANG.head[1]])],
    places: [
      ['gemi-1', ...SHIP.at, SHIP.facing, { y: SHIP.y, held: true, s: SHIP.s }],
      ...DRIFTS,
      // Güverte: ocak başı, çamaşır, fıçılar; burası bir ev.
      ...aboard([
        ['koy/fener', 2.6, -9.4, 200, { up: 0.5, s: 0.9 }], ['koy/fener', -3.6, 9.6, 20, { up: 0.6, s: 0.9 }], ['bolge/ashcrown/ocak', 1.6, 6, 0, { s: 0.75, up: 0.2 }], ['koy/sandik', -0.6, 7.6, 30, { s: [1.5, 0.5, 0.6], up: 0.3 }], ['koy/sandik', 3.6, 7.8, 110, { s: [1.3, 0.5, 0.6], up: 0.3 }],
        ['koy/fici', 4.4, -4.4, 0, { up: 0.05 }], ['koy/fici', 4.7, -5.8, 40, { up: 0.1, s: 0.9 }], ['koy/sandik', -4.4, -5.4, 80, { up: 0.1 }], ['koy/sandik', -4.3, -3.6, 95, { up: 0.04, s: 0.85 }], ['bolge/rootlibrary/kitaplar', -4.4, -5.4, 20, { up: 0.95, s: 0.7 }],
        ['koy/camasir', 0.4, 11.4, 4, { up: 0.9, s: 0.95 }], ['bolge/windteeth/serit', 1.3, 4, 90, { up: 30.4, s: 2 }],
      ]),
      ...beacon(GANG.foot[0] - 3.6, GANG.foot[1] - 1.6, 60), ...beacon(GANG.foot[0] + 1.2, GANG.foot[1] + 3.4, 120),
      ['koy/sandik', GANG.foot[0] + 2.8, GANG.foot[1] + 5.2, 20], ['koy/fici', GANG.foot[0] + 4.4, GANG.foot[1] + 5.4], ['bolge/mirrorcove/tekne-3', 634.6, -520.4, 70, { roll: 10, up: 0.05 }],
      // Buz, teknenin karnına yığılmış.
      ...heave(670.4, -497.4, 1.4, 20), ...heave(674.6, -516.4, 1.7, 100, 1), ...heave(645.6, -515, 1.5, 200, 2), ...heave(631.4, -499.4, 1.2, 280), ...heave(662.6, -519.4, 1.3, 160, 1), ...keep(684, -498.6, 1.2, 1.3, 60),
      ...beacon(632.4, -430, 200), ...beacon(640, -447, 20), ...beacon(653.6, -463.6, 210),
    ],
  },
  {
    id: 'buz-deligi', region: 'froststrait', set: 'bolge/froststrait', centre: [708, -516], radius: 20, wear: 0, trample: 0.4,
    open: [[706, -512, 3]],
    places: [
      ['dalgic-kampi', 713.8, -505.6, [706, -512], { s: 1.25 }], ['koy/fener', 709.8, -509, 200], ['koy/sandik', 703.4, -506.8, 30, { s: [1.4, 0.5, 0.6] }], ['koy/fici', 717, -509], ['koy/sandik', 716.4, -512.4, 60], ['bolge/mirrorcove/ag', 700, -509.6, 60],
      ...ring('buz-1', [706, -516.6], 4.4, [20, 160, 205, 290, 335], { s: [0.5, 0.6, 0.45], up: -0.3 }), ['kirik-direk', 699.4, -518.4, 80, { s: 0.8, roll: 12, up: -0.3 }],
      ...keep(697, -536, 1.2, 1.5, 10), ...beacon(716, -524, 230),
    ],
  },
  {
    id: 'bati-enkazi', region: 'froststrait', set: 'bolge/froststrait', centre: [545, -560], radius: 32, wear: 0,
    places: [
      ['gemi-2', 545, -560, 38, { s: 2.3, y: -2.6, held: true, roll: 13, pitch: -5 }], ['kirik-direk', 567, -546, 200, { s: 1.6, roll: 74, up: -0.1 }], ['koy/sandik', 563, -556.6, 40, { roll: 14, up: -0.1 }], ['koy/fici', 560.8, -552.6, 0, { roll: 90, up: 0.35 }], ['koy/fici', 568.6, -557, 60, { roll: 80, up: 0.3 }],
      ...heave(558.6, -566.4, 1.8, 40), ...heave(535, -545.6, 1.8, 220, 1), ...heave(553.4, -543.4, 1.4, 130, 2), ...heave(533.6, -574.6, 2, 300), ...keep(520, -556, 1.5, 2, 80),
    ],
  },
  {
    id: 'uzak-enkaz', region: 'froststrait', set: 'bolge/froststrait', centre: [905, -500], radius: 32, wear: 0,
    places: [
      ['gemi-1', 905, -500, 250, { s: 2.4, y: -2.4, held: true, roll: -15, pitch: 4 }], ['kirik-direk', 884, -510, 20, { s: 1.8, roll: -58, up: 0.2 }], ['koy/sandik', 887.4, -499, 20, { roll: -12, up: -0.1 }], ['koy/fici', 889.6, -494.6, 0, { roll: 90, up: 0.35 }],
      ...heave(894, -492, 1.8, 40, 1), ...heave(916.6, -491, 1.7, 150), ...heave(896.6, -512.4, 1.6, 260, 2), ...heave(921, -508, 1.8, 330), ...keep(932, -492, 1.6, 2.4, 80),
    ],
  },
  {
    id: 'geyik-meydani', region: 'froststrait', set: 'bolge/froststrait', centre: ARENA, radius: 72, wear: 0,
    open: [[...ARENA, 46]], arena: [[...ARENA, 45]],
    places: [
      ...ring('buz-kemeri', ARENA, 56, [156], { s: 1.5 }), ...ring('buz-kemeri', ARENA, 62, [318], { s: [1.9, 2.1, 1.6] }), ...ring('buz-kemeri', ARENA, 60, [232], { s: [1.4, 1.2, 1.4] }),
      ...([[186, 1.7, 2.6], [206, 1.4, 1.7], [258, 1.6, 2.1], [282, 1.9, 3.1], [344, 1.6, 2.4], [8, 1.3, 1.5], [36, 1.7, 2.2], [66, 1.4, 1.6], [98, 1.8, 2.5], [126, 1.4, 1.8]] as const).flatMap(([deg, s, tall], i): Place[] => { const a = (deg * Math.PI) / 180, r = 61 + (i % 3) * 3; return keep(ARENA[0] + Math.cos(a) * r, ARENA[1] + Math.sin(a) * r, s, tall, 90 - deg); }),
      ['koy/fener', 738, -543, 60, { s: 1.15 }], ['koy/fener', 728.4, -528.6, 250, { s: 1.15 }],
      ['koy/camasir', 722.4, -604.6, 30], ['koy/sandik', 717.6, -603.4, 10], ['kirik-direk', 716.4, -606.4, 60, { s: 1.1, roll: 6 }],
    ],
  },
];
export const FROSTSTRAIT: readonly SiteData[] = SITES.map((s) => ({ ...s, floor: ICE }));
