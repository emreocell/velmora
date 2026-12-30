/** Parçaların çarpışma biçimleri: modeldeki `col_` yalnız basılan yüzeydir, gövde buradan gelir. */
import type { Solid } from '../../contracts';
import { partInfo } from './parts';
import { spanAt, spanLength, toWorld } from './plan';
import type { Placed, Span } from './types';

/** Parçanın kendi ölçüsünde kutu. */
type Box = readonly [x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, /** Merkezin çevresinde dönüş, radyan. */ turn?: number];
/** Kule, çuval ve fıçı. */
type Round = readonly [x: number, z: number, radius: number, y0: number, y1: number];
/** Bundan alçak basamak adımla çıkılır (`STEP_UP` 0,45). */
const RISE = 0.34;
/** Gövdenin altı toprağa bu kadar iner. */
const ROOT = 1.2;
/** Basılan köprü tahtasının kalınlığı ve boyu. */
const PLANK = 0.3, PLANK_LONG = 0.7;
/** Kirişin eğimine sarkmanın uçta kattığı kat (parabolün türevi). */
const SAG_SLOPE = 4;
/** İçinden geçilen ya da rüzgârda uçuşan parçalar. */
const SOFT = new Set(['camasir', 'salkim', 'serit', 'ag', 'can-1', 'can-2', 'kitaplar', 'aski']);

/** +z'den -z'ye çıkan merdiven: her basamak alçak bir kutu. */
const stairs = (half: number, zLow: number, zHigh: number, y0: number, y1: number): Box[] => {
  const n = Math.ceil((y1 - y0) / RISE);
  return Array.from({ length: n }, (_, i) => [-half, half, zHigh, zLow + (zHigh - zLow) * (i / n), y0 + ((y1 - y0) * i) / n, y0 + ((y1 - y0) * (i + 1)) / n]);
};
/** Kambur köprü: x boyunca dilimler. */
const hump = (half: number, reach: number, low: number, high: number, slices: number): Box[] => Array.from({ length: slices }, (_, i) => {
  const a = -reach + (2 * reach * i) / slices, b = a + (2 * reach) / slices, mid = (a + b) / 2 / reach, top = low + (high - low) * (1 - mid * mid);
  return [a, b, -half, half, Math.max(0, top - 0.6), top];
});
/** Gemi: güverte uçlara doğru yükselir ve daralır. */
const hull = (length: number, beam: number, deck: number, sheer: number, cabin: Box): Box[] => [
  ...Array.from({ length: 11 }, (_, i): Box => { const k = (i + 0.5) / 5.5 - 1, half = beam * (1 - 0.75 * Math.abs(k) ** 3), z = k * length; return [-half, half, z - length / 11, z + length / 11, 0, deck + sheer * k * k]; }), cabin,
];

/** Sarayda her col_ düğümü ayrı bir katı kutudur. */
const libraryBoxes = (name: string): Box[] => partInfo(`bolge/rootlibrary/${name}`).walk.map(([x0, x1, y0, y1, z0, z1]) => [x0, x1, z0, z1, y0, y1]);

/** Kök merdivenin iki yanındaki kalın kök basamağın bu kadar altına iner; kamera içine girmesin. */
const BEAM = 1.25, STEP_WIDE = 2, STEP_THIN = 0.6;
const beamed = (boxes: Box[]): Box[] => boxes.map(([x0, x1, z0, z1, y0, y1]) => [x0, x1, z0, z1, y1 - y0 < STEP_THIN && x1 - x0 > STEP_WIDE ? Math.max(0, y0 - BEAM) : y0, y1]);

/** Yandan çıkan taş merdiven: x boyunca `x0..x1`, `zLow`dan `zHigh`a. */
const flight = (x0: number, x1: number, zLow: number, zHigh: number, y1: number): Box[] => stairs((x1 - x0) / 2, zLow, zHigh, 0, y1).map(([a, b, z0, z1, , y]) => [a + (x0 + x1) / 2, b + (x0 + x1) / 2, Math.min(z0, z1), Math.max(z0, z1), 0, y]);
/** Değirmenin kapısı kanatların sağında kalır. */
const MILL_DOOR = 0.72;

