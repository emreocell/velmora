/** Yıldız Delen'in gökteki okçusu: ışıkla çizilmiş yarım gövde, gerilmiş yay. Noktalar çizim kâğıdı birimindedir; `bent` onları metreye çevirir ve oku yere eğer. */
import type { InkStroke } from '../../../fx/brush/ink-beast';

/** Kâğıdın ortası, metreye ölçek, okun yere eğimi (rad) ve ortanın yerden yüksekliği (m) */
const SHEET = { x: 820, y: 170, scale: 0.0316, tilt: 0.1, high: 7.7 } as const;
const COS = Math.cos(SHEET.tilt), SIN = Math.sin(SHEET.tilt);
export const bent = (px: number, py: number): [number, number] => { const x = (px - SHEET.x) * SHEET.scale, y = (SHEET.y - py) * SHEET.scale; return [x * COS + y * SIN, y * COS - x * SIN + SHEET.high]; };

type Curve = readonly [ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number, width: number];
const drawn = (c: Curve): InkStroke => [...bent(c[0], c[1]), ...bent(c[2], c[3]), ...bent(c[4], c[5]), ...bent(c[6], c[7]), c[8]];
const straight = (ax: number, ay: number, dx: number, dy: number, width: number): Curve => [ax, ay, ax + (dx - ax) / 3, ay + (dy - ay) / 3, ax + ((dx - ax) * 2) / 3, ay + ((dy - ay) * 2) / 3, dx, dy, width];
const BOLD = 0.8, LINE = 0.24, FINE = 0.18;
/** Saç tutamları: enseden tepeye, tepeden alna; kökleri kafatasını izler */
const LOCKS: readonly Curve[] = [[640, 84, 610, 88, 590, 82, 556, 96, 0.7], [630, 68, 595, 68, 566, 58, 526, 72, 0.9], [630, 52, 590, 46, 562, 28, 510, 40, 1.1], [636, 36, 600, 22, 572, 4, 526, 6, 1.1], [646, 24, 616, 2, 594, -20, 552, -24, 1.1], [660, 14, 640, -12, 622, -36, 584, -46, 1.1], [676, 10, 668, -16, 656, -38, 628, -56, 1], [690, 12, 694, -12, 690, -32, 672, -52, 0.9], [700, 18, 718, 0, 724, -16, 716, -36, 0.8], [684, 6, 720, -8, 748, -2, 764, 24, 0.9], [676, 8, 704, 6, 724, 14, 738, 38, 0.7], [664, 14, 680, 18, 688, 30, 688, 48, 0.6]];

