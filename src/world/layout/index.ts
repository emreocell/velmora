/** Dünyadaki yerlerin tek kapısı: yapı alanları, duraklar, keşifler, yollar, köprüler. Yükseklikler araziden gelir. */
import type { RegionId, Terrain } from '../../contracts';
import data from './generated.json';
import { ANCHORS, DISCOVERIES, EBB_ANCHORS, LAKES, MESAS, PADS, REGIONS, type AnchorPlan, type Bridge, type Discovery, type Pad } from './plan';

export * from './plan';

export interface Road { id: string; width: number; /** x, z, yükseklik */ pts: number[][] }
export interface River { id: string; /** x, z, su yüzeyi, genişlik */ pts: number[][] }
export interface Waterfall { river: string; x: number; z: number; top: number; bottom: number; dirX: number; dirZ: number; width: number }
export interface Poi { id: string; kind: string; x: number; y: number; z: number; road: boolean }

export const ROAD_LINES = data.roads as Road[];
export const RIVER_LINES = data.rivers as River[];
export const BRIDGES = data.bridges as unknown as Bridge[];
export const WATERFALLS = data.falls as Waterfall[];
export const POIS = data.pois as Poi[];
const PAD_HEIGHTS = data.heights as unknown as Record<string, number>;

/** Deniz buzunun ortalama yüzeyi; buzdaki alanlar buraya oturur. */
export const ICE_LEVEL = 0.75;
export const padHeight = (p: Pad): number => (p.ice ? ICE_LEVEL : PAD_HEIGHTS[p.id]!);

const anchorIndex = new Map([...ANCHORS, ...EBB_ANCHORS].map((a) => [`${a.region}/${a.id}`, a]));
/** Hikâyedeki `routine.spot` adıyla durak; aynı ad her bölgede ayrıdır. */
export const anchor = (region: RegionId, id: string): AnchorPlan | undefined => anchorIndex.get(`${region}/${id}`);
export const discovery = (id: string): Discovery | undefined => DISCOVERIES.find((d) => d.id === id);
export const pad = (id: string): Pad | undefined => PADS.find((p) => p.id === id);
export const placeY = (t: Terrain, p: { x: number; z: number; lift?: number }): number => t.heightAt(p.x, p.z) + (p.lift ?? 0);

export const regionAt = (x: number, z: number): RegionId | null => {
  let best: RegionId | null = null, near = 1;
  for (const r of REGIONS) { const d = Math.hypot((x - r.x) / r.rx, (z - r.z) / r.rz); if (d < near) { near = d; best = r.id; } }
  return best;
};
export const lakeAt = (x: number, z: number): (typeof LAKES)[number] | null => LAKES.find((l) => Math.hypot(x - l.x, z - l.z) < l.r * 1.3) ?? null;
export const mesaAt = (x: number, z: number): (typeof MESAS)[number] | null => MESAS.find((m) => Math.hypot(x - m.x, z - m.z) < m.r) ?? null;
