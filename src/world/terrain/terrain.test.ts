import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { ROAD_LINES } from '../layout';
import { FILES, readData, seeded, testField } from '../layout/testWorld';
import type { Quality } from '../../contracts';
import { CELL, CELLS, EXTENT, TILE, type HeightField } from './field';
import { RANGE } from './index';
import { drawnVertex } from './mesh';
import { MAX_TILES, MORPH_START, Quadtree } from './quadtree';
import { RoadField } from './roads';

const HALF = EXTENT / 2, PLAY = 1200, TOLERANCE = 0.05;
const EYES: [number, number][] = [[-6, 520], [780, 660], [-684, 112], [-480, -600], [700, -500], [0, -900]];
let field: HeightField;
beforeAll(async () => { field = await testField(); });

/** Bütün yönleri gören seçim: karolar bütün araziyi kaplamalı. */
function tiles(x: number, z: number, lift: number, quality: Quality): { cx: number; cz: number; step: number; lod: number; cells: number }[] {
  const all = new THREE.Frustum(...Array.from({ length: 6 }, () => new THREE.Plane(new THREE.Vector3(0, 1, 0), 1e6)));
  const tree = new Quadtree(field, MAX_TILES[quality]);
  tree.select(x, z, lift, RANGE[quality], all);
  const read = (data: Float32Array, n: number, cells: number) => Array.from({ length: n }, (_, i) => ({ cx: data[i * 4]!, cz: data[i * 4 + 1]!, step: data[i * 4 + 2]!, lod: data[i * 4 + 3]!, cells }));
  return [...read(tree.full, tree.fullCount, TILE), ...read(tree.quarter, tree.quarterCount, TILE / 2)];
}

describe('çizilen örgü', () => {
  it('yakında yükseklik sorgusuyla 5 cm içinde aynıdır', () => {
    const rng = seeded(3); let worst = 0;
    for (const range of Object.values(RANGE)) for (const [ex, ez] of EYES) for (let i = 0; i < 400; i++) {
      const a = rng.range(0, 6.28), d = rng.range(0, range * MORPH_START - CELL * 2), x = ex + Math.cos(a) * d, z = ez + Math.sin(a) * d;
      // Dış örgüyü groundAt ayrı haritadan okur. İçeriden yine 400 nokta al.
      if (Math.abs(x) >= HALF || Math.abs(z) >= HALF) { i--; continue; }
      const u = (x + HALF) / CELL, v = (z + HALF) / CELL, cx = Math.floor(u), cz = Math.floor(v), fx = u - cx, fz = v - cz; const at = (dx: number, dz: number): number => drawnVertex(field, cx + dx, cz + dz, 0, Math.hypot((cx + dx) * CELL - HALF - ex, (cz + dz) * CELL - HALF - ez), range);
      const drawn = fx > fz ? at(0, 0) * (1 - fx) + at(1, 0) * (fx - fz) + at(1, 1) * fz : at(0, 0) * (1 - fz) + at(0, 1) * (fz - fx) + at(1, 1) * fx;
      worst = Math.max(worst, Math.abs(drawn - field.groundAt(x, z)));
    }
    expect(worst).toBeLessThan(TOLERANCE);
  });

  it('her yerde bütün araziyi bir kez kaplar, karo kenarlarında yarık bırakmaz', () => {
    for (const quality of Object.keys(RANGE) as Quality[]) for (const [ex, ez] of EYES) for (const lift of [0, 180]) {
      const range = RANGE[quality], list = tiles(ex, ez, lift, quality);
      expect(list.reduce((a, t) => a + (t.cells * t.step) ** 2, 0)).toBe(CELLS ** 2);
      expect(list.every((t) => t.cx < CELLS && t.cz < CELLS)).toBe(true); expect(new Set(list.map((t) => t.cz * CELLS + t.cx)).size).toBe(list.length);
      // Aynı köşeyi paylaşan karolar aynı yüksekliği çizmeli.
      const seen = new Map<number, number>(); let gap = 0; const edges = list.map((t) => ({ ...t, size: t.cells * t.step }));
      for (const t of edges) for (let e = 0; e < t.cells * 4; e++) {
        const k = (e % t.cells) * t.step, side = Math.floor(e / t.cells), cx = t.cx + [k, t.size, t.size - k, 0][side]!, cz = t.cz + [0, k, t.size, t.size - k][side]!;
        const h = drawnVertex(field, cx, cz, t.lod, Math.hypot(cx * CELL - HALF - ex, cz * CELL - HALF - ez, lift), range), id = cz * (CELLS + 1) + cx, before = seen.get(id); if (before === undefined) seen.set(id, h); else gap = Math.max(gap, Math.abs(before - h));
      }
      expect(gap).toBeLessThan(0.001);
    }
  });

  it('eğim sorgusu yüzeyle uyuşur', () => {
    const rng = seeded(5), n = new THREE.Vector3(), slope = new THREE.Vector3(); let sum = 0; const count = 2000;
    for (let i = 0; i < count; i++) { const x = rng.range(-PLAY, PLAY), z = rng.range(-PLAY, PLAY), g = (dx: number, dz: number): number => field.groundAt(x + dx, z + dz); slope.set(g(-CELL, 0) - g(CELL, 0), 2 * CELL, g(0, -CELL) - g(0, CELL)).normalize(); field.overlay = null; sum += field.normalAt(x, z, n).dot(slope); expect(n.length()).toBeCloseTo(1, 5); }
    expect(sum / count).toBeGreaterThan(0.995);
  });
});