/** Elde kurulmuş yapılar: gövde, basamaklar, sundurmanın altı ve üstü, iki kat çatı, baca. */
const CRAFTED: Record<string, readonly Box[]> = {
  'koy2/ev': [
    [-4.25, -0.4, -3.6, 2.75, 0, 4.9], [-0.4, 3.2, -2.75, 2.35, 0, 4.4], [-4.25, 0.1, 2.75, 3.85, 3, 4.9], [-0.4, 1.45, 2.35, 2.95, 0, 0.62], [-0.4, 1.45, 2.95, 3.45, 0, 0.36],
    [3.5, 4.75, -0.8, 2.6, 0, 1.3], [3.7, 4.55, -1.85, -0.95, 0, 1.2], [3.2, 4.8, -2.6, 2.6, 2.6, 3.2],
    [-3.6, 2.9, -2.8, 1.3, 4.9, 5.9], [-3.6, -0.5, 1.3, 4.1, 4.9, 6], [-2.8, -1.2, -1.2, 4.1, 6, 6.8], [-1.2, 2.4, -1.6, -0.4, 5.9, 6.7], [2.3, 3.35, -0.1, 1.2, 4.4, 7.45],
  ],
  'koy2/kucuk': [
    [-3.55, 3.45, -3.1, 3.1, 0, 3.4], [0.7, 2.8, 3.1, 3.45, 0, 0.86], [0.7, 2.8, 3.45, 3.9, 0, 0.43], [3.45, 6.4, 1, 1.4, 0, 2.1], [3.9, 5.7, 2.1, 2.8, 0, 0.62],
    [3.45, 5.5, -2.8, 3.4, 2.7, 3.2], [-3.2, 3.9, -3.4, 3.4, 3.4, 4.1], [-2.2, 2.7, -3.4, 3.4, 4.1, 5.2], [-1.1, 1.4, -3.4, 3.4, 5.2, 6.3], [2.15, 3.65, -1.4, -0.45, 3.4, 7.7],
  ],
  // Önü açık: basamaktan çıkılıp ocağın ve örsün yanına girilir.
  'koy2/atolye': [
    [-5.3, 5.15, -2.8, 2.7, 0, 0.9], [-0.45, 1.65, 2.7, 3.1, 0, 0.87], [-0.45, 1.65, 3.1, 3.8, 0, 0.59], [-0.45, 1.65, 3.8, 4.3, 0, 0.29], [-5.3, -1.85, -2.8, 2.75, 0, 4.2], [-1.85, 5.2, -2.8, -0.55, 0, 4.2],
    [2.15, 4.4, -0.55, 0.9, 0, 4.2], [-1.85, 0.25, 1.45, 2.3, 0, 1.8], [1.55, 2.2, 1.75, 2.45, 0, 1.85], [0.1, 0.6, 0.2, 0.7, 0, 1.6], [4, 4.5, 1.25, 1.75, 0, 1.8], [4.95, 5.25, 2.5, 3, 0, 4.2],
    [5.25, 6.6, -2.4, 2.85, 0, 2.8], [5.4, 7, -2.8, 3, 3.3, 3.7], [-5.5, 5.4, -3, 3, 4.2, 4.9], [-4, 5, -2.1, 1.9, 4.9, 5.9], [-3.6, -0.6, 1.9, 3.2, 4.9, 6], [-2.4, 4.4, -1.1, 0.9, 5.9, 6.6], [2.9, 4.65, -0.9, 0.5, 5.9, 8.4],
  ],
  'koy2/han': [
    [-3.6, 3.45, -3.1, 3.1, 0, 3.4], [-3.85, 3.85, -3.45, 3.45, 3.4, 6.7], [-0.8, 1.75, 3.1, 3.4, 0, 0.66], [-0.8, 1.75, 3.4, 3.85, 0, 0.47], [-0.8, 1.75, 3.85, 4.3, 0, 0.23],
    ...flight(3.45, 5.1, 3.95, -0.35, 2.98), [3.45, 5.1, -2.9, -0.35, 0, 3], [-1.4, 2.4, 3.45, 4.45, 3.6, 4.6],
    [-3.9, 3.9, -2.6, 2.6, 6.7, 7.5], [-3.4, -0.7, 2.6, 4.1, 6.7, 7.6], [-2.6, 3.8, -1.2, 1.2, 7.5, 8.5], [2.75, 3.7, -0.65, 0.5, 7.5, 9.65],
  ],
  // Dış merdivenden asmalı terasa çıkılır.
  'koy3/koy-ev': [
    [-3.3, 0.9, -2.9, -0.5, 0, 3.9], [-3.3, 1.4, -0.5, 2.7, 0, 3.9], [-1.6, -0.1, 2.7, 3, 0, 0.62], [-2.4, 0.7, 2.7, 3.3, 0, 0.36], [-1.9, 0, 3.3, 3.55, 0, 0.2],
    ...flight(1.45, 2.7, 2.05, -0.5, 2.15), [2.65, 3.05, -0.5, 0.5, 0, 2.6], [2.65, 3.05, 0.5, 1.4, 0, 1.9], [2.65, 3.05, 1.4, 2.1, 0, 1.2],
    [-0.1, 3.05, -4.15, -0.5, 0, 2.15], [2.8, 3.1, -4.15, -0.5, 2.15, 2.95], [-0.1, 3.05, -4.2, -3.9, 2.15, 2.95], [-0.15, 0.1, -4.15, -2.9, 2.15, 2.95], [2.5, 2.85, -3.9, -3.55, 2.15, 5], [2.5, 2.85, -1.1, -0.75, 2.15, 5],
    [0.3, 3.1, -4, -0.7, 5, 5.25], [-2.6, 0.6, -2.9, 1.8, 3.9, 4.7], [-1.7, -0.3, -2.9, 1.2, 4.7, 5.25],
  ],
  // Revakın altı açık: eşikten girilir, tezgâhların arkasında durulur. Üst sofanın zemini basılır, kemerlerinden uçarak girilir.
  'koy3/koy-dukkan': [
    [-4.7, 4.25, -4.3, 0, 0, 3.4], [-4.6, 3.45, 0, 2.7, 0, 0.32], [-1.35, 0.95, 2.7, 3.35, 0, 0.3], [-1.25, 0.9, 3.35, 3.85, 0, 0.14], [-4.65, -4.1, 0, 2.5, 0, 0.9], [2.9, 3.45, 0, 2.5, 0, 0.9],
    [-4.1, -1.4, 2, 2.75, 0, 0.95], [0.45, 3, 2, 2.75, 0, 0.95], [-4.65, -4.1, 1.8, 2.5, 0.9, 3], [-4.65, -4.1, 0, 0.4, 0.9, 3], [2.4, 3.45, 1.8, 2.5, 0.9, 3], [2.9, 3.45, 0, 0.4, 0.9, 3],
    [-4.1, -3.5, 2, 2.5, 0.9, 3], [-2.1, -1.4, 2, 2.55, 0.9, 3], [0.45, 1.1, 2, 2.55, 0.9, 3], [-1.4, -0.65, 0.95, 1.55, 0.3, 1.2], [-4, -3.25, 3.1, 3.7, 0, 0.42], [3, 3.7, 3.7, 4.2, 0, 0.42], [2, 2.75, -5, -4.5, 0, 0.7],
    [-3.4, 2.9, 2.7, 3.8, 2.85, 3.1], [-5, 4.3, -4.6, -2.7, 3.4, 3.9], [-5, -2.9, -2.7, 2.5, 3.2, 3.9], [-2.9, 3.6, -2.8, 0.5, 3, 6.7], [-2.9, 3.6, 0.5, 2.1, 3, 4.22], [-2.9, 3.6, 2.1, 2.7, 3, 4.9], [-2.9, -2.5, 0.5, 2.7, 3, 4.9], [3.1, 3.6, 0.5, 2.7, 3, 6.7], [-2.8, 3.7, -2.8, 2.8, 6.7, 7.1], [-2.8, 3.7, -1.9, 1.9, 7.1, 7.7], [-2.8, 3.7, -0.9, 0.9, 7.7, 8.4], [-2.2, -1.3, 0.15, 1.05, 7.7, 9],
  ],
  'koy3/dis-ev': [
    [-2.75, 3, -2.6, 2.2, 0, 5], [-2.1, 1.7, 2.2, 5.35, 0, 1.5], [-2.75, -2.1, 3.1, 5.3, 0, 1.17], [-3.4, -2.75, 3.2, 5.25, 0, 0.87], [-4, -3.4, 3.3, 5.2, 0, 0.58], [-4.65, -4, 3.3, 5.2, 0, 0.29], [1.2, 1.45, 2.2, 4.9, 1.5, 2.4],
    [-3.3, 3.4, -2.4, 2.7, 5, 7.3], [-0.4, 2.8, 2.7, 4.45, 5, 7.3], [-4.95, -3.3, -2.2, 2.6, 4.95, 5.3], [-4.95, -4.8, -2.2, 2.6, 5.3, 6.2],
    [-4.1, 4.1, -4.5, 4.1, 7.3, 7.7], [-4.1, 4.1, -3.2, 3.4, 7.7, 8.6], [-4.1, 4.1, -2.2, 2.4, 8.6, 9.8], [-4.1, 4.1, -1.2, 1.6, 9.8, 11.2], [-4.4, 4.2, -0.2, 0.7, 11.2, 12.2],
  ],
  // Kaidenin kemeri içeri girilir bir göz; çanın katı açık.
  'koy3/dis-can': [
    [-2.4, -0.5, -2.35, 2.35, 0, 3], [0.8, 2.4, -2.35, 2.35, 0, 3], [-0.5, 0.8, -2.35, -1.1, 0, 3], [-0.5, 0.8, -1.1, 2.35, 2.25, 3], [-2.6, 2.6, -2.6, 2.6, 3, 3.6],
    ...([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([i, j]): Box => [i * 1.78 - 0.28, i * 1.78 + 0.28, j * 1.78 - 0.28, j * 1.78 + 0.28, 3.6, 7.4]),
    [-3.1, 3.1, -3.1, 3.1, 7.3, 7.9], [-2.2, 2.2, -2.2, 2.2, 7.9, 8.8], [-1.3, 1.3, -1.3, 1.3, 8.8, 10.2], [-1.9, 1.9, -1.9, 1.9, 10.2, 10.8], [-1, 1, -1, 1, 10.8, 12.1], [-0.4, 0.4, -0.4, 0.4, 12.1, 13.4],
  ],
  'koy2/degirmen': [
    [-1.2, 1.2, 3.3, 4.15, 0, 1.38, MILL_DOOR], [-1.2, 1.2, 4.15, 4.6, 0, 1.02, MILL_DOOR], [-1.2, 1.2, 4.6, 5, 0, 0.68, MILL_DOOR], [-1.2, 1.2, 5, 5.35, 0, 0.34, MILL_DOOR],
  ],
};
const ROUNDS: Record<string, readonly Round[]> = {
  'koy2/ev': [[-4.75, 0.95, 0.38, 0, 0.95]], 'koy2/kucuk': [[-3.95, 1.3, 0.33, 0, 0.9]], 'koy2/atolye': [[-5.7, -1, 0.35, 0, 0.95]],
  'koy2/han': [[-1.35, 3.45, 0.4, 0, 0.7], [2.35, 3.45, 0.4, 0, 0.7], [-0.25, -3.5, 0.3, 0, 0.9], [0.6, -3.55, 0.35, 0, 0.9]],
  'koy2/degirmen': [[0, 0, 3.55, 0, 4.5], [0, 0, 4.35, 4.5, 4.75], [0, 0, 3.3, 4.75, 8.6], [0, 0, 3.4, 8.6, 9.3], [0, 0, 1.9, 9.3, 10.8], [0, 0, 0.7, 10.8, 12.1], [3.95, 0.05, 0.55, 0, 1.6], [4.4, 1.05, 0.45, 0, 1.3]],
  'koy3/koy-dukkan': [[3.75, -1.4, 1, 0, 5.4], [3.75, -1.4, 1.1, 5.4, 5.9], [4, 0.75, 0.35, 0, 0.8], [4.2, 2.7, 0.38, 0, 0.8], [-5.25, -2.4, 0.35, 0, 0.8]],
  'koy3/dis-ev': [[-4.1, -0.95, 0.5, 0, 1.4], [2.9, -3, 0.45, 0, 1.1], [3.55, -1, 0.4, 0, 0.5]],
  'koy3/dis-can': [[0, 0, 1.15, 4.4, 6.6], [-2.4, -2.1, 0.7, 0, 1.4], [1.7, -2.8, 0.55, 0, 1.5], [-3.4, 0.95, 0.45, 0, 1.3], [-2.2, 2.2, 0.55, 0, 1], [2.8, -2.5, 0.55, 0, 0.7]],
};

const SHAPES: Record<string, readonly Box[]> = {
  ...CRAFTED,
  'koy/kopru': hump(1.1, 4.1, 0, 1.5, 15),
  'koy/merdiven-3': stairs(1.26, 0.63, -0.63, 0, 0.56), 'koy/merdiven-6': stairs(1.26, 1.26, -1.26, 0, 1.13),
  'koy/harabe-kemer': [[-2.4, -1.15, -0.55, 0.55, 0, 3.3], [1.15, 2.4, -0.55, 0.55, 0, 3.3], [-1.9, 1.9, -0.45, 0.45, 3.3, 4.2]],
  'koy/duvar-kapi': [[-1.65, -0.85, -0.3, 0.3, 0, 1], [0.85, 1.65, -0.3, 0.3, 0, 1]],
  'koy/duvar-yikik': [[-1.6, -0.8, -0.3, 0.3, 0, 0.95], [0.8, 1.55, -0.3, 0.3, 0, 0.95]],
  'koy/duvar-kose': [[-1, 1, -0.3, 0.3, 0, 1], [0.35, 1, -2.1, 0.3, 0, 1]],
  'koy/mabet': [[-1.5, 1.5, -1.3, 1.3, 0, 0.35], [-0.5, 0.5, -0.5, 0.5, 0.35, 1.5], [-1.2, -0.8, -1, -0.6, 0.3, 2.7], [0.8, 1.2, -1, -0.6, 0.3, 2.7]],
  'koy/fener': [[-0.55, 0, -0.27, 0.27, 0, 3.2]],
  'bolge/mirrorcove/merdiven': [...stairs(1.2, 2.6, -2.6, 0, 3.07), [-1.5, -1.2, -2.7, 0.4, 0, 2.6], [1.2, 1.5, -2.7, 0.4, 0, 2.6]],
  'bolge/mirrorcove/gecit': [[-3, -2, -0.85, 0.85, 0, 4.2], [2, 3, -0.85, 0.85, 0, 4.2], [-3, 3, -0.85, 0.85, 3.7, 4.27]],
  'bolge/mirrorcove/iskele': [[-1.18, 1.18, -3.3, 3.3, 0.5, 0.82]],
  'bolge/mirrorcove/teras': [[-3.05, 3.05, -2.55, 2.6, 0, 2.19]],
  'bolge/mirrorcove/deniz-feneri': [[-2.2, 2.2, -2.2, 2.2, 0, 0.5], [-1.5, 1.5, -1.5, 1.5, 0.5, 7.3], [-1.68, 1.68, -1.68, 1.68, 7.2, 7.69], /* camın çevresi: ne kahraman ne kamera girer */ [-0.9, 0.9, -0.9, 0.9, 7.69, 10.4]],
  'bolge/windteeth/dogal-kemer': [[-9, -4.4, -2.4, 2.4, 0, 8.8], [4.6, 8.7, -2.4, 2.4, 0, 8.8], [-7.4, 7.4, -1.7, 1.7, 9.3, 12]],
  'bolge/windteeth/dis-1': [[-4.6, 4.7, -4.3, 4.2, 0, 8], [-3.6, 5, -3.6, 3.5, 8, 13.4], [-1.7, 4.4, -2.5, 2.6, 13.4, 15]],
  'bolge/windteeth/dis-2': [[-4.4, 5, -4.1, 3.9, 0, 8], [-2.4, 5.8, -3.4, 3.3, 8, 13.4], [-0.4, 5.6, -2.6, 2.6, 13.4, 15]],
  'bolge/rootlibrary/uzak-kule-1': libraryBoxes('uzak-kule-1'),
  'bolge/rootlibrary/uzak-kule-2': libraryBoxes('uzak-kule-2'),
  'bolge/rootlibrary/uzak-kule-3': libraryBoxes('uzak-kule-3'),
  'bolge/rootlibrary/dev-kitap': libraryBoxes('dev-kitap'),
  'bolge/rootlibrary/cam-fener': libraryBoxes('cam-fener'),
  'bolge/rootlibrary/avlu-tasi': libraryBoxes('avlu-tasi'),
  'bolge/rootlibrary/kok-gecit': beamed(libraryBoxes('kok-gecit')),
  'bolge/rootlibrary/saray': libraryBoxes('saray'),
  'bolge/rootlibrary/dev-govde': libraryBoxes('dev-govde'),
  'bolge/rootlibrary/gotik-kemer': [[-2.5, -1.6, -0.6, 0.6, 0, 4.2], [1.6, 2.5, -0.6, 0.6, 0, 4.2], [-1.7, 1.7, -0.4, 0.4, 5.4, 7.3]],
  'bolge/rootlibrary/kok-merdiven': stairs(1.13, 3.24, -3.24, 0.1, 3.64),
  'bolge/rootlibrary/kok-kopru': hump(0.8, 5, 0.6, 2.4, 19),
  'bolge/rootlibrary/sahanlik': [[-2.75, 2.75, -1.48, 1.48, 0, 0.5]],
  'bolge/rootlibrary/govde': [[-3.4, 3.4, -3.4, 3.4, 0, 13], [-5.2, 5.2, -2, 2, 0, 1.2], [-2, 2, -5.2, 5.2, 0, 1.2]],
  'bolge/rootlibrary/yikik-duvar': [[-3, -1, -0.45, 0.45, 0, 2.7], [-1, 1.2, -0.45, 0.45, 0, 1.5], [1.2, 2.9, -0.45, 0.45, 0, 0.7]],
  'bolge/froststrait/buz-kemeri': [[-10.4, -5.6, -2.7, 2.7, 0, 8], [5, 9.7, -2.7, 2.7, 0, 8], [-8, 8, -1.9, 1.9, 8.8, 12]],
  'bolge/froststrait/gemi-1': hull(9.7, 2.65, 3.28, 1.28, [-1.46, 1.46, -7.5, -4.5, 3.3, 4.89]),
  'bolge/froststrait/gemi-2': hull(11.2, 2.48, 2.95, 1.14, [-1.46, 1.46, -8.4, -5.4, 3, 4.56]),
  'bolge/froststrait/kirik-direk': [[-0.4, 0.4, -0.4, 0.4, 0, 4.4]],
  'bolge/observatory/merdiven': stairs(1.96, 3.8, -3.8, 0.2, 3.96),
  'bolge/observatory/gok-aleti': [[-1.22, 1.21, -1.2, 1.2, 0, 1.38], [-0.3, 0.3, -0.3, 0.3, 1.38, 4.6]],
  'bolge/observatory/tas-cember': [[-6, 6, -6, 6, 0, 0.49], [-7.2, 7.2, -3.4, 3.4, 0, 0.49], [-3.4, 3.4, -7.2, 7.2, 0, 0.49]],
  'bolge/observatory/yarik-kubbe': [[-5.6, 5.6, -5.6, 5.6, 0, 0.56], [-6.8, 6.8, -3.2, 3.2, 0, 0.56], [-3.2, 3.2, -6.8, 6.8, 0, 0.56], ...Array.from({ length: 10 }, (_, i): Box => {
    const a = (i / 10) * Math.PI * 2, x = Math.sin(a) * 5.7, z = Math.cos(a) * 5.7; return [x - 0.42, x + 0.42, z - 0.42, z + 0.42, 0.56, 6.6];
  })],
};

/** Tablo yoksa: gövde tabandan, üstü siluet kesitlerinden örülür. */
function autoShape(part: string): Box[] {
  const { foot, slices, max } = partInfo(part), tall = max[1], body: Box = [...foot, 0, tall < 2.5 ? tall * 0.92 : tall * 0.5];
  if (tall < 2.5) return [body];
  const middle = slices.find((s) => s[0] >= tall * 0.54)!, upper = slices.find((s) => s[0] >= tall * 0.8)!;
  return [body, [middle[1], middle[2], middle[3], middle[4], tall * 0.5, tall * 0.72], [upper[1], upper[2], upper[3], upper[4], tall * 0.72, tall * 0.9]];
}

export const hasShape = (part: string): boolean => part in SHAPES;
export const isSoft = (part: string): boolean => SOFT.has(part.slice(part.lastIndexOf('/') + 1));

export function solidsOf(p: Placed): Solid[] {
  if (isSoft(p.part)) return [];
  const span = (y0: number, y1: number): Pick<Solid, 'bottom' | 'top'> => ({ bottom: p.y + (y0 > 0 ? y0 * p.scale[1] : -ROOT), top: p.y + y1 * p.scale[1] });
  const boxes = (SHAPES[p.part] ?? autoShape(p.part)).map(([x0, x1, z0, z1, y0, y1, turn = 0]): Solid => {
    const u = (x0 + x1) / 2, v = (z0 + z1) / 2, c = Math.cos(turn), s = Math.sin(turn), [x, z] = toWorld(p, u * c + v * s, v * c - u * s);
    return { x, z, ...span(y0, y1), halfX: Math.abs((x1 - x0) * p.scale[0]) / 2, halfZ: Math.abs((z1 - z0) * p.scale[2]) / 2, yaw: p.yaw + turn };
  });
  return [...boxes, ...(ROUNDS[p.part] ?? []).map(([u, v, radius, y0, y1]): Solid => { const [x, z] = toWorld(p, u, v); return { x, z, ...span(y0, y1), radius: radius * p.scale[0] }; })];
}

/** Köprünün yürünen yüzü; dik yerde basamak basamak. */
export function spanSolids(span: Span): Solid[] {
  const climb = Math.abs(span.b[1] - span.a[1]) + SAG_SLOPE * span.sag, n = Math.ceil(Math.max(spanLength(span) / PLANK_LONG, climb / RISE)), yaw = -Math.atan2(span.b[2] - span.a[2], span.b[0] - span.a[0]), flat = Math.hypot(span.b[0] - span.a[0], span.b[2] - span.a[2]);
  return Array.from({ length: n }, (_, i) => { const [x, y, z] = spanAt(span, (i + 0.5) / n); return { x, z, bottom: y - PLANK, top: y, halfX: flat / n / 2 + 0.05, halfZ: span.width / 2, yaw }; });
}
