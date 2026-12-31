/** Yerleşimler ekran kartı olmadan kurulur: her şey yere oturur, yollar ve duraklar açık kalır. */
import { Vector3 } from 'three';
import { beforeAll, expect, it } from 'vitest';
import type { Solid } from '../../contracts';
import { ANCHORS, DISCOVERIES, placeY, ROAD_LINES } from '../layout';
import { testField } from '../layout/testWorld';
import type { HeightField } from '../terrain/field';
import { SITES } from './data';
import { partInfo } from './parts';
import { planSite, siteGround } from './plan';
import { isSoft, solidsOf, spanSolids } from './solids';
import type { Placed, SiteData } from './types';

/** Adımla çıkılan basamak, baş payı, gövde yarıçapı. */
const STEP_UP = 0.45, HEAD = 1.7, BODY = 0.35;
/** Taban köşesi topraktan en çok bu kadar kalkabilir; üst üste duran parçada kabul edilen aralık. */
const LIFT = 0.12, GAP = 0.4;
/** Yolun yürünen payı ve denetim adımı; dövüşün üstünden geçen köprü bundan yüksektir. */
const LANE = 0.6, STRIDE = 0.25, CLEAR = 6;
/** Yol bir kapıya varır: iki ucun bu kadarı denetlenmez. */
const ARRIVE = 5;
/** Katı arama ızgarası ve köprü ucunun ötesinde bakılan yer. */
const CELL = 8, BEYOND = 0.6;

/** Geminin içindeki durak: parça setinde gemi içi yok. */
const INDOOR = 'galley';

interface Built { site: SiteData; placed: Placed[]; solids: Solid[]; ground: (x: number, z: number) => number }
let field: HeightField, built: Built[];
const cells = new Map<string, Solid[]>(), names = new Map<string, string>();

const reach = (s: Solid): number => ('radius' in s && s.radius !== undefined ? s.radius : Math.hypot((s as { halfX: number }).halfX, (s as { halfZ: number }).halfZ));
/** Nokta katının izdüşümünde mi; `grow` gövde payı. */
function over(s: Solid, x: number, z: number, grow = 0): boolean {
  const dx = x - s.x, dz = z - s.z;
  if (!('halfX' in s) || s.halfX === undefined) return Math.hypot(dx, dz) < reach(s) + grow;
  const { halfX, halfZ, yaw } = s as { halfX: number; halfZ: number; yaw: number }, c = Math.cos(yaw), k = Math.sin(yaw);
  return Math.abs(dx * c - dz * k) < halfX + grow && Math.abs(dx * k + dz * c) < halfZ + grow;
}
const blocks = (s: Solid, x: number, y: number, z: number): boolean => s.top > y + STEP_UP && s.bottom < y + HEAD && over(s, x, z, BODY);
const label = (p: Placed): string => `${p.part} (${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)})`;
const name = (s: Solid): string => names.get(`${s.x},${s.z},${s.top}`) ?? 'köprü';
const near = (x: number, z: number): Solid[] => cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? [];

beforeAll(async () => {
  field = await testField();
  built = SITES.map((site) => { const placed = planSite(field, site); return { site, placed, solids: [...placed.filter((p) => !p.deck).flatMap(solidsOf), ...(site.spans ?? []).flatMap(spanSolids)], ground: (x, z) => siteGround(field, site).heightAt(x, z) }; });
  for (const { placed, solids } of built) {
    for (const p of placed) for (const s of solidsOf(p)) names.set(`${s.x},${s.z},${s.top}`, label(p));
    for (const s of solids) for (let i = Math.floor((s.x - reach(s) - 1) / CELL); i <= (s.x + reach(s) + 1) / CELL; i++) for (let j = Math.floor((s.z - reach(s) - 1) / CELL); j <= (s.z + reach(s) + 1) / CELL; j++) { const key = `${i},${j}`; cells.set(key, [...(cells.get(key) ?? []), s]); }
  }
});

