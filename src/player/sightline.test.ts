import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Walls } from '../world/settlements/sight';
import { Sightline } from './sightline';

const FEET = new Vector3(), PIVOT = new Vector3(0.5, 1.6, 0), ARM = new Vector3(0, 0.1, 1).normalize(), FAR = 9;
/** Kahramanın `z` metre arkasında, `low`dan `high`a yükselen dört metrelik düz yüzey. */
const slab = (z: number, low: number, high: number): Walls => {
  const c = [[-2, low], [2, low], [2, high], [-2, high]] as const, near = [0, 1, 2, 0, 2, 3].flatMap((i) => [c[i]![0], c[i]![1], z]), ball = [0, (low + high) / 2, z, Math.hypot(2, (high - low) / 2)];
  return new Walls(near, [...ball, ...ball]);
};
const reach = (walls: Walls): number => {
  const line = new Sightline(() => ({ next: () => ({ done: true, value: walls }) })); line.follow(FEET);
  return line.clear(PIVOT, ARM, FAR, FEET);
};

describe('dövüş kamerasının görüşü', () => {
  it('kahramanı örten sütunun önüne geçer', () => { const d = reach(slab(5, 0, 6)); expect(d).toBeGreaterThan(4); expect(d).toBeLessThan(5); });
  it('gövdenin altını kapatan rafın önüne yer varsa geçer, yoksa kahramanın dibine girmez', () => { expect(reach(slab(5, 0, 2))).toBeLessThan(5); expect(reach(slab(1.5, 0, 1.2))).toBe(FAR); });
  it('ince korkuluk kamerayı itmez; açıkta kol tam uzunluktadır', () => { expect(reach(slab(3, 1.05, 1.2))).toBe(FAR); expect(reach(slab(-3, 0, 6))).toBe(FAR); });
});
