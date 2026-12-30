/** Geçitler ve ışıklar: dereyi geçen her köprü yürünür, ışık noktaları yerden yukarıdadır, bitki yapıya girmez. */
import { beforeAll, expect, it } from 'vitest';
import type { Solid, Terrain } from '../../contracts';
import { BRIDGES } from '../layout';
import { testField } from '../layout/testWorld';
import { isHouse } from './parts';
import { groundUnder } from './plan';
import { Settlements } from '.';

/** `DROP`: evin tabanında kabul edilen en çok kot farkı; altını taş temel doldurur. */
const DROP = 4, STEP_UP = 0.45, STRIDE = 0.25, BODY = 0.3, HEIGHT = 1.7;
let town: Settlements, ground: (x: number, z: number) => number;
beforeAll(async () => { const field = await testField(); ground = (x, z) => field.heightAt(x, z); town = new Settlements(field as unknown as Terrain); });

const over = (s: Solid, x: number, z: number): boolean => { const c = Math.cos(s.yaw ?? 0), k = Math.sin(s.yaw ?? 0), dx = x - s.x, dz = z - s.z; return Math.abs(dx * c - dz * k) < (s.halfX ?? s.radius!) && Math.abs(dx * k + dz * c) < (s.halfZ ?? s.radius!); };

it('her köprü bir uçtan öbürüne adımla geçilir', () => {
  const broken = BRIDGES.flatMap(({ id, a, b }) => {
    const long = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.ceil(long / STRIDE), close = town.solids.filter((s) => Math.hypot(s.x - a[0], s.z - a[2]) < long + 8); let y = a[1];
    for (let i = 0; i <= n; i++) {
      const x = a[0] + ((b[0] - a[0]) * i) / n, z = a[2] + ((b[2] - a[2]) * i) / n, next = Math.max(ground(x, z), ...close.filter((s) => s.top <= y + STEP_UP && over(s, x, z)).map((s) => s.top));
      if (next < y - 2 * STEP_UP) return [`${id} ${i}/${n}: ${y.toFixed(1)} → ${next.toFixed(1)}`];
      y = next;
    }
    return Math.abs(y - b[1]) > 2 * STEP_UP ? [`${id} sonu ${y.toFixed(1)}, beklenen ${b[1]}`] : [];
  });
  expect(broken).toEqual([]);
});

it('hiçbir ev uçuruma taşmaz', () => {
  const edge = town.sites.flatMap((s) => s.placed.filter((p) => !p.held && isHouse(p.part)).flatMap((p) => { const { low, high } = groundUnder({ heightAt: ground }, p); return high - low > DROP ? [`${p.part} ${p.x.toFixed(1)}, ${p.z.toFixed(1)}: ${(high - low).toFixed(1)}`] : []; }));
  expect(edge).toEqual([]);
});

it('ışıklar yerin üstündedir', () => {
  expect(town.lampSpots.length).toBeGreaterThan(0);
  expect(town.lampSpots.filter((l) => l.y < ground(l.x, l.z)).map((l) => `${l.kind} ${l.x.toFixed(1)}, ${l.z.toFixed(1)}`)).toEqual([]);
});

it('evin içinde bitki bitmez, uzak kırda serbesttir', () => {
  const grown = town.sites.flatMap((s) => s.placed.filter((p) => isHouse(p.part) && town.keepAt(p.x, p.z) > 0));
  expect(grown).toEqual([]);
  expect(town.keepAt(-300, 200)).toBe(1);
});

it('atölyenin kapısından ocağın önüne yürünür', () => {
  const shop = town.sites.flatMap((s) => s.placed).find((p) => p.part === 'koy2/atolye')!, scale = shop.scale[0], c = Math.cos(shop.yaw), k = Math.sin(shop.yaw);
  const path: [number, number][] = [[0.6, 7], [0.95, 3.6], [1.1, 1.4]], close = town.solids.filter((s) => Math.hypot(s.x - shop.x, s.z - shop.z) < 14);
  const at = (u: number, v: number): [number, number] => [shop.x + (u * c + v * k) * scale, shop.z + (v * c - u * k) * scale];
  const body = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4) * BODY, Math.sin((i * Math.PI) / 4) * BODY] as const);
  let y = ground(...at(...path[0]!)); const start = y;
  for (let leg = 1; leg < path.length; leg++) for (let i = 1, [a, b] = [path[leg - 1]!, path[leg]!], n = 20; i <= n; i++) {
    const [x, z] = at(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n);
    y = Math.max(ground(x, z), ...close.filter((s) => s.top <= y + STEP_UP && over(s, x, z)).map((s) => s.top));
    expect(close.filter((s) => s.top > y + STEP_UP && s.bottom < y + HEIGHT && body.some(([dx, dz]) => over(s, x + dx, z + dz)))).toEqual([]);
  }
  expect(y - start).toBeGreaterThan(0.4);
});
