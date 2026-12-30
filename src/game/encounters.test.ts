import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { inFront } from './encounters';

const terrain = { heightAt: () => 0, waterAt: () => -1 };
const open = { terrain, solids: { topAt: (_x: number, _z: number, y: number) => y, raycast: (_o: Vector3, _d: Vector3, max: number) => max } };
const hero = new Vector3(0, 0, 0), look = { x: 0, z: 1 };
const field = () => 'goldenfield' as const;

describe('ilk dövüşün itleri', () => {
  it('oyuncunun önünde 15-20 m ötede doğar', () => {
    for (const slot of [0, 1]) {
      const spot = inFront(open as never, field, hero, look, slot)!;
      expect(spot.z).toBeGreaterThan(0);
      expect(Math.hypot(spot.x, spot.z)).toBeGreaterThanOrEqual(11.9);
      expect(Math.hypot(spot.x, spot.z)).toBeLessThanOrEqual(20.1);
    }
  });
  it('arada yapı varsa yan yönü dener, her yön kapalıysa vazgeçer', () => {
    const wallAhead = { ...open, solids: { ...open.solids, raycast: (_o: Vector3, d: Vector3, max: number) => (Math.abs(d.x) < 0.15 ? 3 : max) } };
    const spot = inFront(wallAhead as never, field, hero, look, 0)!;
    expect(Math.abs(spot.x)).toBeGreaterThan(2);
    expect(inFront({ ...open, solids: { ...open.solids, raycast: () => 1 } } as never, field, hero, look, 0)).toBeNull();
  });
  it('meydan dışını ve yüksek duvar tepesini sayar etmez', () => {
    expect(inFront(open as never, () => 'observatory', hero, look, 0)).toBeNull();
    expect(inFront({ ...open, solids: { ...open.solids, topAt: () => 9 } } as never, field, hero, look, 0)).toBeNull();
  });
});
