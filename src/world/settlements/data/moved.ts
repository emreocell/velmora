/** Yerleşim, bölgesinin çizildiği yerde yazılır; burada bölgenin kaymasıyla dünyaya taşınır. */
import { shiftOf } from '../../layout';
import type { Vec } from '../parts';
import type { Place, SiteData } from '../types';

type Flat = readonly [x: number, z: number, ...rest: (number | undefined)[]];

export function moved(site: SiteData): SiteData {
  const [dx, dz] = shiftOf(site.region);
  if (!dx && !dz) return site;
  const flat = <T extends Flat>(p: T): T => [p[0] + dx, p[1] + dz, ...p.slice(2)] as unknown as T, high = ([x, y, z]: Vec): Vec => [x + dx, y, z + dz];
  /** `with` evin kendi ölçüsündedir, yerinde kalır. */
  const place = ([part, x, z, facing, more]: Place): Place => [part, x + dx, z + dz, typeof facing === 'object' ? flat(facing) : facing, more];
  return {
    ...site, centre: flat(site.centre), places: site.places.map(place),
    runs: site.runs?.map((r) => ({ ...r, path: r.path.map(flat) })), spans: site.spans?.map((s) => ({ ...s, a: high(s.a), b: high(s.b) })),
    smoke: site.smoke?.map((s) => ({ ...s, x: s.x + dx, z: s.z + dz })), paths: site.paths?.map(([width, ...points]) => [width, ...points.map(flat)] as const),
    trees: site.trees?.map(([kind, x, z, scale]) => [kind, x + dx, z + dz, scale] as const), blooms: site.blooms?.map(flat), open: site.open?.map(flat), arena: site.arena?.map(flat),
  };
}

/** Dünyadaki noktayı bölgenin çizimine geri götürür. */
export function drawn(region: SiteData['region'], [x, y, z]: Readonly<Vec>): Vec { const [dx, dz] = shiftOf(region); return [x - dx, y, z - dz]; }