/** Sıra çizim sırasıdır: yay, kiriş ve ok, kollar, baş, pelerin. */
export const ARCHER_LINES: readonly InkStroke[] = ([
  // yay: kabzadan uçlara kalın çift vuruş
  [1082, 130, 1088, 70, 990, 6, 858, -6, BOLD], [1082, 126, 1090, 200, 1010, 306, 884, 360, BOLD], [1062, 110, 1052, 66, 976, 28, 890, 12, LINE], [1064, 150, 1062, 210, 990, 286, 906, 330, LINE], [1096, 84, 1084, 34, 1010, -8, 930, -24, LINE], [1102, 170, 1092, 246, 1034, 320, 950, 354, LINE],
  straight(862, 0, 722, 130, 0.2), straight(888, 357, 722, 131, 0.2), straight(712, 130, 1190, 130, 0.3), straight(960, 131, 1206, 130, 0.2), [1216, 130, 1186, 124, 1166, 114, 1146, 102, 0.4], [1216, 130, 1186, 136, 1166, 146, 1146, 158, 0.4],
  // yayı tutan kol ve el
  [738, 144, 840, 158, 940, 146, 1040, 120, LINE], [740, 232, 850, 226, 960, 214, 1046, 172, LINE], [1040, 118, 1062, 104, 1084, 106, 1094, 124, LINE], [1046, 172, 1070, 180, 1090, 168, 1094, 148, LINE], [1056, 136, 1070, 131, 1082, 133, 1092, 139, FINE], [986, 142, 998, 164, 998, 186, 988, 206, FINE], [974, 146, 984, 166, 984, 188, 976, 208, FINE], [890, 152, 868, 172, 850, 196, 836, 224, FINE], [842, 154, 824, 176, 800, 204, 780, 226, FINE],
  // kirişi çeken kol: dirsek geride, el çenede
  [718, 126, 650, 104, 570, 86, 496, 88, LINE], [496, 88, 516, 126, 560, 156, 612, 166, LINE], [722, 136, 690, 152, 650, 154, 612, 166, LINE], [734, 122, 716, 113, 700, 118, 694, 132, FINE], [734, 130, 718, 122, 704, 128, 700, 140, FINE], [560, 94, 560, 112, 572, 134, 592, 150, FINE],
  // yüz: alın, burun, dudak, çene, kulak, göz
  [716, 16, 726, 40, 722, 54, 738, 78, LINE], [738, 78, 728, 84, 723, 88, 728, 95, LINE], [728, 95, 720, 108, 714, 120, 694, 122, LINE], [696, 122, 668, 118, 650, 102, 642, 80, LINE], [648, 86, 630, 78, 612, 62, 598, 34, LINE], [598, 34, 624, 42, 644, 52, 654, 72, FINE], [688, 60, 698, 53, 710, 54, 720, 62, LINE], [682, 42, 696, 34, 710, 36, 722, 45, FINE],
  ...LOCKS.map(([ax, ay, bx, by, cx, cy, dx, dy]): Curve => [ax + 6, ay + 8, bx + 4, by + 9, cx + 3, cy + 7, dx, dy, FINE]),
  // omuz, gövde, dalgalanan pelerin
  [612, 166, 650, 196, 700, 220, 740, 232, LINE], [740, 232, 730, 270, 744, 310, 790, 344, LINE], [650, 118, 640, 140, 660, 160, 700, 172, FINE], [604, 172, 560, 236, 470, 250, 356, 190, 0.4], [612, 184, 580, 270, 480, 300, 340, 250, 0.34], [640, 200, 620, 300, 520, 350, 380, 326, 0.4], [676, 218, 660, 320, 590, 380, 460, 384, 0.34], [540, 96, 480, 104, 410, 80, 370, 16, 0.4], [520, 100, 460, 120, 400, 110, 340, 70, LINE], [712, 236, 700, 310, 680, 360, 600, 400, LINE], [640, 210, 680, 270, 690, 320, 670, 372, FINE],
] satisfies Curve[]).map(drawn);

/** Çizginin altındaki kumaş, ten ve saç; son sayı örtme gücü */
export const ARCHER_FILL: readonly InkStroke[] = ([
  [[650, 150, 570, 240, 480, 270, 350, 220, 3.2], 0.5], [[660, 200, 610, 310, 540, 350, 400, 350, 3.2], 0.5], [[600, 110, 670, 200, 710, 270, 760, 370, 4.6], 0.6], [[620, 160, 760, 196, 900, 196, 1040, 144, 2.9], 0.62], [[470, 92, 560, 112, 650, 128, 760, 134, 2.1], 0.62],
  [[1010, 146, 1040, 143, 1070, 140, 1096, 138, 1.5], 0.7], [[640, 184, 648, 150, 660, 120, 676, 70, 2], 0.8], [[676, -26, 680, 20, 682, 70, 684, 134, 3.3], 0.96], [[652, 60, 632, 70, 616, 60, 600, 38, 0.8], 0.9], ...LOCKS.map((c): [Curve, number] => [c, 1]),
] satisfies [Curve, number][]).map(([c, cover]) => [...drawn(c).slice(0, 9), cover] as unknown as InkStroke);

/** Eklem yıldızları: [x, y, boy m] */
export const ARCHER_STARS: readonly (readonly [number, number, number])[] = [[862, 0, 1.1], [888, 357, 1.2], [1084, 128, 1.5], [722, 130, 1.3], [1200, 130, 1.2], [1040, 58, 0.7], [1036, 246, 0.7], [496, 90, 0.9], [612, 166, 0.7], [560, 236, 0.6], [740, 232, 0.8], [790, 344, 0.6], [470, 300, 0.6], [370, 16, 0.8], [356, 190, 0.7], [640, -60, 0.6], [940, 130, 0.6]];
