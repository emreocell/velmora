import { Vector3, Vector4 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Combatant } from '../../../contracts';
import type { Petals } from '../../../fx/arcane/petals';
import type { Act } from '../../act';
import { footOf, iceTall, isGiant, shackle } from './shackle';

const act = { ground: () => 0, ctx: { camera: { getWorldPosition: (out: Vector3) => out.set(0, 2, 12) } }, rng: { range: (a: number, b: number) => (a + b) / 2, next: () => 0.5 }, count: (n: number) => n } as unknown as Act;
const body = (height: number, joints: Vector4[] = []): Combatant => ({ position: new Vector3(0, 0, 0), height, radius: height / 4, joints: (out: Vector4[]) => { joints.forEach((j, i) => { (out[i] ??= new Vector4()).copy(j); }); return joints.length; } }) as unknown as Combatant;
const grown = (u: Combatant): { root: Vector3; length: number }[] => { const out: { root: Vector3; length: number }[] = []; shackle(act, { add: (s: { root: Vector3; length: number }) => out.push({ root: s.root.clone(), length: s.length }) } as unknown as Petals, u, 1); return out; };

describe('buz ve bedenin boyu', () => {
  it('buz küçükte bedenle büyür, büyükte sınırda kalır', () => {
    expect(iceTall(body(1.8))).toBeCloseTo(1.8);
    for (const tall of [3, 8, 30]) expect(iceTall(body(tall))).toBeLessThanOrEqual(2.4);
    expect([1.8, 3.5, 8].map((h) => isGiant(body(h)))).toEqual([false, false, true]);
  });
  it('devde yalnız ayaklara ve dizlere tutunur, gövdeye çıkmaz', () => {
    const giant = body(14, [new Vector4(-2, 0.3, 0, 1.2), new Vector4(2, 0.3, 0, 1.2), new Vector4(2, 3.5, 0, 0.8)]), leaves = grown(giant);
    expect(leaves.length).toBeGreaterThan(10);
    for (const { root, length } of leaves) { expect(length).toBeLessThan(2.5); expect(root.y + length).toBeLessThan(giant.height * 0.45); }
  });
  it('ayağı bilinmeyen devin çevresini sarar', () => { for (const { root } of grown(body(12))) expect(Math.hypot(root.x, root.z)).toBeGreaterThan(1.2); });
  it('çan en yakın ayağın önüne iner', () => {
    const at = footOf(act, body(14, [new Vector4(-3, 0.3, 0, 1), new Vector4(3, 0.3, 0, 1), new Vector4(3, 4, 1, 1)]), new Vector3(4, 0, 10), new Vector3());
    expect(at.x).toBeGreaterThan(2.9); expect(at.z).toBeGreaterThan(1.5); expect(at.z).toBeLessThan(2.5);
  });
});
