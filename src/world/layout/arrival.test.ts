/** Harita küçülmeden önceki kayıt: eski yerler bölgelerin `home` koordinatlarıdır. */
import { beforeAll, expect, it } from 'vitest';
import type { Terrain } from '../../contracts';
import { Solids } from '../../core/solids';
import { Settlements } from '../settlements';
import type { HeightField } from '../terrain/field';
import { arrival, standable } from './arrival';
import { ANCHORS, BRIDGES, DISCOVERIES, REGIONS, SPAWN, anchor, shiftOf } from './index';
import { testField } from './testWorld';

const havens = [{ x: SPAWN[0], z: SPAWN[1] }, anchor('observatory', 'dome')!, anchor('goldenfield', 'square')!, anchor('mirrorcove', 'pier')!, anchor('windteeth', 'fire')!, anchor('rootlibrary', 'door')!, anchor('ashcrown', 'camp')!];
let field: HeightField, solids: Solids;
beforeAll(async () => { field = await testField(); solids = new Solids(); for (const s of new Settlements(field as unknown as Terrain).solids) solids.add(s); });

it('güvenli yerler gerçekten güvenlidir', () => { expect(havens.filter((h) => !standable(field, solids, h))).toEqual([]); });
it('eski kayıt suda, uçurumda ve bulutta açılmaz', () => {
  const old = [...ANCHORS, ...DISCOVERIES].map((a) => { const [dx, dz] = shiftOf(a.region); return { x: a.x - dx, z: a.z - dz }; });
  const between = REGIONS.flatMap((a) => REGIONS.map((b) => ({ x: (a.home[0] + b.home[0]) / 2, z: (a.home[1] + b.home[1]) / 2 })));
  expect([...old, ...between].filter((p) => !standable(field, solids, arrival(field, solids, p, havens)))).toEqual([]);
});
it('yeni kayıt kıpırdamaz', () => {
  const dry = [...ANCHORS, ...DISCOVERIES, ...BRIDGES.map((b) => ({ x: (b.a[0] + b.b[0]) / 2, z: (b.a[2] + b.b[2]) / 2 }))];
  expect(dry.filter((p) => arrival(field, solids, p, havens) !== p)).toEqual([]);
});
