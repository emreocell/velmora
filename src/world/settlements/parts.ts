/** Parça kataloğu: modeller inmeden ölçü, taban, siluet ve ışık noktası bilinir. */
import raw from './parts.json';

export type Vec = [x: number, y: number, z: number];
export type Slice = [y: number, x0: number, x1: number, z0: number, z1: number];
export interface PartInfo {
  min: Vec; max: Vec;
  /** İnsan boyunda kapladığı yer. */
  foot: [x0: number, x1: number, z0: number, z1: number];
  /** Aşağıdan yukarı kesitler; uzak siluet bunlardan örülür. */
  slices: Slice[];
  /** `col_` düğümleri: basılan üst yüzeyler. */
  walk: [x0: number, x1: number, y0: number, y1: number, z0: number, z1: number][];
  lights: Vec[];
  moving: [name: string, x: number, y: number, z: number][];
  triangles: number; meshes: number;
}
export type Catalog = Record<string, PartInfo>;

export const PART_SETS = ['koy', 'koy2', 'koy3', 'bolge/mirrorcove', 'bolge/windteeth', 'bolge/rootlibrary', 'bolge/froststrait', 'bolge/ashcrown', 'bolge/observatory'] as const;
const CATALOG = raw as unknown as Catalog;

export function partInfo(id: string): PartInfo {
  const info = CATALOG[id]; if (!info) throw new Error(`Parça yok: ${id}`);
  return info;
}
/** Kendi dokusu, yakın ve uzak modeli olan elde kurulmuş yapılar; bunları `Houses` çizer. */
export const isCrafted = (id: string): boolean => /^koy[23]\//.test(id);
/** İçinde oturulan yapılar: temeli vardır, kapısından yol iner. */
export const isHouse = (id: string): boolean => (isCrafted(id) && id !== 'koy3/dis-can') || /\/ev-/.test(id);
export const partUrl = (id: string): string => `./models/${id}.glb`;
/** Elde kurulmuş yapının ayrıntılı ağı; dokusu sade modelin dosyasındadır. */
export const NEAR_FILE = '-yakin';
