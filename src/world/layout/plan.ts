/** Elle yerleştirilmiş dünya planı. Üretim betiği de bunu okur; bu yüzden çalışma zamanı importu yoktur. */
import type { RegionId } from '../../contracts';

export type Point = readonly [x: number, z: number];

/** Ayrıntılı arazi karesinin kenarı ve oyun alanının yarı boyu, metre. */
export const EXTENT = 2304;
export const WORLD_HALF = 960;

/**
 * Bölge `home` çevresinde çizilmiştir, `x`/`z` ile dünyaya konur. Bölgeyi taşımak bu tek satırı değiştirmektir:
 * arazi, yapı, durak ve yol onunla gelir. Kayma 12 m'nin katı olmalıdır; ızgaralar böyle üst üste biner.
 */
export interface RegionPlan { id: RegionId; home: Point; x: number; z: number; /** Elips yarıçapları. */ rx: number; rz: number }
export const REGIONS: RegionPlan[] = [
  { id: 'observatory', home: [0, 0], x: 0, z: 0, rx: 175, rz: 175 },
  { id: 'goldenfield', home: [0, 570], x: 0, z: 546, rx: 330, rz: 270 },
  { id: 'mirrorcove', home: [800, 650], x: 632, z: 302, rx: 310, rz: 230 },
  { id: 'windteeth', home: [-780, 120], x: -564, z: 204, rx: 290, rz: 270 },
  { id: 'rootlibrary', home: [-480, -620], x: -504, z: -356, rx: 250, rz: 240 },
  { id: 'froststrait', home: [720, -520], x: 588, z: -172, rx: 400, rz: 190 },
  { id: 'ashcrown', home: [0, -960], x: 72, z: -648, rx: 340, rz: 320 },
];

/** Bölgenin çizildiği yerden dünyadaki yerine kayması. */
export const shiftOf = (id: RegionId): Point => { const r = REGIONS.find((q) => q.id === id)!; return [r.x - r.home[0], r.z - r.home[1]]; };
const placer = (id: RegionId) => { const [dx, dz] = shiftOf(id); return (x: number, z: number): Point => [x + dx, z + dz]; };
const gold = placer('goldenfield'), cove = placer('mirrorcove'), teeth = placer('windteeth'), root = placer('rootlibrary'), frost = placer('froststrait'), ash = placer('ashcrown');
/** Bölge çizimindeki noktayı dünyaya taşır. */
export const carried = <T extends { x: number; z: number }>(id: RegionId, spot: T): T => { const [dx, dz] = shiftOf(id); return { ...spot, x: spot.x + dx, z: spot.z + dz }; };
const carriedAll = <T extends { region: RegionId; x: number; z: number }>(list: T[]): T[] => list.map((s) => carried(s.region, s));

