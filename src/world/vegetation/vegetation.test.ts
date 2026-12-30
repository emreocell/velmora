import { describe, expect, it } from 'vitest';
import type { Vector3 } from 'three';
import type { Atmosphere, RegionId, Rng } from '../../contracts';
import { REGION_IDS, RegionMood } from '../../render/mood';
import { makePalette, samplePalette } from '../../render/palette';
import { FLORA, GIANT } from './flora';
import { bakeLand, pointMaps } from './land';
import { planScatter } from './scatter';
import { growTree, SHAPES, TREE_KINDS } from './treeShape';

const rng = (seed: number): Rng => {
  let s = seed;
  const next = (): number => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return s / 4294967296; };
  return { next, range: (a, b) => a + (b - a) * next(), fork: (l) => rng(seed + l.length) };
};

describe('ağaç', () => {
  it.each(TREE_KINDS)('%s aynı tohumla aynı, bütçe içinde ve çerçevesine sığar', (kind) => {
    const a = growTree(kind, rng(3)), b = growTree(kind, rng(3)), p = a.leaves.getAttribute('position');
    expect(Array.from(p.array)).toEqual(Array.from(b.leaves.getAttribute('position').array));
    expect(a.leaves.getIndex()!.count / 3).toBeLessThan(SHAPES[kind].crown[0] > 8 ? 2600 : 1400);
    for (let i = 0; i < p.count; i++) {
      expect(Number.isFinite(p.getX(i))).toBe(true);
      expect(p.getY(i)).toBeLessThan(a.frame);
      expect(Math.abs(p.getX(i))).toBeLessThan(a.frame / 2);
    }
  });
});

describe('zemin haritası', () => {
  it('örneği doğru piksele ve kanala yazar', () => {
    const m = bakeLand(pointMaps((x, z, g) => { g.wheat = x > 0 ? 1 : 0; g.snow = z > 0 ? 1 : 0; g.road = 0.5; g.depth = 1; }), -10, -10, 20, 4);
    const px = (t: 'a' | 'b' | 'land', i: number, j: number): number[] => Array.from((m[t].image.data as Uint8Array).slice((j * 4 + i) * 4, (j * 4 + i) * 4 + 4));
    expect(px('a', 3, 0)).toEqual([255, 0, 0, 0]);
    expect(px('b', 0, 3)).toEqual([255, 0, 0, 128]);
    expect(px('land', 0, 0)).toEqual([0, 0, 0, 255]);
  });
});

describe('serpme', () => {
  const terrain = { heightAt: () => 0, waterAt: (x: number) => (x > 150 ? 1 : -Infinity), regionAt: () => null, normalAt: (_x: number, _z: number, o: Vector3) => o.set(0, 1, 0), raycast: () => null };
  const ctx = { terrain, rng: rng(5), atmosphere: { wind: { x: 0, z: 1, strength: 1 } } as Atmosphere };
  const plan = (region: RegionId): ReturnType<typeof planScatter> =>
    planScatter(ctx, { area: { x: -200, z: -200, size: 400 }, maps: pointMaps((x, _z, g) => { g[region] = 1; g.meadow = g.tree = g.rocks = 1; g.road = Math.abs(x) < 6 ? 1 : 0; }) });

  it.each(REGION_IDS)('%s yalnız kendi türlerini diker; yola ve suya dikmez', async (region) => {
    const { trees, rocks, solids } = await plan(region), own = new Set<string>([...FLORA[region].treeMix, ...FLORA[region].shrubMix].map((m) => m[0]));
    if (region === GIANT.region) own.add(GIANT.kind);
    expect(trees.length).toBeGreaterThan(200);
    expect(rocks.length).toBeGreaterThan(200);
    expect(solids.length).toBeGreaterThan(20);
    for (const t of trees) { expect(own.has(t.kind)).toBe(true); expect(Math.abs(t.x)).toBeGreaterThan(5.9); expect(t.x).toBeLessThan(150.1); }
  });
  it('aynı tohum aynı planı verir', async () => { expect(await plan('windteeth')).toEqual(await plan('windteeth')); });
  it('yatık ağacın arkası rüzgâr altındadır', async () => {
    // Yerel +x yönü y ekseninde `turn` dönünce (cos, -sin) olur; rüzgâr +z yönünde eser.
    for (const t of (await plan('windteeth')).trees) if (SHAPES[t.kind].form === 'swept') expect(-Math.sin(t.turn)).toBeGreaterThan(0.9);
  });
});

describe('bölge havası', () => {
  it('Altınova paleti değiştirmez, komşu bölgeye yumuşak geçer', () => {
    const mood = new RegionMood(), plain = samplePalette(17.5, makePalette()), p = samplePalette(17.5, makePalette());
    mood.update(0, 0, 0); mood.paint(p);
    expect(p.fog.getHex()).toBe(plain.fog.getHex());
    mood.source = (_x, _z, out) => { out.fill(0); out[REGION_IDS.indexOf('froststrait')] = 1; };
    mood.update(0, 0, 0.1);
    expect(mood.motes.snow).toBeGreaterThan(0);
    expect(mood.motes.snow).toBeLessThan(0.3);
    for (let i = 0; i < 100; i++) mood.update(0, 0, 0.1);
    expect(mood.motes.snow).toBeCloseTo(1, 2);
    expect(mood.numbers.aurora).toBeCloseTo(1, 2);
  });
});
