import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { Furrow } from './furrow';

const DT = 1 / 60, SPEED = 20;
/** Sudan karaya düz uçuş; `water` sınırından sonra altı kuru. */
const fly = (seconds: number, water: number): Furrow => {
  const furrow = new Furrow(), at = new Vector3(), flow = new Vector3(SPEED, 0, 0);
  for (let t = 0; t < seconds; t += DT) { at.x += SPEED * DT; const wet = at.x < water; furrow.update(DT, at, flow, wet ? 2 : -Infinity, wet ? 1 : 0); }
  return furrow;
};

it('suya yakın uçuşun arkasında açılan köpük kalır, karada iz bırakmaz ve söner', () => {
  const wet = fly(1.5, Infinity), p = wet.mesh.geometry.attributes.position!, width = (i: number): number => Math.abs(p.getZ(i * 2) - p.getZ(i * 2 + 1));
  expect(wet.mesh.visible).toBe(true);
  expect(width(12)).toBeGreaterThan(width(2) * 1.5);
  expect(Array.from(p.array).every(Number.isFinite)).toBe(true);
  expect(fly(1.5, 0).mesh.visible).toBe(false);
  const left = fly(1.2, 10);
  expect(left.mesh.visible).toBe(true);
  expect(Array.from(left.mesh.geometry.attributes.position!.array).every(Number.isFinite)).toBe(true);
  expect(fly(4, 10).mesh.visible).toBe(false);
});
