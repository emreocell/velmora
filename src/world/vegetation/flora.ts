/** Hangi bölgede ne biter? Ot, yer bitkisi, ağaç, çalı ve kaya karışımları; yoğunluk haritadan, tür buradan gelir. */
import type { RegionId } from '../../contracts';
import type { LandLayer } from './land';
import type { RockLook } from './rocks';
import type { TreeKind } from './treeShape';

/** Çayır otu. height metre, dense yoğunluk çarpanı, oat uzun yulaf payı. */
export interface Grass { height: number; width: number; droop: number; dense: number; oat: number }
/** yaban.webp karosu: boy ve en (m), metrekareye olasılık, öbek boyu (m), bittiği katmanlar. */
export interface Wild { tile: number; height: number; width: number; chance: number; patch: number; on: readonly LandLayer[] }
/** [tür, ağırlık, en küçük, en büyük ölçek] */
type Mix<K> = readonly (readonly [K, number, number, number])[];
interface Flora {
  grass: Grass; wild: readonly Wild[]; flowers: number;
  /** Gelincik, peygamber çiçeği, papatya ve öbür türlerin payı. */ bloom: readonly [number, number, number, number];
  /** Ağaç haritası 1 iken metrekareye düşen ağaç. */ trees: number; treeMix: Mix<TreeKind>;
  /** Boş yerde metrekareye düşen çalı. */ shrubs: number; shrubMix: Mix<TreeKind>;
  /** Kaya haritası 1 iken metrekareye düşen kaya; ölçek metre (yarıçap). */ rocks: number; rockMix: Mix<RockLook>;
  /** 0..1 uçurum rafına ağaç ve çalı tutunma payı. */ cling: number;
}

