import { Vector3 } from 'three';
import type { GameContext, RegionId } from '../contracts';
import * as layout from '../world/layout';

export interface Place { x: number; z: number; yaw?: number; /** Zeminin üstünde, metre. */ lift?: number }
export interface RegionPlace { id: RegionId; x: number; z: number; /** Elips yarıçapları. */ rx: number; rz: number }
export interface DiscoveryPlace extends Place { id: string; kind: 'stone' | 'tale' | 'view'; region: RegionId; /** Manzarada bakılacak yer. */ look?: readonly [number, number] }

/** Hikâyenin dünyadan sorduğu her konum. */
export interface Places {
  readonly start: Place;
  readonly regions: readonly RegionPlace[];
  readonly discoveries: readonly DiscoveryPlace[];
  /** Kişi durağı (`routine.spot`), eşya (`sunwort-1`, `oda-staff`) ve düşman (`ink-hound-2`, `stone-sentinel`). */
  anchor(region: RegionId, id: string): Place | undefined;
  regionAt(x: number, z: number): RegionId | null;
}

/** Oyun köy yolunda, ilk hedefin geçtiği köprüye bakarak açılır; başlangıç, evin duvarı araya girmesin diye bu kadar kayar, m. */
const FIRST_LOOK = -2.16, ASIDE = { x: -4, z: 4 };
/** `world/layout`un yerleri. */
export const realPlaces: Places = { start: { x: layout.SPAWN[0] + ASIDE.x, z: layout.SPAWN[1] + ASIDE.z, yaw: FIRST_LOOK }, regions: layout.REGIONS, discoveries: layout.DISCOVERIES, regionAt: layout.regionAt, anchor: layout.anchor };

/** Eşya ya da düşmanın bütün durakları: `ad-1`, `ad-2`... ya da tek başına `ad`. */
export function anchorsOf(places: Places, region: RegionId, id: string): { id: string; place: Place }[] {
  const out: { id: string; place: Place }[] = [];
  for (let n = 1; ; n++) {
    const place = places.anchor(region, `${id}-${n}`);
    if (!place) break;
    out.push({ id: `${id}-${n}`, place });
  }
  const only = out.length ? undefined : places.anchor(region, id);
  return only ? [{ id, place: only }] : out;
}
/** Katı bulunamayan durak bu kadar yukarıdaki güverteye alınır. */
const DECK_ABOVE = 4;
/** Zemin, kat ya da oradaki basamağın üstü. */
export const standOn = ({ terrain, solids }: Pick<GameContext, 'terrain' | 'solids'>, p: Place, out: Vector3): Vector3 => {
  const y = terrain.heightAt(p.x, p.z) + (p.lift ?? 0), top = solids.topAt(p.x, p.z, y);
  return out.set(p.x, Math.max(y, p.lift && top < y - 1 ? solids.topAt(p.x, p.z, y + DECK_ABOVE) : top), p.z);
};
export const flatDistance = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);

/** Düşenin kalktığı yer: her bölgenin yürünebilir, düşmansız durağı. */
const SAFE: Record<RegionId, string> = { observatory: 'dome', goldenfield: 'square', mirrorcove: 'pier', windteeth: 'fire', rootlibrary: 'door', froststrait: 'ice-hole', ashcrown: 'camp' };
export const safePlaces = (places: Places): Place[] => [places.start, ...places.regions.flatMap((r) => places.anchor(r.id, SAFE[r.id]) ?? [])];