export type PadKind = 'village' | 'house' | 'mill' | 'ruin' | 'dome' | 'quay' | 'terrace' | 'lighthouse' | 'shelf' | 'mesa' | 'library' | 'shore' | 'ship' | 'camp' | 'arena' | 'orchard';
/** Düzlenmiş yapı alanı. `h` yoksa arazinin kendi yüksekliği; `ice` ise deniz buzunun üstünde. */
export interface Pad { id: string; region: RegionId; kind: PadKind; x: number; z: number; r: number; h?: number; blend?: number; ice?: true }
export const PADS: Pad[] = carriedAll<Pad>([
  { id: 'dome', region: 'observatory', kind: 'dome', x: 0, z: 0, r: 46, h: 90, blend: 22 },
  { id: 'square', region: 'goldenfield', kind: 'village', x: -10, z: 560, r: 58, h: 25, blend: 46 },
  { id: 'mill', region: 'goldenfield', kind: 'mill', x: 146, z: 484, r: 17, h: 41, blend: 26 },
  { id: 'oda-house', region: 'goldenfield', kind: 'house', x: 128, z: 540, r: 13, h: 31, blend: 14 },
  { id: 'orchard', region: 'goldenfield', kind: 'orchard', x: -82, z: 648, r: 26, blend: 20 },
  { id: 'sentinel-ruin', region: 'goldenfield', kind: 'ruin', x: -232, z: 432, r: 27, h: 60, blend: 18 },
  { id: 'quay-north', region: 'mirrorcove', kind: 'quay', x: 786, z: 622, r: 15, h: 2.6, blend: 5 },
  { id: 'quay', region: 'mirrorcove', kind: 'quay', x: 782, z: 664, r: 18, h: 2.6, blend: 5 },
  { id: 'quay-south', region: 'mirrorcove', kind: 'quay', x: 798, z: 704, r: 15, h: 2.6, blend: 5 },
  { id: 'market', region: 'mirrorcove', kind: 'terrace', x: 742, z: 672, r: 15, h: 13, blend: 5 },
  { id: 'stairs', region: 'mirrorcove', kind: 'terrace', x: 750, z: 728, r: 14, h: 13, blend: 5 },
  { id: 'white-row', region: 'mirrorcove', kind: 'terrace', x: 706, z: 690, r: 15, h: 25, blend: 5 },
  { id: 'gardens', region: 'mirrorcove', kind: 'terrace', x: 668, z: 672, r: 16, h: 38, blend: 6 },
  { id: 'crown', region: 'mirrorcove', kind: 'terrace', x: 618, z: 690, r: 24, h: 54, blend: 12 },
  { id: 'lighthouse', region: 'mirrorcove', kind: 'lighthouse', x: 1048, z: 836, r: 18, h: 21, blend: 6 },
  { id: 'shelf', region: 'windteeth', kind: 'shelf', x: -556, z: 128, r: 26, h: 160, blend: 16 },
  { id: 'library', region: 'rootlibrary', kind: 'library', x: -480, z: -620, r: 48, h: 47, blend: 8 },
  { id: 'library-gate', region: 'rootlibrary', kind: 'shore', x: -392, z: -540, r: 17, h: 45.5, blend: 10 },
  { id: 'west-stacks', region: 'rootlibrary', kind: 'terrace', x: -604, z: -596, r: 18, h: 62, blend: 9 },
  { id: 'north-stacks', region: 'rootlibrary', kind: 'terrace', x: -450, z: -752, r: 18, h: 66, blend: 9 },
  { id: 'ice-landing', region: 'froststrait', kind: 'shore', x: 622, z: -404, r: 17, h: 1.4, blend: 18 },
  { id: 'sanna-ship', region: 'froststrait', kind: 'ship', x: 650, z: -500, r: 26, ice: true },
  { id: 'west-wreck', region: 'froststrait', kind: 'ship', x: 545, z: -560, r: 20, ice: true },
  { id: 'far-wreck', region: 'froststrait', kind: 'ship', x: 905, z: -500, r: 20, ice: true },
  { id: 'stag-arena', region: 'froststrait', kind: 'arena', x: 785, z: -560, r: 46, ice: true },
  { id: 'forge', region: 'ashcrown', kind: 'camp', x: 118, z: -640, r: 26, h: 140, blend: 36 },
  { id: 'crater', region: 'ashcrown', kind: 'arena', x: 0, z: -960, r: 92, h: 214, blend: 14 },
]);

/** Bulut denizinden yükselen, üstü yürünür arazi kuleleri. */
export interface Mesa { id: string; x: number; z: number; r: number; top: number }
export const MESAS: Mesa[] = [
  { id: 'mesa-village', x: -684, z: 112, r: 38, top: 166 },
  { id: 'mesa-north', x: -752, z: 22, r: 27, top: 186 },
  { id: 'mesa-bells', x: -794, z: 142, r: 32, top: 176 },
  { id: 'mesa-high', x: -866, z: 52, r: 25, top: 212 },
  { id: 'mesa-south', x: -738, z: 224, r: 25, top: 158 },
  { id: 'mesa-kites', x: -890, z: 206, r: 29, top: 194 },
].map((m) => carried('windteeth', m));
/** Rüzgâr Dişleri'nin bulut tabanı, metre. */
export const CLOUD_LEVEL = 114;

