/** Düz listeyi dünyaya oturtur: her parçanın tabanı en alçak köşesine iner, köprü ve duvar parçalara bölünür. */
import { Euler, MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import type { Terrain } from '../../contracts';
import { isHouse, partInfo, type Vec } from './parts';
import type { Place, Placed, Run, SiteData, Span } from './types';

/** Taban toprağa bu kadar girer; ışık sızmaz. */
const SINK = 0.06;
/** Ev temeli: kapı önü ölçülen yer, temel gerektiren eğim, temelin toprağa girişi ve duvardan taşan üstü. */
const DOOR_STEP = 0.6, STEEP = 0.45, PLINTH_ROOT = 0.4, PLINTH_LIP = 0.14;
const at = new Vector3(), size = new Vector3(), turn = new Quaternion(), angles = new Euler();

type Ground = Pick<Terrain, 'heightAt'>;
export const partId = (set: string, name: string): string => (name.includes('/') ? name : `${set}/${name}`);

/** Yerel (x, z) noktasını döndürüp ölçekler. */
export const toWorld = (p: Pick<Placed, 'x' | 'z' | 'yaw' | 'scale'>, x: number, z: number): [number, number] => {
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw), u = x * p.scale[0], v = z * p.scale[2];
  return [p.x + u * c + v * s, p.z - u * s + v * c];
};

/** Tabanın köşe ve kenar ortalarında arazi yüksekliği. */
export function groundUnder(terrain: Ground, p: Pick<Placed, 'x' | 'z' | 'yaw' | 'scale' | 'part'>): { low: number; high: number } {
  const [x0, x1, z0, z1] = partInfo(p.part).foot; let low = Infinity, high = -Infinity;
  for (const x of [x0, (x0 + x1) / 2, x1]) for (const z of [z0, (z0 + z1) / 2, z1]) { const h = terrain.heightAt(...toWorld(p, x, z)); low = Math.min(low, h); high = Math.max(high, h); }
  return { low, high };
}

function put(part: string, pos: Vec, yaw: number, scale: Vec, roll: number, pitch: number, tint: string | undefined, held: boolean, deck = false): Placed {
  const matrix = new Matrix4().compose(at.set(...pos), turn.setFromEuler(angles.set(pitch, yaw, roll, 'YXZ')), size.set(...scale));
  return { part, x: pos[0], y: pos[1], z: pos[2], yaw, scale, matrix, held, deck, ...(tint === undefined ? {} : { tint }) };
}

/** Yatık parçanın havada kalan köşesi toprağa inene kadar alçaltır. */
function settle(terrain: Ground, p: Placed): Placed {
  const [x0, x1, z0, z1] = partInfo(p.part).foot; let gap = 0;
  for (const x of [x0, x1]) for (const z of [z0, z1]) { at.set(x, 0, z).applyMatrix4(p.matrix); gap = Math.max(gap, at.y - terrain.heightAt(at.x, at.z)); }
  if (gap > 0) p.matrix.setPosition(p.x, p.y -= gap + SINK, p.z);
  return p;
}

function seat(terrain: Ground, set: string, [name, x, z, facing = 0, more = {}]: Place): Placed {
  const part = partId(set, name), yaw = typeof facing === 'number' ? MathUtils.degToRad(facing) : Math.atan2(facing[0] - x, facing[1] - z), scale: Vec = typeof more.s === 'number' ? [more.s, more.s, more.s] : more.s ?? [1, 1, 1];
  const y = more.y ?? groundUnder(terrain, { part, x, z, yaw, scale }).low - SINK + (more.up ?? 0);
  const held = more.held === true || more.up !== undefined, placed = put(part, [x, y, z], yaw, scale, MathUtils.degToRad(more.roll ?? 0), MathUtils.degToRad(more.pitch ?? 0), more.tint, held);
  if (more.tones) placed.tones = more.tones;
  return !held && (more.roll || more.pitch) ? settle(terrain, placed) : placed;
}

