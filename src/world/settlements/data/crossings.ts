/** Yolların dereyi geçtiği yerler: `BRIDGES` listesindeki her taş ve ahşap köprü burada kurulur. Köyün kendi köprüsü olan yer atlanır. */
import type { RegionId } from '../../../contracts';
import { BRIDGES, REGIONS, ROAD_LINES } from '../../layout';
import type { Vec } from '../parts';
import type { Place, SiteData } from '../types';
import { ropeSpan } from './ropeway';
import { from } from './terrace';

type Bridge = (typeof BRIDGES)[number];
/** `koy/kopru`nun yürünen boyu ve eni; bankların içine giren pay; ucun yol düzeyinden alçaklığı. */
const STONE = { long: 8.2, wide: 2.2 }, GRIP = 2.6, TOE = 0.6, PLANK_TOE = 0.15;
/** Köyün köprüsü geçidin ortasına bu kadar yakınsa geçit onundur, m. */
const OWNED = 10;
const lower = (p: Vec, by: number): Vec => [p[0], p[1] - by, p[2]];
const middle = (a: Vec, b: Vec): [number, number] => [(a[0] + b[0]) / 2, (a[2] + b[2]) / 2];
const facing = (a: Vec, b: Vec): number => (-Math.atan2(b[2] - a[2], b[0] - a[0]) * 180) / Math.PI;
const nearest = (x: number, z: number): RegionId => { const far = (r: (typeof REGIONS)[number]): number => Math.hypot((x - r.x) / r.rx, (z - r.z) / r.rz); return REGIONS.reduce((best, r) => (far(r) < far(best) ? r : best)).id; };

function stone(a: Vec, b: Vec, width: number, rise = 1.1): Place {
  return ['kopru', ...middle(a, b), facing(a, b), { y: (a[1] + b[1]) / 2 - TOE, held: true, s: [(Math.hypot(b[0] - a[0], b[2] - a[2]) + GRIP) / STONE.long, rise, width / STONE.wide] }];
}
const offRoad = ([x, z]: readonly [number, number]): number => Math.min(...ROAD_LINES.flatMap((r) => r.pts.map(([px, pz]) => Math.hypot(px! - x, pz! - z))));
/** Köprünün iki başındaki fenerler; yol dönüyorsa dönüşün dışında durur. */
function lamps(a: Vec, b: Vec, width: number): Place[] {
  const turn = facing(a, b), at = middle(a, b), u = Math.hypot(b[0] - a[0], b[2] - a[2]) / 2 + 1.6, v = width / 2 + 0.9;
  return [[u, 1], [-u, -1]].map(([along, side]): Place => {
    const spot = (s: number): [number, number] => from(at, turn, along!, v * s);
    const s = offRoad(spot(-side!)) > offRoad(spot(side!)) + 0.2 ? -side! : side!;
    return ['fener', ...spot(s), turn + 90 * s];
  });
}

function crossing({ id, kind, a, b, width }: Bridge): SiteData {
  const centre = middle(a, b), site = { id, region: nearest(...centre), set: 'koy', centre, radius: 10, wear: 0.7 }, wide = width + 0.6;
  if (kind === 'stone') return { ...site, places: [stone(a, b, wide), ...lamps(a, b, wide)] };
  return { ...site, spans: [{ ...ropeSpan(lower(a, PLANK_TOE), lower(b, PLANK_TOE), true), part: 'bolge/windteeth/kopru', width }], places: lamps(a, b, width) };
}

export function crossings(built: readonly SiteData[]): SiteData[] {
  const own = built.flatMap((s) => s.places.filter(([part]) => part === 'kopru' || part === 'koy/kopru'));
  return BRIDGES.filter((b) => { const [x, z] = middle(b.a, b.b); return b.kind !== 'rope' && !own.some((p) => Math.hypot(p[1] - x, p[2] - z) < OWNED); }).map(crossing);
}