export interface Bridge { id: string; kind: 'rope' | 'stone' | 'wood'; a: [number, number, number]; b: [number, number, number]; width: number }
/** Uçları arazi üretilirken yüksekliğe oturtulan asma çan köprüleri: hangi düzlükten hangisine. */
export const ROPE_LINKS: readonly (readonly [string, string])[] = [
  ['shelf', 'mesa-village'], ['mesa-village', 'mesa-north'], ['mesa-village', 'mesa-bells'],
  ['mesa-bells', 'mesa-high'], ['mesa-bells', 'mesa-south'], ['mesa-bells', 'mesa-kites'], ['mesa-north', 'mesa-high'],
];

export interface RoadPlan { id: string; width: number; via: Point[] }
export const ROADS: RoadPlan[] = [
  { id: 'dome-climb', width: 3.6, via: [gold(-6, 506), gold(44, 372), [120, 200], [118, 108], [20, 40]] },
  { id: 'cove-road', width: 3.6, via: [gold(40, 566), gold(78.2, 588.9), gold(102.2, 593.9), gold(250, 636), [356, 508], cove(560, 700), cove(618, 690)] },
  { id: 'cove-descent', width: 3, via: [cove(618, 690), cove(660, 684), cove(698, 694), cove(742, 716), cove(752, 676), cove(782, 672)] },
  { id: 'lighthouse-path', width: 2.4, via: [cove(798, 704), cove(812, 770), cove(880, 826), cove(970, 846), cove(1048, 836)] },
  { id: 'high-road', width: 3, via: [[120, 108], [250, 136], cove(560, 520), cove(590, 720)] },
  { id: 'wind-road', width: 3, via: [[-20, 40], [-150, 10], [-270, 24], [-330, 110], teeth(-556, 128)] },
  { id: 'shepherd-road', width: 2.6, via: [gold(-60, 560), gold(-250, 600), teeth(-520, 290), teeth(-545, 148), teeth(-549, 137), teeth(-556, 128)] },
  { id: 'library-road', width: 3, via: [[-20, -40], [-130, -124], [-262, -150], [-350, -158], root(-403, -482), root(-405, -500), root(-392, -540)] },
  { id: 'frost-road', width: 3, via: [[20, 40], [130, 10], [236, -36], frost(480, -372), frost(622, -404)] },
  { id: 'ash-road', width: 3, via: [[20, -40], [-70, -140], [-204, -186], [-240, -270], [-206, -317], [-116, -335], [30, -356], ash(106, -596), ash(112.5, -612), ash(112.5, -622), ash(118, -640)] },
  { id: 'crown-spiral', width: 4, via: [ash(118, -640), ash(133, -641), ash(152, -650), ash(226, -730), ash(300, -850), ash(306, -980), ash(240, -1110), ash(110, -1190), ash(-50, -1195), ash(-180, -1120), ash(-222, -990), ash(-190, -870), ash(-100, -790), ash(10, -775), ash(22, -850), ash(10, -920)] },
  { id: 'west-ash-road', width: 2.6, via: [root(-392, -540), [-300, -290], [-240, -270]] },
  { id: 'east-ash-road', width: 2.6, via: [frost(480, -372), [232, -206], [148, -228], [46, -304], [-60, -302], [-116, -335]] },
  { id: 'coast-road', width: 2.6, via: [frost(480, -372), cove(560, 520)] },
  { id: 'cove-lookout', width: 2.4, via: [cove(560, 520), cove(634, 452), cove(706, 440)] },
  { id: 'mill-path', width: 2.6, via: [gold(40, 566), gold(128, 540), gold(146, 484)] },
  { id: 'ruin-path', width: 2.4, via: [gold(-60, 540), gold(-160, 500), gold(-214.5, 458), gold(-221.7, 447.6), gold(-227, 440), gold(-232, 432)] },
  { id: 'orchard-path', width: 2, via: [gold(-20, 600), gold(-82, 648)] },
  { id: 'beach-path', width: 2.2, via: [gold(0, 616), gold(-30, 780), [-40, 852]] },
  { id: 'west-stacks-path', width: 2.2, via: [root(-392, -540), root(-405, -500), root(-403, -482), root(-440, -478), root(-540, -486), root(-604, -596)] },
  { id: 'north-stacks-path', width: 2.2, via: [root(-392, -540), root(-338, -610), root(-368, -720), root(-450, -752)] },
];
/** Kütüphane adasını kıyıya bağlayan taş geçit; arazi olarak yükseltilir. */
export const CAUSEWAY = { from: root(-392, -540), to: root(-448, -592), width: 7, h: 45.5 };