/** Eğimde ev kapı önünün düzeyine çıkar, altını taş duvar doldurur. */
function plinth(terrain: Ground, house: Placed): Placed[] {
  const foot = partInfo(house.part).foot, [x0, x1, z0, z1] = foot, { low } = groundUnder(terrain, house), door = terrain.heightAt(...toWorld(house, 0, z1 + DOOR_STEP));
  if (house.held || !isHouse(house.part) || door - low < STEEP) return [];
  house.matrix.setPosition(house.x, house.y = door - SINK, house.z);
  const wall = partInfo('koy/duvar'), tall = (door - low + PLINTH_ROOT) / wall.max[1], quarter = Math.PI / 2;
  const side = (ax: number, az: number, along: number, turn: number): Placed[] => { const n = Math.ceil(along / wall.max[0] / 2), dx = Math.cos(turn), dz = -Math.sin(turn); return Array.from({ length: n }, (_, i) => { const k = (i + 0.5) / n - 0.5, [x, z] = toWorld(house, ax + dx * along * k, az + dz * along * k); return put('koy/duvar', [x, door - SINK + PLINTH_LIP - wall.max[1] * tall, z], house.yaw + turn, [along / n / (wall.max[0] * 2), tall, 1], 0, 0, undefined, true); }); };
  return [...side((x0 + x1) / 2, z0, x1 - x0, 0), ...side((x0 + x1) / 2, z1, x1 - x0, 0), ...side(x0, (z0 + z1) / 2, z1 - z0, quarter), ...side(x1, (z0 + z1) / 2, z1 - z0, quarter)];
}

/** Ev ve önündekiler. */
function household(terrain: Ground, set: string, place: Place): Placed[] {
  const house = seat(terrain, set, place), frame = { ...house, scale: [1, 1, 1] as Vec };
  return [house, ...plinth(terrain, house), ...(place[4]?.with ?? []).map(([name, x, z, facing = 0, more]): Placed => {
    const [u, v] = toWorld(frame, x, z), way = typeof facing === 'number' ? facing : MathUtils.radToDeg(Math.atan2(facing[0] - x, facing[1] - z));
    return seat(terrain, set, [name, u, v, way + MathUtils.radToDeg(house.yaw), more]);
  })];
}

/** Duvar ve çit: her parça iki ucundaki zemine göre eğilir, köşede kırılır. */
function layRun(terrain: Ground, set: string, run: Run): Placed[] {
  const out: Placed[] = []; let index = 0; const s = run.s ?? 1;
  for (let i = 1; i < run.path.length; i++) {
    const [ax, az] = run.path[i - 1]!, [bx, bz] = run.path[i]!, length = Math.hypot(bx - ax, bz - az), count = Math.max(1, Math.round(length / run.step)), yaw = -Math.atan2(bz - az, bx - ax);
    for (let k = 0; k < count; k++, index++) {
      if (run.skip?.includes(index)) continue;
      const p = (t: number): [number, number] => [ax + (bx - ax) * (t / count), az + (bz - az) * (t / count)], [x0, z0] = p(k), [x1, z1] = p(k + 1), h0 = terrain.heightAt(x0, z0), h1 = terrain.heightAt(x1, z1), [x, z] = p(k + 0.5);
      out.push(settle(terrain, put(partId(set, run.swap?.[index] ?? run.part), [x, Math.min((h0 + h1) / 2, terrain.heightAt(x, z)) - SINK, z], yaw, [(length / count / run.step) * s, s, s], Math.atan2(h1 - h0, length / count), 0, undefined, false)));
    }
  }
  return out;
}

/** Köprünün t (0..1) noktası: uçlar tutar, orta sarkar. */
export const spanAt = ({ a, b, sag }: Span, t: number): Vec => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
export const spanLength = ({ a, b }: Span): number => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);

function laySpan(set: string, span: Span): Placed[] {
  const count = Math.max(1, Math.round(spanLength(span) / span.length)), out: Placed[] = [], width = span.width / (2 * partInfo(partId(set, span.part)).walk[0]![5]);
  for (let k = 0; k < count; k++) {
    const p = spanAt(span, k / count), q = spanAt(span, (k + 1) / count), flat = Math.hypot(q[0] - p[0], q[2] - p[2]), rise = q[1] - p[1];
    out.push(put(partId(set, span.part), [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], -Math.atan2(q[2] - p[2], q[0] - p[0]), [Math.hypot(flat, rise) / span.length, 1, width], Math.atan2(rise, flat), 0, undefined, true, true));
  }
  return out;
}

/** Buz çatlağı parçayı deniz dibine çekmesin: `floor` altındaki zemin sayılmaz. */
export const siteGround = (terrain: Ground, { floor }: SiteData): Ground => (floor === undefined ? terrain : { heightAt: (x, z) => Math.max(floor, terrain.heightAt(x, z)) });

export function planSite(land: Ground, site: SiteData): Placed[] {
  const terrain = siteGround(land, site);
  return [
    ...site.places.flatMap((p) => household(terrain, site.set, p)),
    ...(site.runs ?? []).flatMap((r) => layRun(terrain, site.set, r)),
    ...(site.spans ?? []).flatMap((s) => laySpan(site.set, s)),
  ];
}