/** Tabandan ızgara noktaları, parçanın eğimiyle birlikte dünyada; ilk ve son sıralar köşelerdir. */
const base = (p: Placed, n: number): Vector3[] => { const [x0, x1, z0, z1] = partInfo(p.part).foot; return Array.from({ length: n * n }, (_, i) => new Vector3(x0 + ((x1 - x0) * (i % n)) / (n - 1), 0, z0 + ((z1 - z0) * Math.floor(i / n)) / (n - 1)).applyMatrix4(p.matrix)); };
/** Nokta parçanın kendi kutusunun içinde ya da hemen yanında mı. */
const touches = (p: Placed, point: Vector3): boolean => { const { min, max } = partInfo(p.part), q = point.clone().applyMatrix4(p.matrix.clone().invert()); return [q.x, q.y, q.z].every((v, i) => v > min[i]! - GAP && v < max[i]! + GAP); };

it('yere konan her parça toprağa oturur', () => {
  const floating = built.flatMap(({ placed, ground }) => placed.filter((p) => !p.held && !isSoft(p.part)).filter((p) => {
    const gap = Math.max(...base(p, 2).map((c) => c.y - ground(c.x, c.z)));
    // Eğimde yükseltilen evin altı taş temelle doludur.
    return gap > LIFT && !placed.some((w) => w.held && w.part === 'koy/duvar' && Math.hypot(w.x - p.x, w.z - p.z) < 6 && w.y < p.y - gap + LIFT);
  }).map(label));
  expect(floating).toEqual([]);
});

it('üstte duran her parçanın altı doludur', () => {
  const hanging = built.flatMap(({ placed, ground }) => {
    const shapes = placed.map((p) => (p.deck ? [] : solidsOf(p)));
    return placed.filter((p, i) => p.held && !p.deck && !isSoft(p.part) && !(p.part.includes('muhur') && placed.some((o) => o !== p && o.part.includes('muhur') && base(p, 5).some((c) => touches(o, c)))) && !base(p, 7).some((c) => {
      const water = field.waterAt(c.x, c.z);
      return ground(c.x, c.z) > c.y - GAP || water > c.y - 1 || shapes.some((list, k) => k !== i && list.some((s) => s.top > c.y - GAP && s.bottom < c.y + GAP && over(s, c.x, c.z, 0.1)));
    })).map(label);
  });
  expect(hanging).toEqual([]);
});

/** Çizgi boyunca yürür: basamağı çıkar. Önünü kesenleri yazar, yol açıksa null. */
function walk(points: readonly (readonly [number, number, number])[]): string | null {
  let y = points[0]![2]; const hit = new Map<string, string>();
  for (const [x, z, road] of points) {
    const close = near(x, z); y = Math.max(road, ...close.filter((s) => s.top <= y + STEP_UP && over(s, x, z)).map((s) => s.top));
    const wall = close.find((s) => blocks(s, x, y, z));
    if (wall) hit.set(name(wall), `(${x.toFixed(1)}, ${y.toFixed(1)}>${wall.top.toFixed(1)}, ${z.toFixed(1)}) ${name(wall)}`);
  }
  return hit.size ? [...hit.values()].join(' | ') : null;
}

it('yollar açıktır', () => {
  const shut: string[] = [];
  for (const { id, width, pts } of ROAD_LINES) for (const side of [0, -1, 1]) {
    const line: [number, number, number][] = [];
    for (let i = 1; i < pts.length; i++) {
      const [ax, az, ay] = pts[i - 1]!, [bx, bz, by] = pts[i]!, long = Math.hypot(bx - ax, bz - az), n = Math.ceil(long / STRIDE), off = (side * width * LANE) / 2;
      for (let k = 0; k < n; k++) line.push([ax + ((bx - ax) * k) / n - ((bz - az) / long) * off, az + ((bz - az) * k) / n + ((bx - ax) / long) * off, ay + ((by - ay) * k) / n]);
    }
    line.splice(-ARRIVE / STRIDE); line.splice(0, ARRIVE / STRIDE);
    const there = walk(line); if (there && walk([...line].reverse())) shut.push(`${id} ${there}`);
  }
  expect(shut).toEqual([]);
});