/** Kişi, eşya ve yaratık durakları. `lift`: yapı işçisinin zemin üstüne koyacağı kat yüksekliği. */
export interface AnchorPlan { id: string; region: RegionId; use: 'npc' | 'item' | 'foe'; x: number; z: number; yaw?: number; lift?: number; ice?: true }
type Spot = readonly [id: string, x: number, z: number, lift?: number];
const spots = (region: RegionId, use: AnchorPlan['use'], list: readonly Spot[], ice?: true): AnchorPlan[] =>
  list.map(([id, x, z, lift]) => ({ id, region, use, x, z, ...(lift ? { lift } : {}), ...(ice ? { ice } : {}) }));

/** Ayna Koyu'nun denizi çekilince açılan durakları. Deniz yerindeyken su altındadırlar; bu yüzden kuru yer sayılan `ANCHORS`tan ayrıdırlar, `anchor()` ikisini de bulur. */
export const EBB_ANCHORS: AnchorPlan[] = carriedAll<AnchorPlan>([
  ...spots('mirrorcove', 'npc', [['sea-bed', 856, 666], ['whale', 890, 680], ['lamp', 1050, 835.6, 17]]),
  ...spots('mirrorcove', 'item', [['oda-letter-1', 903.1, 688, 7.4], ['oda-letter-2', 900.4, 693, 7], ['oda-letter-3', 906, 696, 6.7], ['oda-letter-4', 905.7, 701.5, 5]]),
  ...spots('mirrorcove', 'foe', [['hush-1', 870, 654], ['hush-2', 880, 640], ['hush-3', 896, 632], ['hush-4', 914, 636], ['hush-5', 926, 650]]),
]);

