/** Ayna Koyu: rıhtımdan taca beş kat beyaz kent, katları bağlayan merdivenler ve burundaki fener kulesi. */
import type { Place, PlaceMore, SiteData, Tones } from '../types';
import { block, climb, dressed, from, onto, perch, quayWall } from './terrace';

/** Katların zemin yüksekliği. */
const QUAY = 3.05, MARKET = 13.5, ROW = 26, GARDEN = 38.7, CROWN = 54.3;
const [TO_MARKET, TO_ROW, TO_GARDEN, TO_CROWN] = [(MARKET - QUAY) / 3, (ROW - MARKET) / 4, (GARDEN - ROW) / 4, (CROWN - GARDEN) / 5] as const;
/** Kapısı önündeki dar yola bakan düz kat evi. */
const HOME = 1.1;

/** Evlerin önünde duranlar; sırayla dağıtılır. */
const LEFT_OUT: readonly (readonly Place[])[] = [
  [['koy/fici', 3.6, 3.1, 0, { s: 0.8 }], ['koy/sandik', -3.6, 3.2, 14, { s: 0.75 }]],
  [['koy/fici', 3.9, 3.3, 0, { s: 0.75 }], ['koy/sandik', -3.6, 3.2, -20, { s: 0.7 }]],
  [['koy/sandik', 3.7, 3.2, 8, { s: 0.75 }], ['koy/sandik', 3.7, 3.2, -14, { s: 0.55, up: 0.52 }], ['koy/fici', -3.8, 3.3, 0, { s: 0.7 }]],
  [['koy/fici', -3.7, 3, 0, { s: 0.75 }], ['koy/fici', -3, 3.4, 0, { s: 0.6 }]],
  [['ag', -2.8, 3.8, 0, { s: 0.6 }], ['koy/sandik', 3.6, 3.2, 30, { s: 0.7 }]],
];
const leftAt = (i: number): readonly Place[] => LEFT_OUT[i % LEFT_OUT.length]!;
/** Bir yamaç boyunca set evleri: [x, z, ev, ölçek]. */
const row = (base: number, lift: number, list: readonly (readonly [x: number, z: number, house: number, s?: number])[]): Place[] =>
  list.flatMap(([x, z, house, s = 1.12], i) => perch({ at: [x, z], base, lift: lift + 0.01 * (i % 2), house, s, extra: leftAt(i + house).map(([part, u, v, turn, more]): Place => [part, u, v + 0.9, turn, { ...more }]) }));
/** Düz kat evi: [x, z, ev, baktığı nokta]. */
const homes = (list: readonly (readonly [x: number, z: number, house: number, to: readonly [number, number]])[]): Place[] => list.map(([x, z, house, to], i) => { const { s, tones } = dressed(house, HOME); return ['koy3/koy-ev', x, z, to, { s, tones, with: leftAt(i * 2 + house).map(([part, u, v, turn, more]): Place => [part, u, v + 1, turn, { ...more }]) }]; });
/** Revaklı dükkân; çatı ve salkım tonu verilir. */
const shop = (x: number, z: number, to: number | readonly [number, number], s: number, tones: Tones, more: PlaceMore = {}): Place => ['koy3/koy-dukkan', x, z, to, { ...more, s, tones }];
const lamps = (list: readonly (readonly [x: number, z: number, facing: number])[]): Place[] => list.map(([x, z, f]) => ['koy/fener', x, z, f]);
const jetty = (x: number, z: number, facing: number, parts: number): Place[] => Array.from({ length: parts }, (_, i): Place => ['iskele', ...from([x, z], facing, 0, 9.6 * i), facing, { y: -0.75, held: true, s: [1.35, 3.35, 1.45] }]);
const boat = (kind: number, x: number, z: number, facing: number, s = 1.25): Place => [`tekne-${kind}`, x, z, facing, { y: -0.42, held: true, s }];
const fruit = (part: string, s: number): PlaceMore & { with: Place[] } => ({ with: [[`koy/${part}`, 2.4, 0.5, 14, { s }]] });
const SITE = { region: 'mirrorcove', set: 'bolge/mirrorcove', radius: 38, wear: 0.8 } as const;