export const FLORA: Record<RegionId, Flora> = {
  goldenfield: {
    grass: { height: 0.58, width: 1.15, droop: 0.25, dense: 1, oat: 0.16 }, wild: [], flowers: 1.8, bloom: [1, 1.06, 1, 1],
    trees: 0.012, treeMix: [['elder', 0.5, 0.6, 0.85], ['oak', 3, 0.75, 1.25], ['oakTall', 2, 0.8, 1.3], ['oakLean', 2, 0.8, 1.2], ['poplar', 2, 0.8, 1.25], ['cypress', 2, 0.8, 1.35], ['cypressSlim', 1, 0.8, 1.2], ['fruit', 1, 0.85, 1.2], ['almond', 1, 0.85, 1.3]],
    shrubs: 0.004, shrubMix: [['bush', 3, 0.7, 1.2], ['lilac', 1, 0.7, 1.15]], rocks: 0.012, rockMix: [['stone', 1, 0.12, 0.9]], cling: 1,
  },
  observatory: {
    grass: { height: 0.5, width: 1.1, droop: 0.3, dense: 1, oat: 0.1 }, wild: [{ tile: 7, height: 0.5, width: 0.52, chance: 0.9, patch: 7, on: ['meadow'] }], flowers: 0.8, bloom: [0.72, 0.85, 1.2, 1.1],
    trees: 0.004, treeMix: [['oak', 2, 0.8, 1.2], ['oakLean', 2, 0.8, 1.2], ['poplar', 1, 0.8, 1.1]],
    shrubs: 0.002, shrubMix: [['bush', 3, 0.7, 1.2], ['ivystone', 2, 0.7, 1.3]], rocks: 0.012, rockMix: [['stone', 1, 0.14, 1.1]], cling: 0.8,
  },
  mirrorcove: {
    grass: { height: 0.46, width: 1.15, droop: 0.4, dense: 1, oat: 0.2 }, flowers: 0.7, bloom: [0.85, 0.5, 1.15, 1.2],
    wild: [{ tile: 4, height: 1.05, width: 1.05, chance: 0.5, patch: 9, on: ['sand'] }, { tile: 4, height: 0.75, width: 0.8, chance: 0.12, patch: 6, on: ['meadow'] }, { tile: 7, height: 0.42, width: 0.45, chance: 0.2, patch: 5, on: ['meadow'] }],
    trees: 0.011, treeMix: [['pine', 4, 0.8, 1.25], ['pineLean', 3, 0.75, 1.15], ['olive', 4, 0.8, 1.25], ['cypress', 2, 0.8, 1.2]],
    shrubs: 0.007, shrubMix: [['bougainvillea', 3, 0.7, 1.35], ['bush', 2, 0.7, 1.3], ['olive', 1, 0.4, 0.55]], rocks: 0.014, rockMix: [['pale', 1, 0.16, 1.9]], cling: 1,
  },
  windteeth: {
    grass: { height: 0.3, width: 1.1, droop: 0.12, dense: 1.4, oat: 0.05 }, flowers: 0.3, bloom: [0, 0.7, 1.2, 1],
    wild: [{ tile: 3, height: 0.4, width: 0.8, chance: 0.55, patch: 6, on: ['meadow', 'moss', 'rock'] }],
    trees: 0.009, treeMix: [['windbent', 5, 0.7, 1.25], ['windlow', 3, 0.7, 1.2]],
    shrubs: 0.011, shrubMix: [['windlow', 2, 0.45, 0.8], ['heath', 5, 0.7, 1.5]], rocks: 0.03, rockMix: [['crag', 3, 0.2, 2.6], ['cushion', 2, 0.25, 0.7]], cling: 0.6,
  },
  rootlibrary: {
    grass: { height: 0.26, width: 1.2, droop: 0.5, dense: 0.7, oat: 0 }, flowers: 0.12, bloom: [0, 0.4, 1.2, 0.8],
    wild: [
      { tile: 0, height: 0.95, width: 1.5, chance: 0.5, patch: 7, on: ['moss', 'meadow'] }, { tile: 1, height: 1.15, width: 1.45, chance: 0.3, patch: 9, on: ['moss', 'meadow'] },
      { tile: 2, height: 0.55, width: 0.6, chance: 0.4, patch: 3.4, on: ['moss'] },
    ],
    trees: 0.016, treeMix: [['mossoak', 5, 0.8, 1.5], ['hazel', 3, 1, 1.9]],
    shrubs: 0.004, shrubMix: [['hazel', 2, 0.6, 1.1], ['ivystone', 1, 0.8, 1.7]], rocks: 0.02, rockMix: [['mossy', 1, 0.2, 1.8]], cling: 0.8,
  },
  froststrait: {
    grass: { height: 0.4, width: 0.8, droop: 0.4, dense: 0.35, oat: 0.5 }, flowers: 0, bloom: [0, 0, 1, 0],
    wild: [{ tile: 6, height: 0.62, width: 0.7, chance: 0.2, patch: 5, on: ['snow', 'meadow'] }],
    trees: 0.02, treeMix: [['spruce', 5, 0.65, 1.35], ['spruceSlim', 4, 0.6, 1.25]],
    shrubs: 0.006, shrubMix: [['frostbush', 1, 0.6, 1.2]], rocks: 0.018, rockMix: [['slate', 3, 0.3, 2.4], ['drift', 4, 0.7, 2.8]], cling: 0.3,
  },
  ashcrown: {
    grass: { height: 0.34, width: 0.75, droop: 0.4, dense: 0.4, oat: 0.35 }, flowers: 0, bloom: [0, 0, 1, 0],
    wild: [{ tile: 5, height: 0.55, width: 0.72, chance: 0.34, patch: 8, on: ['ash', 'meadow', 'soil'] }],
    trees: 0.012, treeMix: [['burnt', 5, 0.75, 1.35], ['burntFork', 3, 0.7, 1.2]],
    shrubs: 0.009, shrubMix: [['cinderbush', 1, 0.7, 1.3]], rocks: 0.03, rockMix: [['basalt', 4, 0.3, 2.1], ['char', 3, 0.2, 2.2]], cling: 0.2,
  },
};
/** Bölgeler arası toprak Altınova'nın seyrek hâlidir. */
export const WILD_REGION: RegionId = 'goldenfield';
/** Kök Kütüphane'nin dev ağaçları: aralık ve en yüksek sayı. */
export const GIANT = { kind: 'giant' as TreeKind, region: 'rootlibrary' as RegionId, cell: 74, most: 9, clear: 11, scale: [0.82, 1.15] as const };