export const ANCHORS: AnchorPlan[] = carriedAll<AnchorPlan>([
  ...spots('goldenfield', 'npc', [
    ['mill', 138, 492], ['mill-step', 146, 498], ['porch', 122, 534], ['square', -8, 556], ['well', 6, 568], ['bench', -24, 548],
    ['hives', -96, 640], ['orchard', -78, 660], ['porch-pelda', -66, 636], ['wall', -50, 516], ['stream', 60, 604], ['wheat', -128, 566],
    ['gate', -2, 512], ['slope', -164, 486], ['tree', -186, 520], ['fold', -146, 462],
  ]),
  // İlk görev bir bakışta görünür: yol kıyısında usta, karşısında ot tarhı, önünde açık gök.
  { id: 'herb-bed', region: 'goldenfield', use: 'npc', x: 126.5, z: 553, yaw: 2.6 },
  // Sehra'nın geçtiği yerler; altın siluet burada, `yaw` yönüne bakar.
  ...([['goldenfield', -240.6, 449.9, 2.95], ['windteeth', -581.5, 127.5, 1.15], ['rootlibrary', -497.4, -608.05, 0.17], ['froststrait', 636, -462, 0.25], ['ashcrown', 32, -918, 0.68]] as const)
    .map(([region, x, z, yaw]): AnchorPlan => ({ id: 'trace', region, use: 'npc', x, z, yaw, ...(region === 'froststrait' && { ice: true }) })),
  { id: 'tea', region: 'goldenfield', use: 'npc', x: 123.6, z: 535.2 },
  ...spots('goldenfield', 'item', [['sunwort-1', 118, 555], ['sunwort-2', 113.5, 551.5], ['sunwort-3', 117, 547], ['oda-staff', 123.6, 555.5], ['half-drawing', 132, 540, 6.1]]),
  ...spots('goldenfield', 'foe', [['ink-hound-1', -30, 530], ['ink-hound-2', 14, 536], ['ink-hound-3', -44, 580], ['ink-hound-4', 22, 590], ['stone-sentinel', -236, 426]]),
  ...spots('observatory', 'npc', [['dome', 10, 6], ['dome-top', -10, -8, 14], /* kuzey ağzı: gök mührünün önünde ne sütun ne kaburga var */ ['sky', 2, -16]]),
  ...spots('mirrorcove', 'npc', [
    ['pier', 790, 668], ['shop', 772, 660], ['shop-roof', 769, 654, 8.4], ['boat', 796, 626], ['tavern', 790, 702], ['steps', 752, 722], ['line', 744, 734],
    ['rocks', 856, 806], ['falls', 780, 616], ['lighthouse', 1042, 828], ['lighthouse-top', 1049, 839, 17], ['garden', 1036, 840], ['terrace', 612, 682],
  ]),
  ...spots('windteeth', 'npc', [
    ['bridge', -578, 126], ['path', -548, 142], ['fire', -684, 120], ['foundry', -798.4, 160.8], ['bells', -779, 131], ['loom', -700, 100], ['rocks', -668, 96], ['ledge', -892, 212],
  ]),
  ...spots('windteeth', 'item', [['bell-clapper-1', -752, 22], ['bell-clapper-2', -866, 52], ['bell-clapper-3', -738, 224]]),
  ...spots('windteeth', 'foe', [['cliff-crane', -792.5, 141]]),
  ...spots('rootlibrary', 'npc', [
    ['door', -456, -600], ['desk', -470, -612], ['bindery', -500, -606], ['window', -510, -616, 5], ['court', -480, -642], ['stairs', -454, -634],
    ['kitchen', -500, -640], ['shelves', -486, -618, 6], ['beam', -478, -626, 9],
  ]),
  ...spots('rootlibrary', 'item', [['root-page-1', -604, -596], ['root-page-2', -450, -752], ['root-page-3', -390, -541]]),
  ...spots('rootlibrary', 'foe', [['root-mother', -480, -628]]),
  ...spots('froststrait', 'npc', [['deck', 650, -500, 7], ['cabin', 638, -497, 7], ['galley', 656, -506, 4], ['ice-hole', 706, -512]], true),
  ...spots('froststrait', 'foe', [['ice-fish-1', 612, -520], ['ice-fish-2', 690, -484], ['ice-fish-3', 676, -536], ['frost-stag', 785, -560]], true),
  ...spots('ashcrown', 'npc', [
    ['forge', 121.5, -644.5], ['camp', 108, -632], ['campfire', 114, -640], ['rocks', 142, -624], ['slope-ash', 196, -664], ['spring', 84, -604], ['ridge', 214, -722], ['dragon-side', 26, -930],
  ]),
  ...spots('ashcrown', 'foe', [['last-guardian', 0, -968], ['last-guardian-storm', 0, -968], ['last-guardian-crown', 0, -968]]),
]);

