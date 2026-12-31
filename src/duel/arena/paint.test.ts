import { afterEach, expect, it, vi } from 'vitest';
import { ARENAS } from '../terms';
import { LAND } from './land';
import { paintGround } from './paint';
import { bake, bakeRow, ISLANDS, type Paint } from './paintData';
import { planOf } from './plan';

const sizes = [LAND.res, ISLANDS.res] as const;
afterEach(() => {
  [LAND.res, ISLANDS.res] = sizes;
  vi.unstubAllGlobals();
});

it.each(ARENAS)('%s zemininde iki işçinin katmanları tek parça boyayla aynı', async (id) => {
  LAND.res = 64;
  ISLANDS.res = 32;
  const plan = planOf(id);
  const layers = ({ land, islands }: Paint) => (islands ? [land, islands] : [land])
    .flatMap((t) => [t.a.image.data, t.b.image.data, t.land.image.data]);
  let rows = 0;
  vi.stubGlobal('Worker', class {
    onmessage!: (e: { data: unknown }) => void;
    postMessage({ row }: { row: 0 | 1 }): void {
      this.onmessage({ data: bakeRow(plan, row).map(layers) });
      rows++;
    }
    terminate(): void {}
  });
  const joined = await paintGround(plan, true);
  expect(rows).toBe(2);
  expect(layers(joined)).toEqual(layers(bake(plan)));
});
