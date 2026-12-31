/** Altınova bölgesi: köy, dere kıyısı, Oda'nın evi, bahçeler, ağıl ve Nöbetçi harabesi. */
import type { SiteData } from '../types';
import { ALTINOVA } from './altinova';
import { ring } from './ring';

const RUIN = [-234, 430] as const;

export const GOLDENFIELD: readonly SiteData[] = [
  ALTINOVA,
  {
    id: 'dere', region: 'goldenfield', set: 'koy', centre: [80, 586], radius: 24, wear: 0.9, paths: [[2.2, [71, 585], [80, 582.6], [84.4, 580.4]], [1.6, [71, 588], [64, 599], [60, 604]]],
    blooms: [[66, 604, 3], [76, 577, 2.6], [77.4, 596, 3]],
    trees: [['oakLean', 74.6, 573, 0.8], ['oak', 76, 608, 0.75], ['poplar', 100, 580, 0.8], ['poplar', 103, 584.6, 0.7], ['bush', 80.4, 571.4, 0.6], ['bush', 100.6, 591, 0.6], ['bush', 80, 592.4, 0.5]],
    places: [
      ['su-degirmeni', 84.6, 575, 0, { y: 27.75, held: true, with: [['fici', 0.6, 4.3], ['fici', -0.3, 4.7, 0, { s: 0.85 }], ['sandik', 0.2, 7.4, 14], ['saman-arabasi', -6.6, 2.6, 60]] }],
      ['kopru', 90.17, 591.4, -12, { y: 28.34, held: true, s: [1.42, 1.15, 2.1] }],
      ['fener', 82.4, 586.4, 120], ['fener', 98.6, 598.6, -60],
      ['kovanlar', 66, 597, [60, 603]], ['kovanlar', 69.6, 599.6, [61, 604]], ['sandik', 64, 607.4, 30], ['fici', 56.6, 606.4],
    ],
    runs: [
      { part: 'duvar', step: 3, path: [[70, 581.4], [59, 572.6]], swap: { 4: 'duvar-yikik' } },
      { part: 'cit', step: 3, path: [[73, 590], [73, 602], [66, 610]], skip: [3] },
    ],
  },
  {
    id: 'oda-evi', region: 'goldenfield', set: 'koy', centre: [134, 512], radius: 42, wear: 0.9, paths: [[2.2, [145, 487], [146, 484]]],
    // Sonuncusu ot tarhı: yola açık, arkası çitli.
    open: [[125, 531, 5], [142, 490, 6], [126, 553, 3], [116.5, 551, 5.4], [117.5, 558, 4.6], [112, 563, 3.4]],
    blooms: [[139, 533, 4], [142, 545, 4], [128, 546, 3], [134, 518, 3], [156, 482, 4]],
    trees: [['oak', 144.6, 547.6, 0.8], ['cypressSlim', 146.8, 536, 0.75], ['fruit', 115, 534, 0.75], ['fruit', 139.6, 532.4, 0.7], ['oakLean', 134.6, 503.6, 0.66], ['cypress', 121, 503.6, 0.7], ['poplar', 160.6, 470, 0.8], ['poplar', 157, 466.6, 0.7], ['bush', 129.4, 535.4, 0.5], ['bush', 133.6, 509.4, 0.6], ['bush', 143, 476, 0.6]],
    places: [
      ['koy2/ev', 132, 540.6, [121, 539], { with: [['sandik', -2.9, 5, 18], ['sandik', -2.8, 5.1, -6, { up: 0.62, s: 0.75 }], ['camasir', -6.8, 0, 88], ['kovanlar', 7.4, -1, 20]] }], ['fener', 119.4, 536.4, 100],
      // Yolun üstünden atlayan harabe kemer.
      ['harabe-kemer', 125.2, 509.5, 107.5, { s: [1.7, 1.75, 1.5] }],
      ['koy2/kucuk', 142.6, 509.6, [132, 505], { tones: ['#e2ead0', '#6f8fe0'], with: [['sandik', -2, 4.8, -10]] }],
      ['koy2/degirmen', 149, 479, [137, 490], { s: 1.12, with: [['sandik', -5.4, 1.6, 22], ['saman-arabasi', 8.4, 1, -64], ['fener', -4.6, 6.4, 40]] }],
    ],
    runs: [
      { part: 'duvar', step: 3, path: [[131, 550], [137, 550.5], [140, 549.5], [145, 540], [142, 528]], swap: { 5: 'duvar-yikik' } },
      { part: 'cit', step: 3, path: [[121, 542.4], [112, 543], [108.6, 551], [110.4, 559]] },
      { part: 'duvar', step: 3, path: [[137, 472], [150, 468], [160, 474], [162, 488]], swap: { 2: 'duvar-yikik', 7: 'duvar-yikik' } },
    ],
  },
  {
    id: 'bahce', region: 'goldenfield', set: 'koy', centre: [-81, 643], radius: 34, wear: 0.9, trample: 0.22, paths: [[2, [-78, 643], [-67, 637]], [1.6, [-83, 648], [-94, 641]], [1.6, [-80, 647], [-77, 660]]],
    open: [[-80, 647, 4], [-66, 636, 3], [-96, 640, 3]],
    blooms: [[-99, 634, 4], [-90, 633, 4], [-88, 658, 5], [-70, 655, 5], [-86, 638, 3], [-60, 630, 3]],
    trees: [
      ...([[-91, 662], [-85, 665], [-78, 667], [-86, 656], [-71, 663], [-69, 656], [-65, 650], [-74, 652], [-90, 647], [-84, 636], [-77, 634]] as const).map(([x, z], i) => ['fruit', x, z, 0.8 + (i % 3) * 0.12] as const),
      ['oak', -106, 641, 0.85], ['oakLean', -61, 640, 0.7], ['bush', -79, 622, 0.6], ['bush', -91, 652, 0.55], ['bush', -101.6, 650.6, 0.6],
    ],
    places: [
      ['koy2/kucuk', -71.4, 624.6, [-66, 635], { tones: ['#eef0cc', '#f2c23a'], with: [['sandik', -2.4, 4.8, 16], ['camasir', -6.6, 0, 90], ['fener', 4.6, 5, 200]] }],
      ['koy2/ev', -97, 654, [-83, 648], { tones: ['#dccab8', '#e88a4a'], with: [['sandik', -3.6, 4.8, 32], ['saman-arabasi', 8, 2, 100]] }],
      ['kovanlar', -99.4, 637.4, [-95, 641]], ['kovanlar', -96, 635.4, [-95, 641]], ['kovanlar', -92, 635.2, [-94, 641]],
      ['sandik', -75.4, 661.8, 20], ['fici', -74.4, 660.8], ['sandik', -75.2, 661.9, 48, { up: 0.62, s: 0.8 }], ['fener', -72.4, 648, -60],
    ],
    runs: [
      { part: 'cit', step: 3, path: [[-104, 646], [-105, 634], [-94, 630.6], [-82, 632]] },
      { part: 'duvar', step: 3, path: [[-104, 661], [-94, 669], [-80, 671], [-66, 664], [-60, 652]], swap: { 6: 'duvar-yikik', 12: 'duvar-yikik' } },
    ],
  },
  {
    id: 'agil', region: 'goldenfield', set: 'koy', centre: [-150, 460], radius: 16, wear: 0.7, trample: 0.3, open: [[-150, 458, 7]],
    trees: [['oak', -160, 465.6, 0.8]],
    places: [['saman-arabasi', -156, 454, 60], ['fici', -153.6, 464.6], ['sandik', -141.6, 463.4, 24]],
    runs: [{ part: 'cit', step: 3, path: [[-146, 466.6], [-157, 467], [-161, 457], [-154, 449], [-143, 450.4], [-140, 459]], skip: [4, 5, 6, 16] }],
  },
  {
    id: 'harabe', region: 'goldenfield', set: 'koy', centre: RUIN, radius: 28, wear: 0.55, open: [[-234, 430, 17]], arena: [[-234, 430, 15]],
    blooms: [[-252, 420, 3], [-218, 446, 3], [-236, 453, 3]],
    trees: [['cypress', -258, 432, 0.9], ['cypress', -251, 449, 0.8], ['cypressSlim', -214, 412, 0.85], ['ivystone', -248, 446, 0.7], ['ivystone', -218, 414, 0.7], ['bush', -254, 424, 0.7], ['bush', -229, 453, 0.6]],
    places: [
      ...ring('harabe-kemer', RUIN, 21.5, [55, 130, 185, 262, 322], { s: 1.75 }),
      ...ring('harabe-kemer', RUIN, 22, [225], { s: [1.5, 1.2, 1.5] }),
      ...ring('duvar-yikik', RUIN, 21.8, [98, 158, 245, 292], { s: [1.9, 1.8, 1.7] }),
      ...ring('duvar', RUIN, 22, [108, 168, 206, 282, 342], { s: [1.6, 1.45, 1.5] }),
      ...ring('merdiven-3', RUIN, 17.4, [130, 185, 262], { s: [1.7, 0.7, 1.2] }, 180),
    ],
  },
];