/** `id` hikâyedeki çizgi taşı ve minik hikâye kimliğiyle aynıdır; manzara noktaları `view.` ile başlar. */
export interface Discovery { id: string; kind: 'stone' | 'tale' | 'view'; region: RegionId; x: number; z: number; /** Manzarada bakılacak yer, dünyada. */ look?: Point; ice?: true }
export const DISCOVERIES: Discovery[] = carriedAll<Discovery>([
  { id: 'stone.begin', kind: 'stone', region: 'goldenfield', x: 58, z: 650 },
  { id: 'stone.breath', kind: 'stone', region: 'goldenfield', x: -216, z: 448 },
  { id: 'stone.centre', kind: 'stone', region: 'observatory', x: 12, z: 36 },
  { id: 'stone.salt', kind: 'stone', region: 'mirrorcove', x: 1056, z: 826 },
  { id: 'stone.price', kind: 'stone', region: 'mirrorcove', x: 742, z: 604 },
  { id: 'stone.gust', kind: 'stone', region: 'windteeth', x: -872, z: 44 },
  { id: 'stone.echo', kind: 'stone', region: 'windteeth', x: -804.2, z: 124.2 },
  { id: 'stone.patience', kind: 'stone', region: 'rootlibrary', x: -452, z: -648 },
  { id: 'stone.margin', kind: 'stone', region: 'rootlibrary', x: -612, z: -604 },
  { id: 'stone.cold', kind: 'stone', region: 'froststrait', x: 1040, z: -330 },
  { id: 'stone.light', kind: 'stone', region: 'froststrait', x: 850, z: -478, ice: true },
  { id: 'stone.together', kind: 'stone', region: 'ashcrown', x: 40, z: -792 },
  { id: 'tale.scarecrow', kind: 'tale', region: 'goldenfield', x: -84, z: 410 },
  { id: 'tale.bottle', kind: 'tale', region: 'mirrorcove', x: 640, z: 1004 },
  { id: 'tale.boots', kind: 'tale', region: 'windteeth', x: -530, z: 270 },
  { id: 'tale.overdue', kind: 'tale', region: 'rootlibrary', x: -360, z: -496 },
  { id: 'tale.mittens', kind: 'tale', region: 'froststrait', x: 720, z: -600, ice: true },
  { id: 'tale.kettle', kind: 'tale', region: 'ashcrown', x: 132, z: -572 },
  { id: 'view.dome', kind: 'view', region: 'observatory', x: -44, z: 14, look: teeth(-780, 120) },
  { id: 'view.golden', kind: 'view', region: 'goldenfield', x: -250, z: 436, look: gold(0, 560) },
  { id: 'view.cove', kind: 'view', region: 'mirrorcove', x: 706, z: 432, look: cove(860, 680) },
  { id: 'view.teeth', kind: 'view', region: 'windteeth', x: -574, z: 150, look: teeth(-794, 142) },
  { id: 'view.frost', kind: 'view', region: 'froststrait', x: 720, z: -330, look: frost(760, -560) },
  { id: 'view.crater', kind: 'view', region: 'ashcrown', x: -30, z: -788, look: ash(0, -960) },
]);

