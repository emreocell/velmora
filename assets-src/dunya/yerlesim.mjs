// Araziye bakarak çıkan yerleşim verisi: asma köprü uçları, şelaleler, bölge arası ilgi noktaları.
import { makeRng } from './gurultu.mjs';
import { EXTENT, LAKES, MESAS, PADS, REGIONS, ROPE_LINKS, WORLD_HALF } from '../../src/world/layout/plan.ts';

/** İlgi noktaları kenar rüzgârının berisinde kalır. */
const POI_LIMIT = WORLD_HALF - 60;
const POI_GAP = 124, FALL_GRADE = 0.7, BANK = 5;
const round = (v, k = 100) => Math.round(v * k) / k;
const KINDS = {
  high: ['cairn', 'broken-arch', 'wind-shrine', 'watch-stones'], wet: ['old-dock', 'willow', 'stepping-stones', 'fishing-camp'], wood: ['giant-bones', 'moss-altar', 'hollow-tree', 'charcoal-camp'],
  open: ['lone-tree', 'broken-arch', 'roadside-shrine', 'traveller-camp', 'dry-well', 'standing-stones', 'broken-cart'], snow: ['frozen-tree', 'mast-grave', 'snow-shrine'], ash: ['glass-spire', 'burnt-tree', 'old-forge', 'ash-shrine'],
};
const near = (r, x, z) => Math.hypot((x - r.x) / r.rx, (z - r.z) / r.rz);

function ropeBridges(world) {
  const f = world.fine; const spot = (id) => { const m = MESAS.find((q) => q.id === id); if (m) return { ...m, y: m.top }; const p = PADS.find((q) => q.id === id); return { ...p, y: world.heights[id] }; };
  const lip = (a, b) => { const l = Math.hypot(b.x - a.x, b.z - a.z), dx = (b.x - a.x) / l, dz = (b.z - a.z) / l; let t = a.r * 0.6; while (t < a.r * 1.5 && f.at(a.x + dx * (t + 1), a.z + dz * (t + 1)) > a.y - 1.6) t += 0.5; t -= 0.8; const x = a.x + dx * t, z = a.z + dz * t; return [round(x), round(f.at(x, z)), round(z)]; };
  return ROPE_LINKS.map(([p, q]) => ({ id: `${p}__${q}`, kind: 'rope', a: lip(spot(p), spot(q)), b: lip(spot(q), spot(p)), width: 2.2 }));
}

function waterfalls(rivers) {
  const out = [];
  for (const r of rivers) for (let i = 1; i < r.pts.length; i++) {
    const steep = (j) => j < r.pts.length && (r.pts[j - 1][2] - r.pts[j][2]) / Math.hypot(r.pts[j][0] - r.pts[j - 1][0], r.pts[j][1] - r.pts[j - 1][1]) > FALL_GRADE;
    if (!steep(i)) continue; const from = i - 1; while (steep(i)) i++; const a = r.pts[from], b = r.pts[i - 1]; if (a[2] - b[2] < 2) continue;
    out.push({ river: r.id, x: round(b[0]), z: round(b[1]), top: round(a[2]), bottom: round(b[2]), dirX: round((b[0] - a[0]) / Math.hypot(b[0] - a[0], b[1] - a[1])), dirZ: round((b[1] - a[1]) / Math.hypot(b[0] - a[0], b[1] - a[1])), width: round(b[3]) });
  }
  return out;
}

function pois(world, maps, seed) {
  const f = world.fine, rng = makeRng(seed + 505); const plane = (name) => { const [, n, d] = maps.find((m) => m[0] === name); const cell = (v) => Math.round((v / EXTENT + 0.5) * (n - 1)); return (x, z) => d[cell(z) * n + cell(x)] / 255; };
  const snow = plane('snow'), ash = plane('ash'), moss = plane('moss'), shore = plane('shore'), road = plane('road'); const list = []; const used = {};
  const add = (x, z, onRoad) => {
    if (Math.max(Math.abs(x), Math.abs(z)) > POI_LIMIT || f.at(x, z) < 1.5 || f.slope(x, z, 3) > 0.32 || f.slope(x, z, 1.2) > 0.42 || road(x, z) > 0.62) return false;
    if (world.rivers.some((r) => r.pts.some((p) => Math.hypot(p[0] - x, p[1] - z) < p[3] / 2 + BANK))) return false;
    if (REGIONS.some((r) => near(r, x, z) < 0.86) || LAKES.some((l) => Math.hypot(x - l.x, z - l.z) < l.r + 5) || list.some((p) => Math.hypot(p.x - x, p.z - z) < POI_GAP)) return false;
    const set = snow(x, z) > 0.4 ? 'snow' : ash(x, z) > 0.4 ? 'ash' : f.at(x, z) > 125 ? 'high' : Math.abs(shore(x, z) - 0.5) < 0.35 ? 'wet' : moss(x, z) > 0.35 ? 'wood' : 'open';
    const kinds = KINDS[set]; used[set] = (used[set] ?? Math.floor(rng() * kinds.length)) + 1; list.push({ id: `poi-${list.length}`, kind: kinds[used[set] % kinds.length], x: round(x, 10), z: round(z, 10), y: round(f.at(x, z)), road: onRoad }); return true;
  };
  for (const r of world.roads) for (let i = 4; i < r.pts.length - 1; i += 4) {
    const [x, z] = r.pts[i], dx = r.pts[i + 1][0] - x, dz = r.pts[i + 1][1] - z, l = Math.hypot(dx, dz) || 1; const side = rng() < 0.5 ? 1 : -1; for (const s of [side, -side]) if (add(x - (dz / l) * s * 13, z + (dx / l) * s * 13, true)) break;
  }
  for (let i = 0; i < 9000; i++) add((rng() - 0.5) * 2 * POI_LIMIT, (rng() - 0.5) * 2 * POI_LIMIT, false);
  return list;
}

export function layoutData(world, maps) {
  const line = (pts, every, digits = 100) => pts.filter((_, i) => i % every === 0 || i === pts.length - 1).map((p) => p.map((v) => round(v, digits)));
  return {
    seed: world.seed, heights: Object.fromEntries(Object.entries(world.heights).map(([k, v]) => [k, round(v)])),
    rivers: world.rivers.map((r) => ({ id: r.id, pts: line(r.pts, 1) })), roads: world.roads.map((r) => ({ id: r.id, width: r.width, pts: line(r.pts, 2, 10) })),
    bridges: [...world.bridges.map((b) => ({ ...b, a: b.a.map((v) => round(v)), b: b.b.map((v) => round(v)), width: round(b.width) })), ...ropeBridges(world)], falls: waterfalls(world.rivers), pois: pois(world, maps, world.seed),
  };
}
