/** Rüzgâr Dişleri: bulutların üstünde yedi kaya, ip köprüler, çan kuleleri ve kayaya tüneyen kulübeler. */
import { BRIDGES } from '../../layout';
import type { Place, PlaceMore, SiteData, Tones, Tree } from '../types';
import { drawn } from './moved';
import { DYES, ropeDress, ropeSpan } from './ropeway';
import { from, onto } from './terrace';

/** Çoban yolu bu köprünün başının altından geçer. */
const OVER_ROAD = 'shelf__mesa-village';
const ROPES = BRIDGES.filter((b) => b.kind === 'rope').map((b) => ropeSpan(drawn('windteeth', b.a), drawn('windteeth', b.b), b.id === OVER_ROAD));
const ropes = (ids: readonly number[]): { spans: SiteData['spans']; hung: Place[] } => ({ spans: ids.map((i) => ROPES[i]!), hung: ids.flatMap((i) => ropeDress(ROPES[i]!, i * 3)) });
const VILLAGE = ropes([0, 1, 2]), BELLS = ropes([3, 4, 5]), NORTH = ropes([6]);

const CRAG_ROOT = 0.9;
type Hut = 1 | 2 | 3;
/** Üç kulübe: arduvazın tonu ve boyu. Yan yana aynısı konmaz. */
const HUT: Record<Hut, { s: number; tones: Tones }> = { 1: { s: 0.84, tones: ['#ffffff'] }, 2: { s: 0.79, tones: ['#c9d8c4'] }, 3: { s: 0.88, tones: ['#dcc3d2'] } };
const bell = (x: number, z: number, to: readonly [number, number], s: number, roof: string, up = 0): Place => ['koy3/dis-can', x, z, to, { s, up, tones: [roof] }];
/** Kulübenin önüne bırakılanlar. */
const PORCH: Record<Hut, readonly Place[]> = {
  1: [['koy/fici', 2.8, 3, 0, { s: 0.8 }], ['koy/sandik', 3.7, 2.6, 14, { s: 0.75 }], ['koy/camasir', -6, -0.6, 86, { s: 0.9 }]],
  2: [['koy/sandik', 2.9, 2.9, -16, { s: 0.8 }], ['koy/sandik', 2.8, 2.9, 12, { s: 0.6, up: 0.56 }], ['koy/fici', 3.9, 2.4, 0, { s: 0.75 }]],
  3: [['koy/fici', 2.8, 3.1, 0, { s: 0.85 }], ['koy/fici', 3.6, 2.6, 0, { s: 0.7 }], ['koy/kovanlar', 5.4, -0.4, 200, { s: 0.85 }]],
};
const hut = (kind: Hut, x: number, z: number, to: readonly [number, number], porch = PORCH[kind]): Place => ['koy3/dis-ev', x, z, to, { ...HUT[kind], with: porch }];
/** Çanlar kayasında açı (doğudan güneye) ve ortadan uzaklık. */
const RIM = (turn: number, r = 17.6): readonly [number, number] => [-794 + Math.cos((turn * Math.PI) / 180) * r, 142 + Math.sin((turn * Math.PI) / 180) * r];
/** Kaya çıkıntısına tüneyen kulübe: kaya, önünde taş merdiven, üstünde ev. */
function crag(kind: Hut, at: readonly [number, number], facing: number, ground: number, lift: number): Place[] {
  const tall = (lift + CRAG_ROOT) / 15;
  return onto(at, facing, ground, [
    ['dis-1', -2.4, 0, 0, { up: -CRAG_ROOT, s: [1.85, tall, 2.05] }],
    ['bolge/observatory/merdiven', 1.4, 8.6, 0, { up: -0.22, s: [0.66, (lift + 0.24) / 3.96, 1] }],
    ['koy3/dis-ev', 0, -1.7, 0, { ...HUT[kind], up: lift - 0.08 }],
    ['koy/fici', 3.2, 1.9, 0, { up: lift - 0.05, s: 0.7 }], ['koy/fener', 3.4, 3.4, 150, { up: lift - 0.1, s: 0.8 }],
  ]);
}
const lamps = (list: readonly (readonly [number, number, number])[]): Place[] => list.map(([x, z, f]) => ['koy/fener', x, z, f]);
/** Rüzgâr direği: çanlı askı ve iki yanında uzun kurdeleler. */
function pennant(x: number, z: number, facing: number, y: number, dye: number, tall = 2.1): Place[] {
  const more = (k: number): PlaceMore => ({ y: y + 2.5 * tall - 1.49 * 2.3, held: true, s: [2.6, 2.3, 2.6], tint: DYES[(dye + k) % DYES.length]! });
  return [['aski', x, z, facing, { s: [1.5, tall, 1.2] }], ['serit', ...from([x, z], facing, 0, 1.35), facing + 40, more(0)], ['serit', ...from([x, z], facing, 0, -1.35), facing + 40, more(2)]];
}
const teeth = (list: readonly (readonly [kind: 1 | 2, x: number, z: number, facing: number, wide: number, tall: number])[]): Place[] => list.map(([kind, x, z, facing, wide, tall]) => [`dis-${kind}`, x, z, facing, { up: -1.2, s: [wide, tall, wide] }]);
const scrub = (list: readonly (readonly [number, number, number])[]): Tree[] => list.map(([x, z, s], i) => [i % 3 === 1 ? 'windlow' : i % 3 === 2 ? 'heath' : 'windbent', x, z, s]);
const SITE = { region: 'windteeth', set: 'bolge/windteeth', wear: 0.75 } as const;