describe('arazi sorguları', () => {
  it('ışın yüzeye değer', () => {
    const from = new THREE.Vector3(0, 400, 520), out = new THREE.Vector3(), rng = seeded(9);
    for (let i = 0; i < 200; i++) { const dir = new THREE.Vector3(rng.range(-1, 1), rng.range(-1, -0.3), rng.range(-1, 1)).normalize(); const hit = field.raycast(from, dir, 2500, out); expect(hit).not.toBeNull(); expect(Math.abs(out.y - field.heightAt(out.x, out.z))).toBeLessThan(TOLERANCE); }
    expect(field.raycast(from, new THREE.Vector3(0, 1, 0), 2500, out)).toBeNull();
  });
  it('kare başına 2000 sorgu ucuzdur', () => {
    const rng = seeded(4), at = Float64Array.from({ length: 4000 }, () => rng.range(-PLAY, PLAY)); let sink = 0; const run = (): void => { for (let i = 0; i < 4000; i += 2) sink += field.heightAt(at[i]!, at[i + 1]!); };
    for (let i = 0; i < 20; i++) run(); const start = performance.now(); for (let i = 0; i < 50; i++) run();
    expect(Number.isFinite(sink)).toBe(true); expect((performance.now() - start) / 50).toBeLessThan(1);
  });
  it('indirilen veri 5 MB altındadır', () => { expect(FILES.reduce((a, f) => a + readData(f).byteLength, 0)).toBeLessThan(5e6); });
});

describe('yol alanı', () => {
  it('yolun ortası örtülü, uzağı boş, kenarı çiçekli kuyruktur', () => {
    const roads = new RoadField(), line = ROAD_LINES[0]!, middle = Math.floor(line.pts.length / 2), [x, z] = line.pts[middle]! as [number, number], [nx, nz] = line.pts[middle + 1]! as [number, number], l = Math.hypot(nx - x, nz - z), side = [-(nz - z) / l, (nx - x) / l] as const;
    for (const { pts } of ROAD_LINES) for (const p of pts) expect(roads.cover(p[0]!, p[1]!)).toBeGreaterThan(0.8);
    const verge = roads.cover(x + side[0] * (line.width / 2 + 2), z + side[1] * (line.width / 2 + 2));
    expect(verge).toBeGreaterThan(0); expect(verge).toBeLessThan(0.4); expect(roads.cover(-EXTENT / 2 + 5, -EXTENT / 2 + 5)).toBe(0);
  });
});