/** Derelerin plan çizgisi; su yüzeyi araziden çıkar. `spring`: yamaçtan ince doğar. */
export interface RiverPlan { id: string; width: number; via: Point[]; spring?: true }
export const RIVERS: RiverPlan[] = [
  { id: 'golden-stream', width: 6.5, via: [[-150, 230], [-118, 298], gold(-60, 380), gold(16, 440), gold(76, 496), gold(92, 556), gold(80, 622), gold(40, 694), gold(22, 780), gold(60, 850), [52, 868], [70, 930], [84, 1000]] },
  { id: 'cove-stream', width: 7, spring: true, via: [cove(470, 440), cove(510, 484), cove(580, 560), cove(640, 604), cove(690, 616), cove(735, 612), cove(768, 602), cove(812, 606), cove(850, 612)] },
  { id: 'root-fall', width: 6, spring: true, via: [root(-716, -722), root(-660, -690), root(-610, -668), root(-570, -654)] },
  { id: 'quiet-stream', width: 7, via: [root(-426, -524), root(-410, -494), root(-340, -462), [-270, -212], [-200, -246], [-162, -262]] },
  { id: 'frost-stream', width: 8, via: [[-116, -262], [-40, -278], [50, -250], [130, -206], frost(340, -520), frost(420, -556), frost(470, -560), frost(520, -556)] },
];
export interface LakePlan { id: string; x: number; z: number; r: number; level: number; depth: number; dark: number }
export const LAKES: LakePlan[] = [
  { id: 'spring-lake', x: -158, z: 206, r: 34, level: 45, depth: 4, dark: 0.1 },
  carried('rootlibrary', { id: 'black-water', x: -480, z: -620, r: 116, level: 43.6, depth: 7, dark: 1 }),
  { id: 'quiet-lake', x: -140, z: -262, r: 42, level: 37, depth: 6, dark: 0.3 },
];

export interface CurrentPlan { id: string; radius: number; speed: number; path: [number, number, number][]; sky?: true }
type Flight = CurrentPlan['path'];
const lofted = (id: RegionId, path: Flight): Flight => { const [dx, dz] = shiftOf(id); return path.map(([x, y, z]) => [x + dx, y, z + dz]); };
/** Kaldıran hava akımları; `sky` bölgeleri bağlayan üç gök yolu. */
export const CURRENTS: CurrentPlan[] = [
  { id: 'teeth-spiral', radius: 15, speed: 15, path: lofted('windteeth', [[-600, 128, 60], [-640, 138, 150], [-720, 160, 172], [-800, 190, 78], [-836, 214, 10], [-780, 236, -40], [-700, 226, 40]]) },
  { id: 'teeth-chimney', radius: 13, speed: 17, path: lofted('windteeth', [[-820, 108, 100], [-836, 150, 92], [-824, 196, 78], [-800, 240, 90], [-806, 285, 116]]) },
  { id: 'teeth-ring', radius: 14, speed: 16, path: lofted('windteeth', [[-690, 150, 230], [-800, 176, 262], [-900, 204, 236], [-948, 226, 140], [-928, 244, 20], [-860, 252, -30], [-760, 236, -30]]) },
  { id: 'teeth-gate', radius: 13, speed: 16, path: lofted('windteeth', [[-470, 150, 90], [-540, 176, 70], [-620, 196, 60], [-700, 206, 74], [-752, 214, 100]]) },
  { id: 'dome-lift', radius: 11, speed: 12, path: [[60, 74, 60], [72, 96, 20], [50, 122, -30], [0, 146, -56], [-60, 164, -40]] },
  { id: 'crown-lift', radius: 15, speed: 15, path: lofted('ashcrown', [[118, 160, -650], [92, 235, -705], [40, 285, -765], [-10, 325, -830], [0, 360, -890]]) },
  { id: 'sky-west', radius: 18, speed: 26, sky: true, path: [[-60, 164, -40], [-190, 204, -8], [-300, 216, 62], [-400, 214, 134], ...lofted('windteeth', [[-726, 212, 116]])] },
  { id: 'sky-south', radius: 18, speed: 26, sky: true, path: [[60, 128, 90], [96, 144, 260], [190, 138, 420], [320, 140, 450], ...lofted('mirrorcove', [[660, 116, 650], [800, 74, 660]])] },
  { id: 'sky-north', radius: 18, speed: 26, sky: true, path: [...lofted('froststrait', [[640, 70, -430], [500, 124, -440]]), [262, 172, -214], [130, 196, -300], [-60, 194, -332], [-240, 164, -346], ...lofted('rootlibrary', [[-420, 126, -624]])] },
];
export const SPAWN: Point = gold(-6, 520);
export const EDGE_WIND = { inner: 905, outer: WORLD_HALF, speed: 34 };
