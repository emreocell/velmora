import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Breeze, mesh, tufts } from './canli';
import plan from './canli.json';

it('parçaların ağı yaprağın içinde kalır, dosyaları yerindedir', () => {
  const { points, faces } = mesh(), count = points.length / 13; expect(count).toBeLessThan(65536); expect(Math.max(...faces)).toBe(count - 1);
  for (let i = 0; i < points.length; i += 13) { expect(points[i + 2]).toBeLessThanOrEqual(plan.yaprak[0]!); expect(points[i + 3]).toBeLessThanOrEqual(plan.yaprak[1]!); } expect(points.every(Number.isFinite)).toBe(true);
  for (const f of ['arka', 'ust']) expect(existsSync(`public/site/canli/altlik-${f}.avif`)).toBe(true);
});
it('tutamlar tarlanın bir ucundan öbürüne iner', () => { const t = tufts(); expect(t.length / 6).toBeLessThan(4000); expect(t[1]).toBeGreaterThan(plan.ufuk); expect(t[t.length - 5]).toBeGreaterThan(plan.boy[1]!); });
it('imleç rüzgârı buğdayı gittiği yöne yatırır, buğday sonra doğrulup durur', () => {
  const b = new Breeze(); for (let i = 0; i < 10; i++) { b.blow(900 - i * 20, 800, -1200, 0); b.step(1 / 60); } expect(Math.min(...b.bend)).toBeLessThan(-8); expect(Math.max(...b.bend)).toBeLessThan(1);
  for (let i = 0; i < 1200 && b.awake; i++) b.step(1 / 60); expect(b.awake).toBe(false); expect(Math.max(...b.bend.map(Math.abs))).toBe(0);
});