export const MIRRORCOVE: readonly SiteData[] = [
  {
    ...SITE, id: 'rihtim', centre: [784, 672],
    paths: [[3, [779, 640], [786, 652], [789, 668], [786, 690], [790, 706], [796, 716]], [3, [789, 668], [782, 672]], [2.4, [786, 652], [784, 628], [780, 618]]],
    open: [[788, 668, 9], [790, 702, 7], [785, 684, 5], [784, 640, 5]],
    trees: [['pine', 790, 724, 0.75], ['cypress', 785, 713.4, 0.75], ['pineLean', 794, 622, 0.7], ['cypress', 776.6, 647, 0.75], ['bougainvillea', 779, 632, 0.6], ['bougainvillea', 769.6, 670.6, 0.6], ['bougainvillea', 777, 696, 0.6], ['bougainvillea', 791.6, 710.4, 0.5]],
    places: [
      ...climb([779.6, 640], 90, QUAY, MARKET, 3),
      ...row(QUAY, TO_MARKET, [[773, 620, 2], [772, 629.6, 4], [764, 666.6, 1], [769.6, 689.4, 3], [771.2, 698.7, 5], [772.8, 708, 2], [778, 717.3, 1], [781.6, 726.6, 4]]),
      // Dükkân, taverna, tezgâhlar.
      shop(769, 654, 90, 0.95, ['#ffffff'], { y: QUAY - 0.05, held: true }),
      shop(784.6, 703.4, [792, 698], 0.94, ['#e8c4b4', '#f2f0ea'], { with: [['koy/sandik', -4.8, 6.2, 5, { s: [1.3, 0.75, 1] }], ['koy/sandik', 1.4, 6.8, -8, { s: [1.3, 0.75, 1] }]] }),
      ['pazar', 779, 681, [789, 678], fruit('fici', 0.8)], ['pazar', 781, 686.6, [790, 684], fruit('sandik', 0.85)], ['pazar', 778, 662.6, [788, 664], fruit('fici', 0.85)], ['pazar', 791, 647, [784, 650], fruit('sandik', 0.8)],
      ['ag', 797, 634, 70], ['ag', 800, 712, 110], ['ag', 794, 652, 80, { s: 0.85 }], ['tekne-2', 801, 624, 24, { s: 1.05 }], ['koy/sandik', 797.6, 630, 20], ['koy/fici', 799, 629, 0], ['koy/fici', 793.6, 684, 0],
      // Yük ve fenerler rıhtım taşının üstünde. Alttaki kıyı yarım metre aşağıda.
      ...onto([794, 660], 0, QUAY - 0.1, [
        ['koy/sandik', 0, 0, 40], ['koy/sandik', -0.3, 0.2, 12, { up: 0.78, s: 0.8 }], ['koy/fici', -1.2, -1, 0, { s: 0.85 }],
        ['koy/fener', -0.6, 6, 200], ['koy/fener', 0, 18, 160],
      ]),
      ...lamps([[797, 690, 190], [803, 706, 170], [783, 650, 20], [798, 640, 200], [785, 622, 90]]),
      ...quayWall([[812, 722], [814, 713], [814, 704], [810.6, 695], [803.6, 687], [797.8, 678], [796.4, 667], [798, 656], [803, 646], [809, 634], [813, 622]], -3, QUAY - 0.06, 5),
      ...jetty(799, 668, 90, 2), ...jetty(806, 640, 62, 1), ...jetty(815, 700, 100, 2),
      boat(1, 806.5, 662, 82), boat(2, 807, 674.6, 96), boat(3, 822, 663, 60), boat(3, 812, 648, 50), boat(1, 822, 694.6, 104), boat(2, 826, 707, 92), boat(2, 838, 684, 130), boat(1, 846, 650, 20, 1.5), boat(3, 836, 722, 160), boat(3, 862, 690, 200, 1.6), boat(1, 822, 634, 40),
    ],
  },
  {
    ...SITE, id: 'pazar', centre: [744, 672],
    paths: [[3, [762, 640], [752, 650], [746, 646]], [3, [752, 650], [748, 670], [748, 686]], [2.6, [746, 710], [751, 722], [745, 733]]],
    open: [[748, 670, 8], [750, 726, 5], [742, 604, 3]], blooms: [[754, 694, 3], [744, 634, 3], [760, 654, 2.4]],
    trees: [['pine', 744.6, 714, 0.7], ['cypress', 748, 632, 0.8], ['cypressSlim', 762, 693, 0.75], ['cypress', 740.6, 651, 0.7], ['bougainvillea', 740.6, 640.6, 0.6], ['bougainvillea', 737.6, 685, 0.55], ['bougainvillea', 758, 663, 0.5], ['olive', 758, 648, 0.55]],
    places: [
      ...climb([746.6, 646], 90, MARKET, ROW, 4),
      ...row(MARKET, TO_ROW, [[738, 625, 3], [735, 634.4, 5], [731.6, 657.6, 2], [729.8, 667, 4], [729.8, 676.4, 1], [732, 685.8, 5], [734.6, 695.2, 3], [736, 704.6, 2]]),
      ['pazar', 755, 659.6, [748, 666], fruit('fici', 0.8)], ['pazar', 757.4, 668, [748, 670], fruit('sandik', 0.85)], ['pazar', 740, 668, [748, 672], fruit('fici', 0.8)], ['pazar', 740.6, 679.6, [748, 676], fruit('sandik', 0.8)], ['koy/kuyu', 756.8, 681, 30, { s: 0.95 }],
      ...homes([[756, 624, 5, [750, 634]], [757, 697.6, 4, [748, 700]], [757.4, 707.4, 3, [748, 708]], [763, 728, 2, [752, 725]], [741.2, 723.6, 5, [750, 722]]]), shop(759, 718, [750, 718], 0.94, ['#ffe0c4', '#e85a8a']),
      ['gecit', 749, 656.4, 0, { s: [1.25, 1.15, 1.2] }], ['koy/camasir', 742, 734, 80], ...lamps([[757, 650, 200], [743.6, 660, 90], [757, 684, 220], [742, 712, 20], [754, 714, 160]]),
    ],
  },
  {
    ...SITE, id: 'beyaz-sira', centre: [708, 674],
    paths: [[3, [723, 646], [712, 656], [708, 668]], [2.6, [712, 656], [712, 636], [706, 624]], [2.6, [708, 668], [704, 680], [700, 690]], [2.6, [713, 710], [712, 722]]],
    open: [[708, 660, 5]], blooms: [[714, 700, 3], [705, 640, 3], [716, 664, 3]],
    trees: [['cypressSlim', 714, 667, 0.8], ['cypress', 719, 698.4, 0.75], ['olive', 704, 632, 0.7], ['cypressSlim', 712, 628, 0.8], ['olive', 708.6, 718, 0.7], ['bougainvillea', 698, 645, 0.6], ['bougainvillea', 696, 677, 0.6], ['bougainvillea', 705, 701, 0.6], ['bougainvillea', 722, 666, 0.6]],
    places: [
      ...climb([708, 668], 90, ROW, GARDEN, 4),
      ...row(ROW, TO_GARDEN, [[699, 620, 1], [694.4, 629.4, 4], [692.6, 638.8, 2], [691.4, 648.2, 5], [691, 657.6, 3], [694, 701, 4], [699, 710.4, 1], [701.4, 719.8, 3], [704, 729.2, 2]]),
      ...homes([[718, 634, 4, [711, 640]], [717, 677, 2, [708, 677]], [719, 687.4, 5, [706, 688]], [723, 705.4, 3, [713, 706]], [716, 737, 4, [718, 728]], [718, 622, 2, [710, 626]]]),
      ['pazar', 706, 650, [712, 654], fruit('sandik', 0.8)], ['gecit', 710, 681, 40, { s: [1.2, 1.1, 1.1] }], ...lamps([[715, 650, 60], [702, 678, 40], [708, 698, 200], [711, 713.4, 120], [704, 661, 200]]),
    ],
  },
  {
    ...SITE, id: 'tac', centre: [644, 680],
    paths: [[2.6, [686, 668], [676, 668], [667, 676]], [2.4, [676, 668], [670, 650], [660, 640]], [2.6, [640, 676], [636, 688], [618, 690]]],
    open: [[610, 684, 6]], blooms: [[668, 658, 7], [674, 680, 5], [662, 700, 5], [676, 640, 6], [600, 672, 5], [626, 706, 5], [634, 660, 4], [680, 690, 4]],
    trees: [
      ['cypress', 636, 697, 0.95], ['cypress', 640, 662, 1], ['cypressSlim', 612, 664, 0.9], ['cypressSlim', 606, 668, 0.8], ['cypress', 630, 708, 0.85], ['pine', 598, 694, 0.8], ['cypressSlim', 646, 700, 0.8],
      ['olive', 668, 654, 0.8], ['olive', 676, 660, 0.7], ['olive', 662, 666, 0.75], ['olive', 674, 648, 0.8], ['fruit', 660, 650, 0.7], ['fruit', 680, 676, 0.7], ['olive', 664, 706, 0.75], ['olive', 680, 642, 0.7],
      ['bougainvillea', 655, 661, 0.6], ['bougainvillea', 660, 681.6, 0.5], ['bougainvillea', 622, 664, 0.7],
    ],
    places: [
      ...climb([667.4, 676], 90, GARDEN - 0.66, CROWN, 5),
      ...row(GARDEN, TO_CROWN, [[652, 637, 5], [648.6, 646.4, 1], [646.4, 655.8, 3], [645.8, 665.2, 2], [652.4, 686.6, 4], [654, 696, 5], [653, 705.4, 1], [656, 714.8, 3]]),
      ...homes([[677, 632, 3, [668, 642]], [682, 703, 5, [673, 700]], [680, 716, 2, [673, 710]]]), ['koy/kuyu', 670, 672, 60], ['koy/kovanlar', 678, 652, 200], ['koy/kovanlar', 681, 655, 220], ...lamps([[680, 664, 200], [663, 682, 40], [666, 644, 120]]),
      // Taç: üç kat üstünde büyük ev.
      ...block([628, 676.5], 90, CROWN, CROWN + 2.4, 22, 14), ...block([625.6, 676.5], 90, CROWN + 2.4, CROWN + 6.2, 11.4, 10),
      ...onto([628, 676.5], 90, CROWN + 2.36, [...([[-8.2, 2], [8.9, 4]] as const).map(([x, house]): Place => { const { s, tones } = dressed(house, 0.92); return ['koy3/koy-ev', x, 1.4, 0, { s, tones }]; }), ...[-8, -4, 0, 4, 8].map((x): Place => ['korkuluk', x, 6.7, 0, { s: [1.05, 1.1, 1] }]), ['salkim', -3.4, 7, 0, { up: -2.1, s: 1.2 }], ['salkim', 4, 7, 0, { up: -2.1, s: 1.2 }]]),
      ...onto([625.6, 676.5], 90, CROWN + 6.16, [['koy3/koy-dukkan', 0, 0.3, 0, { s: 1.05, tones: ['#ffd9b8', '#b48ae8'] }]]),
      ...climb([615.6, 676.5], 270, CROWN, CROWN + 2.4, 1, 4),
      ...homes([[598, 685.6, 3, [609, 687]], [625, 713, 5, [616, 704]], [600, 676, 1, [610, 680]], [618, 657, 4, [612, 668]]]), ['gecit', 611, 696, -40, { s: [1.3, 1.2, 1.2] }], ...lamps([[614, 670, 200], [622, 698, 120], [606, 690, 40]]),
    ],
  },
  {
    id: 'fener-burnu', region: 'mirrorcove', set: 'bolge/mirrorcove', centre: [1048, 836], radius: 24, wear: 0.7, paths: [[2.2, [1043, 839], [1044, 832], [1042, 828]], [1.8, [1043, 839], [1036, 841]]],
    open: [[1042, 828, 3], [1036, 840, 3], [1056, 826, 2.4]], blooms: [[1036, 834, 3], [1056, 846, 4], [1040, 848, 4], [1030, 830, 3]],
    trees: [['cypressSlim', 1036, 850, 0.8], ['olive', 1058, 838, 0.6], ['bougainvillea', 1045, 846.6, 0.7], ['bougainvillea', 1060, 832, 0.6]],
    places: [
      ['deniz-feneri', 1052.4, 838, 270, { s: 2.2 }],
      ['koy3/koy-ev', 1048.8, 822.4, [1043.6, 830], { tones: ['#f0c9a8', '#e85a8a', '#c4553c'], with: [['koy/fici', 3.4, 3.4, 0, { s: 0.85 }], ['koy/sandik', -3.4, 3.6, 12, { s: 0.8 }]] }], ['koy/camasir', 1036.4, 829.6, 80], ['koy/kovanlar', 1033.6, 844, 60], ['ag', 1058, 844, 40], ['koy/fener', 1040, 823.8, 40],
    ],
    runs: [{ part: 'korkuluk', step: 3.8, path: [[1057.75, 820.65], [1063.25, 826.5], [1065.9, 834.25], [1065, 842.75], [1060.25, 850]] }],
  },
];
