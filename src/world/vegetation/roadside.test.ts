import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Rng, Terrain } from '../../contracts';
import { createRng } from '../../core/rng';
import { Solids } from '../../core/solids';
import { ANCHORS, DISCOVERIES, PADS, regionAt, ROAD_LINES } from '../layout';
import { testField } from '../layout/testWorld';
import { pointMaps } from './land';
import { fenceGeometry, planRoadside, type Roadside, rootGeometry, wallGeometry } from './roadside';

const rng = (seed: number): Rng => {
  let s = seed;
  const next = (): number => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return s / 4294967296; };
  return { next, range: (a, b) => a + (b - a) * next(), fork: (l) => rng(seed + l.length * 97) };
};
const keep = (x: number, z: number): number => (PADS.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + 3) ? 0 : 1);
/** Kahramanın kabaca eni ve boyu. */
const BODY = { radius: 0.35, height: 1.6 }, STILL = new Vector3();

describe('yol kenarı', () => {
  let terrain: Terrain, side: Roadside;
  const solids = new Solids(), maps = pointMaps((x, z, g) => { g.goldenfield = regionAt(x, z) === 'goldenfield' ? 1 : 0; });
  beforeAll(async () => { terrain = await testField(); side = planRoadside(terrain, maps, keep, rng(7)); for (const s of side.solids) solids.add(s); });

  it('duvar da çit de vardır', () => { expect(side.walls.length).toBeGreaterThan(40); expect(side.fences.length).toBeGreaterThan(40); expect(side.rocks.length).toBeGreaterThan(100); });
  it('yolun ortasında kimse duvara değmez', () => {
    const at = new Vector3(), hit: string[] = [];
    for (const road of ROAD_LINES) for (const [x, z] of road.pts) if (solids.pushOut(at.set(x!, terrain.heightAt(x!, z!), z!), STILL, BODY.radius, BODY.height)) hit.push(`${road.id} ${x} ${z}`);
    expect(hit).toEqual([]);
  });
  it('durak ve keşif çevresi açıktır', () => {
    for (const q of [...ANCHORS, ...DISCOVERIES]) for (const s of side.solids) expect(Math.hypot(q.x - s.x, q.z - s.z)).toBeGreaterThan(7.9);
  });
  it('duvar boyunca geçit vardır: hiçbir sıra 40 metreyi geçmez', () => {
    let run = 1;
    for (let i = 1; i < side.solids.length; i++) { const a = side.solids[i - 1]!, b = side.solids[i]!; run = Math.hypot(a.x - b.x, a.z - b.z) < 3.2 ? run + 1 : 1; expect(run * 2).toBeLessThan(40); }
  });
  it('aynı tohum aynı kenarı verir', () => { expect(planRoadside(terrain, maps, keep, rng(7)).walls).toEqual(side.walls); });
  it.each([['duvar', wallGeometry, 5000, 1400], ['çit', fenceGeometry, 1200, 160], ['kök', rootGeometry, 700, 160]] as const)('%s bütçe içinde, uzakta hafiftir', (_name, make, near, far) => {
    expect(make(rng(3), true).getIndex()!.count / 3).toBeLessThan(near); expect(make(rng(3), false).getIndex()!.count / 3).toBeLessThan(far);
  });
  it('virajda komşu duvar parçaları ortak uçta birleşir', () => {
    const ends = (m: Roadside['walls'][number]) => [-1, 1].map((x) => new Vector3(x, 0, 0).applyMatrix4(m));
    for (let i = 1; i < side.walls.length; i++) {
      const a = side.walls[i - 1]!, b = side.walls[i]!;
      if (new Vector3().setFromMatrixPosition(a).distanceTo(new Vector3().setFromMatrixPosition(b)) > 2.2) continue;
      const gap = Math.min(...ends(a).flatMap((p) => ends(b).map((q) => p.distanceTo(q))));
      expect(gap).toBeLessThan(0.01);
    }
  });

  it('değirmen virajında çit yolun kenar payını korur', () => {
    const edge = planRoadside(terrain, maps, keep, createRng(1).fork('yol kenarı'));
    const road = ROAD_LINES.find((l) => l.id === 'mill-path')!;
    for (const s of edge.solids) for (const [x, z] of road.pts)
      expect(Math.hypot(s.x - x, s.z - z)).toBeGreaterThan(road.width / 2 + 0.8);
  });
});
