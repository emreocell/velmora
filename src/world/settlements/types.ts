/** Yerleşim verisinin dili: bölge dosyaları yalnız bu düz listelerden oluşur. */
import type { Matrix4 } from 'three';
import type { RegionId } from '../../contracts';
import type { TreeKind } from '../vegetation';
import type { Vec } from './parts';

export type Tones = readonly [roof: string, bloom?: string | null, shutter?: string];
export interface PlaceMore {
  /** Ölçek: tek sayı ya da eksen eksen. */ s?: number | Vec;
  /** Taban için mutlak yükseklik; verilmezse parça yere oturur. */ y?: number;
  /** Yerden yukarı (raf, üst kat, askı). */ up?: number;
  /** Yana yatma ve öne eğilme, derece. */ roll?: number; pitch?: number;
  /** Taş ve sıva rengi çarpanı. */ tint?: string;
  /** Elde kurulmuş yapının çatı çarpanı, çiçek ve panjur rengi. */ tones?: Tones;
  /** Bilerek su üstünde ya da başka parçanın üstünde durur; yere oturma denetimine girmez. */ held?: boolean;
  /** Evin önüne bırakılanlar; yer ve yön evin kendi ölçüsündedir (+z = kapı önü), her biri ayrı oturur. */ with?: readonly Place[];
}
/** Parça adı, yer, yön (derece, 0 = kapı +z'ye bakar; ya da kapının baktığı [x, z]), ekler. */
export type Place = readonly [part: string, x: number, z: number, facing?: number | readonly [x: number, z: number], more?: PlaceMore];
/** Çizgi boyunca dizilen duvar ve çit; `null` boşluk bırakır. */
export interface Run { part: string; step: number; path: readonly (readonly [x: number, z: number])[]; skip?: readonly number[]; swap?: Readonly<Record<number, string>>; s?: number }
/** İki nokta arasında sarkan ya da düz giden yürünür köprü. */
export interface Span { a: Vec; b: Vec; part: string; length: number; width: number; sag: number }
export type Tree = readonly [kind: TreeKind, x: number, z: number, scale: number];
export interface Smoke { x: number; z: number; up: number; size: number }
export interface SiteData {
  id: string; region: RegionId; /** Kısa parça adlarının kiti. */ set: string;
  centre: readonly [x: number, z: number]; radius: number;
  places: readonly Place[]; runs?: readonly Run[]; spans?: readonly Span[]; smoke?: readonly Smoke[];
  /** Buzun düzeyi: çatlak ve su bundan alçak sayılmaz. */ floor?: number;
  /** Duvar dibi, meydan ve patikada toprağın açıklığı, 0..1. */ wear?: number;
  /** Bütün yerin çiğnenmişliği, 0..1: ot kısalır, ekin biter. */ trample?: number;
  /** Köyün kendi patikaları: en, sonra noktalar. */ paths?: readonly (readonly [width: number, ...points: (readonly [x: number, z: number])[]])[];
  /** Bahçe ağaçları ve saksı çalıları; bitki sistemi diker. */ trees?: readonly Tree[];
  /** Çiçek ve otun bol bittiği bahçeler. */ blooms?: readonly (readonly [x: number, z: number, r: number])[];
  /** Bitkisiz meydanlar; `bare` verilirse yerin kendi açıklığı yerine geçer. */ open?: readonly (readonly [x: number, z: number, r: number, bare?: number])[];
  /** Hiçbir katının giremeyeceği dövüş alanları. */ arena?: readonly (readonly [x: number, z: number, r: number, bare?: number])[];
}

export interface Placed { part: string; x: number; y: number; z: number; yaw: number; scale: Vec; matrix: Matrix4; tint?: string; tones?: Tones; held: boolean; /** Köprü tahtası: katısı köprü çizgisinden gelir. */ deck: boolean }
export interface LampSpot { x: number; y: number; z: number; color: string; power: number; kind: 'fire' | 'lantern' | 'window' | 'beacon'; /** Gündüz kalan payı, 0..1. */ day: number }