it('duraklar ve keşifler kapanmaz', () => {
  const shut = [...ANCHORS.filter((a) => a.id !== INDOOR), ...DISCOVERIES].flatMap((a) => { const y = placeY(field, a), wall = near(a.x, a.z).find((s) => blocks(s, a.x, y, a.z)); return wall ? [`${a.region}.${a.id} (${a.x}, ${a.z}) ${y.toFixed(2)} ${name(wall)} ${wall.top.toFixed(2)}`] : []; });
  expect(shut).toEqual([]);
});

it('yüksekteki durakların altında basılacak yer vardır', () => {
  const empty = ANCHORS.filter((a) => (a.lift ?? 0) > 0 && a.use !== 'foe' && a.id !== INDOOR).filter((a) => { const y = placeY(field, a); return !near(a.x, a.z).some((s) => Math.abs(s.top - y) < 0.8 && over(s, a.x, a.z, BODY)); }).map((a) => `${a.region}.${a.id} ${placeY(field, a).toFixed(1)}: ${near(a.x, a.z).map((s) => s.top.toFixed(1)).join(' ')}`);
  expect(empty).toEqual([]);
});

it('dövüş alanlarının ortası boştur', () => {
  const inside = built.flatMap(({ site, solids, ground }) => (site.arena ?? []).flatMap(([x, z, r]) => solids.filter((s) => Math.hypot(s.x - x, s.z - z) < r - reach(s) && s.top > ground(s.x, s.z) + 0.3 && s.bottom < ground(s.x, s.z) + CLEAR).map((s) => `${site.id} ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`)));
  expect(inside).toEqual([]);
});

it('köprü uçları tutar', () => {
  const loose = built.flatMap(({ site, solids }) => (site.spans ?? []).flatMap((span) => [[span.a, span.b], [span.b, span.a]].flatMap(([end, other]) => {
    const [x, y, z] = end!, long = Math.hypot(x - other![0], z - other![2]), u = x + ((x - other![0]) / long) * BEYOND, v = z + ((z - other![2]) / long) * BEYOND;
    const best = Math.min(...[field.heightAt(u, v), ...solids.filter((s) => over(s, u, v)).map((s) => s.top)].map((h) => Math.abs(h - y)));
    return best > STEP_UP ? [`${site.id} (${x}, ${y}, ${z}) fark ${best.toFixed(2)}`] : [];
  })));
  expect(loose).toEqual([]);
});

it('aynı veri aynı yerleşimi kurar', () => {
  for (const { site, placed } of built) expect(planSite(field, site)).toEqual(placed);
});

it('fener burnunda korkuluğun iki ayağı da zemini izler', () => {
  const { placed, ground } = built.find(({ site }) => site.id === 'fener-burnu')!;
  const rails = placed.filter((p) => p.part.endsWith('/korkuluk'));
  expect(rails).toHaveLength(8);
  for (const p of rails) for (const c of base(p, 3)) expect(ground(c.x, c.z) - c.y, label(p)).toBeLessThan(0.2);
});

it('su değirmeninin sandığı kuru ve düz yerde durur', () => {
  const { placed, ground } = built.find(({ site }) => site.id === 'dere')!;
  const crate = placed.find((p) => p.part === 'koy/sandik' && p.x > 80)!;
  for (const c of base(crate, 3)) {
    expect(c.y).toBeGreaterThan(field.waterAt(c.x, c.z));
    expect(ground(c.x, c.z) - c.y).toBeLessThan(0.2);
  }
});

it('kütüphane duraklarında döşeme ayakları örtmez', () => {
  for (const a of ANCHORS.filter((p) => p.region === 'rootlibrary' && p.use === 'npc' && !p.lift)) {
    const floor = placeY(field, a);
    for (const s of near(a.x, a.z)) if (name(s).includes('/avlu-tasi') && over(s, a.x, a.z, BODY))
      expect(s.top - floor, a.id).toBeLessThan(0.05);
  }
});

it('batı kulübesinin basamakları çan meydanına taşmaz', () => {
  const { site, placed } = built.find(({ site }) => site.id === 'canlar')!;
  const [x, z, radius] = site.arena![0]!;
  const hut = placed.find((p) => p.part === 'koy3/dis-ev' && p.x < x)!;
  for (const foot of base(hut, 3)) expect(Math.hypot(foot.x - x, foot.z - z)).toBeGreaterThan(radius);
});