export const WINDTEETH: readonly SiteData[] = [
  {
    ...SITE, id: 'ruzgar-esigi', centre: [-556, 128], radius: 26,
    paths: [[2.2, [-581, 125], [-572, 126], [-560, 133], [-548, 141]]], open: [[-578, 126, 4], [-548, 142, 3], [-572, 142, 3]], blooms: [[-560, 144, 4], [-552, 114, 4]],
    trees: scrub([[-576, 115, 0.8], [-542, 118, 0.7], [-553, 104, 0.7], [-538, 134, 0.6], [-568, 141, 0.55], [-548, 152, 0.7]]),
    places: [
      hut(1, -553.6, 117, [-560, 122]), hut(2, -544, 128, [-552, 136]), hut(3, -562, 148, [-566, 138], []), ...teeth([[1, -553, 108, 40, 0.85, 0.9], [2, -536, 122, 150, 0.7, 0.5]]),
      ...pennant(-574, 134, 90, 160, 1), ...lamps([[-574, 121.6, 20], [-552, 137.4, 190]]), ['koy/sandik', -572.6, 130.8, 12], ['koy/fici', -571.4, 131.6], ['koy/saman-arabasi', -556, 146, 60],
    ],
  },
  {
    ...SITE, id: 'ruzgar-koyu', centre: [-684, 112], radius: 42, trample: 0.12, wear: 0.62,
    paths: [[2.4, [-646, 117], [-660, 119], [-676, 121]], [2.4, [-692, 121], [-706, 124], [-724, 123]], [2.2, [-686, 113], [-694, 104], [-703, 92], [-706.6, 83]], [1.8, [-678, 113], [-670, 104], [-668, 97]]],
    open: [[-684, 120, 5.5], [-700, 100, 2.6], [-668, 96, 2.6]], blooms: [[-673, 134, 4.4], [-655, 106, 4], [-714, 104, 4], [-695, 90, 4], [-704, 134, 4], [-676, 106, 3.4], [-691, 112, 3], [-664, 126, 3], [-662, 92, 4]],
    trees: scrub([[-672, 86, 0.8], [-696, 82, 0.7], [-714, 95, 0.7], [-716, 133, 0.7], [-702, 143, 0.75], [-680, 146, 0.7], [-664, 141, 0.7], [-648, 126, 0.6], [-651, 104, 0.6], [-676, 131, 0.5], [-660, 90, 0.7], [-672, 108, 0.55], [-700, 112, 0.6], [-654, 126, 0.55], [-692, 86, 0.6]]),
    places: [
      ...crag(3, [-683, 90], 0, 165.6, 4.6), ...crag(2, [-694, 140], 172, 165.7, 3),
      hut(1, -658, 131, [-676, 122]), hut(2, -656, 116.6, [-664, 121]), hut(3, -713, 114, [-702, 118]), hut(1, -657, 99, [-664, 106]), hut(2, -674, 141, [-679, 128]), hut(1, -710, 133, [-704, 125]),
      ['bolge/ashcrown/ocak', -686.4, 121.4, 0, { s: 0.85 }],
      ['koy/sandik', -690, 120.4, 60, { s: [1.3, 0.6, 0.8] }], ['koy/sandik', -686.6, 125.4, 6, { s: [1.3, 0.6, 0.8] }], ['koy/fici', -680, 122.4, 0, { s: 0.7 }],
      ['koy/kuyu', -672, 113.6, 40, { s: 0.95 }], ['koy/pazar', -697.6, 113.6, [-692, 119]], ['koy/camasir', -704, 101, 70], ['koy/sandik', -699, 96, 20], ['koy/fici', -701.4, 96.4],
      ...pennant(-664, 114.6, 0, 165.8, 1), ...pennant(-704, 128.4, 0, 165.6, 3), ...pennant(-689, 104, 90, 166.3, 4),
      ...teeth([[2, -670, 82, 20, 0.95, 1.05], [1, -719, 100, 200, 0.8, 0.85], [2, -684, 148, 80, 0.6, 0.4]]),
      ...lamps([[-650, 113.6, 200], [-676, 116.4, 30], [-691.4, 116.4, 150], [-720, 119.6, 20], [-702, 87, 250]]), ...VILLAGE.hung,
    ],
    spans: VILLAGE.spans,
    runs: [
      { part: 'koy/duvar', step: 3, path: [[-661, 87], [-652, 92], [-646, 100], [-645, 108]], swap: { 3: 'koy/duvar-yikik' } }, { part: 'koy/duvar', step: 3, path: [[-648.5, 124], [-651.5, 131], [-656, 137.5], [-664.5, 142.5], [-672, 146.5]], swap: { 5: 'koy/duvar-yikik' } },
      { part: 'koy/duvar', step: 3, path: [[-721, 129], [-716, 135.5], [-706.5, 142]] }, { part: 'koy/duvar', step: 3, path: [[-677, 79], [-690, 78.6], [-699, 81]] },
      { part: 'koy/cit', step: 3, path: [[-650, 109], [-659, 110], [-664, 108]] }, { part: 'koy/cit', step: 3, path: [[-668, 126], [-666, 136], [-668, 141]] }, { part: 'koy/cit', step: 3, path: [[-719, 106], [-712, 104], [-708, 99]] }, { part: 'koy/cit', step: 3, path: [[-706, 137], [-700, 130]] },
    ],
  },
  {
    ...SITE, id: 'kuzey-can', centre: [-752, 22], radius: 27,
    paths: [[2.2, [-735, 44], [-742, 36], [-750, 26]], [2.2, [-756, 24], [-768, 28], [-782, 30]]], open: [[-752, 22, 5]], blooms: [[-744, 14, 4], [-762, 38, 4]],
    trees: scrub([[-762, 8, 0.8], [-730, 17, 0.7], [-772, 18, 0.7], [-758, 44, 0.7], [-732, 28, 0.6], [-746, 4, 0.7]]),
    places: [
      bell(-754.6, 16.6, [-746, 20], 0.95, '#ffffff', 0.25), hut(3, -764, 14, [-758, 24]), hut(1, -739, 24, [-745, 32]), hut(2, -736.5, 10, [-745, 18], []), ...pennant(-760, 31, 0, 186, 2), ...pennant(-741.6, 38.6, 0, 185.6, 0),
      ...teeth([[1, -746, 6, 100, 0.85, 1.15], [2, -768, 42, 30, 0.7, 0.55]]), ...lamps([[-746, 28.6, 210], [-770, 31.6, 160]]), ['koy/sandik', -748, 18.4, 25], ['koy/fici', -747, 19.6], ...NORTH.hung,
    ],
    spans: NORTH.spans,
  },
  {
    // Ortası turna dövüşünün meydanı: yapılar 22 m'nin dışında, uçurumun kenarında, dört köprü yolunun arasında durur; açık yanlarda yalnız çan askıları vardır.
    ...SITE, id: 'canlar', centre: [-794, 142], radius: 34, trample: 0.25,
    paths: [[2.4, [-766, 134.4], RIM(343)], [2.2, [-777.4, 166], RIM(55)], [2.2, [-813, 119], RIM(230)], [2.2, [-819, 158], RIM(148)]],
    open: [[-794, 142, 6]], arena: [[-794, 142, 20, 0.42]], blooms: [[...RIM(5, 24), 3.4], [...RIM(43, 23), 3], [...RIM(160, 24), 3.4], [...RIM(290, 26), 3]],
    trees: scrub([[...RIM(289, 27), 0.7], [...RIM(3, 25), 0.65], [...RIM(43, 25), 0.7], [...RIM(161, 25), 0.7], [...RIM(174, 28.5), 0.6], [...RIM(222, 28), 0.7], [...RIM(110, 28), 0.7]]),
    places: [
      bell(...RIM(129, 26), RIM(129), 1.15, '#ffffff', 0.35), ['dogal-kemer', ...RIM(265, 27), 185, { up: -1, s: [1, 1.05, 1.15] }],
      // Çan dökümhanesi: ocak, örs, henüz asılmamış çanlar.
      ['bolge/ashcrown/ocak', ...RIM(97, 23.8), RIM(97)], ['bolge/ashcrown/ors', ...RIM(102, 21.2), 60], ['can-2', ...RIM(106, 23.6), 20, { s: 0.8 }], ['can-1', ...RIM(103, 25.2), 70], ['can-1', ...RIM(90, 23.4), 10, { s: 0.75 }],
      ['aski', ...RIM(76, 24), 74, { s: [1.5, 1.5, 1.6] }], ['koy/sandik', ...RIM(87, 22), 30], ['koy/fici', ...RIM(86.4, 23.4)], ['koy/saman-arabasi', ...RIM(212, 26), 40],
      hut(3, ...RIM(19, 25.6), RIM(19), []), hut(1, ...RIM(191, 25.6), RIM(191), PORCH[1].slice(0, 2)),
      ...pennant(...RIM(329, 24), 31, 175.8, 1), ...pennant(...RIM(165, 24), 15, 176, 3), ...pennant(...RIM(244, 24), 116, 176, 0),
      ...teeth([[2, -815, 170, 60, 0.7, 0.6], [1, ...RIM(37, 30), 10, 0.75, 0.8]]), ...lamps([[...RIM(351, 24), 30], [...RIM(48, 24), 200], [...RIM(154, 24), 120], [...RIM(222, 24), 40]]), ...BELLS.hung,
    ],
    spans: BELLS.spans,
    runs: [
      // Batı kulübesinin iki yanında düzlükte kal. Temelin arkasında uçurum var.
      { part: 'koy/duvar', step: 3, path: [[-819, 121], [-820, 126.5], [-821, 132]] },
      { part: 'koy/duvar', step: 3, path: [[-820, 142], [-820, 147], [-821, 155]], swap: { 0: 'koy/duvar-yikik' } },
      { part: 'koy/duvar', step: 3, path: [[-807, 176], [-797.75, 175.75], [-791, 172.25]] }, { part: 'koy/duvar', step: 3, path: [[-768.25, 139.75], [-768.75, 147.75]] },
    ],
  },
  {
    ...SITE, id: 'yuksek-can', centre: [-866, 52], radius: 25,
    paths: [[2.2, [-850, 72], [-858, 64], [-864, 55]], [2.2, [-846, 47], [-856, 50], [-863, 52]], [1.8, [-868, 49], [-872, 45]]], open: [[-866, 52, 5], [-872, 44, 3]], blooms: [[-878, 56, 4], [-856, 40, 4]],
    trees: scrub([[-880, 44, 0.7], [-862, 34, 0.7], [-884, 62, 0.7], [-850, 38, 0.6], [-870, 70, 0.7]]),
    places: [
      bell(-871, 58.6, [-864, 50], 1.02, '#dcc3d2', 0.45), hut(2, -856, 57, [-862, 50]), ['dogal-kemer', -872, 38, 14, { up: -1, s: [0.95, 0.9, 1.1] }], ...pennant(-855, 65, 90, 211.8, 4), ...pennant(-852, 44.6, 0, 212, 1),
      ...teeth([[1, -885, 52, 130, 0.8, 1.1]]), ...lamps([[-860, 60, 220], [-856, 46.6, 0]]), ['koy/sandik', -861, 45.4, 40], ['koy/fici', -862.4, 44.8, 0, { s: 0.8 }],
    ],
  },
  {
    ...SITE, id: 'guney-can', centre: [-738, 224], radius: 25,
    paths: [[2.2, [-754, 201], [-748, 210], [-740, 221]]], open: [[-738, 224, 5]], blooms: [[-728, 218, 4], [-748, 230, 4]],
    trees: scrub([[-728, 236, 0.75], [-752, 236, 0.7], [-722, 214, 0.6], [-742, 208, 0.6], [-756, 224, 0.7], [-732, 248, 0.7]]),
    places: [
      bell(-734, 229.6, [-740, 221], 0.95, '#c9d8c4'), hut(1, -748, 219, [-743, 214]), hut(3, -728, 212, [-735, 218]), hut(2, -744, 240, [-741, 231]), ...pennant(-745, 205.6, 90, 158.2, 2), ...teeth([[2, -722, 230, 160, 0.8, 0.9], [1, -758, 232, 20, 0.6, 0.6]]),
      ...lamps([[-749, 206.4, 50], [-742, 226.4, 120]]), ['koy/kovanlar', -732, 240, 190], ['koy/kovanlar', -729, 241, 170], ['koy/sandik', -736.6, 217, 15],
    ],
  },
  {
    ...SITE, id: 'ucurtmalar', centre: [-890, 206], radius: 29,
    paths: [[2.2, [-865, 189], [-874, 196], [-884, 204], [-891, 211]]], open: [[-892, 212, 5], [-884, 202, 4]], blooms: [[-900, 200, 4], [-880, 216, 4]],
    trees: scrub([[-872, 210, 0.7], [-906, 214, 0.7], [-888, 186, 0.7], [-896, 228, 0.7], [-874, 226, 0.6]]),
    places: [
      hut(3, -884, 194, [-882, 202]), hut(1, -902, 208, [-895, 212]), hut(2, -879, 220, [-886, 214]),
      ...pennant(-893, 219, 0, 194, 1, 3), ...pennant(-899, 217, 20, 193.6, 3, 2.4), ...pennant(-886, 221, -20, 194.4, 4, 2.6), ...pennant(-896, 203.6, 60, 193.8, 0, 2.6), ...pennant(-873, 201, 90, 194.2, 2, 2.2),
      ...teeth([[2, -908, 196, 200, 0.85, 1], [1, -902, 230, 80, 0.65, 0.6]]), ...lamps([[-876, 193, 60], [-888, 208, 200]]), ['koy/sandik', -888.6, 216.6, 30], ['koy/camasir', -902, 218, 20], ['koy/fici', -887.4, 217.6, 0, { s: 0.8 }],
    ],
  },
];
