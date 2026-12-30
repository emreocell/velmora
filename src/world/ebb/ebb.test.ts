import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Terrain } from '../../contracts';
import { Solids } from '../../core/solids';
import { anchor, EBB_ANCHORS, placeY } from '../layout';
import { testField } from '../layout/testWorld';
import { Settlements } from '../settlements';
import type { HeightField } from '../terrain/field';
import { bedAt } from './bed';
import { BERTH, DROP, EDGE, HEART, seaLevel, setTide } from './tide';

let field: HeightField;
beforeAll(async () => { field = await testField(); });
afterEach(() => { setTide(1); });

const wet = (x: number, z: number): boolean => field.waterAt(x, z) > field.groundAt(x, z);
const onBed = EBB_ANCHORS.filter((a) => a.id !== 'lamp');

describe('gelgit', () => {
  it('deniz yerindeyken düzey her yerde sıfırdır', () => { for (const [x, z] of [[735, 345], [0, 0], [900, 600]] as const) expect(seaLevel(x, z)).toBe(0); });
  it('çekilince koyda alçalır, uzakta kıpırdamaz', () => {
    setTide(0); expect(seaLevel(HEART.x, HEART.z)).toBeCloseTo(-DROP); expect(seaLevel(HEART.x + EDGE + 1, HEART.z)).toBe(0);
    let last = -DROP; for (let r = 0; r <= EDGE; r += 5) { const y = seaLevel(HEART.x + r, HEART.z); expect(y).toBeGreaterThanOrEqual(last - 1e-9); last = y; }
  });
  it('dönen su ışığa önden koşar, sonda iz kalmaz', () => {
    setTide(0.5, 1, { x: 700, z: 320 }); expect(seaLevel(700, 320)).toBeGreaterThan(seaLevel(780, 420) + 0.5);
    setTide(1, 0, { x: 700, z: 320 }); expect(seaLevel(700, 320)).toBe(0);
  });
});

describe('yatak', () => {
  it('duraklar deniz yerindeyken su altında, çekilince kurudur', () => {
    expect(onBed.filter((a) => !wet(a.x, a.z)).map((a) => a.id)).toEqual([]);
    setTide(0); expect(onBed.filter((a) => wet(a.x, a.z)).map((a) => a.id)).toEqual([]);
  });
  it('yürünecek kadar düzdür', () => {
    const steep: string[] = [];
    for (let x = 660; x <= 850; x += 5) for (let z = 230; z <= 440; z += 5) if (field.groundAt(x, z) < -1.5 && Math.abs(bedAt(x + 1, z) - bedAt(x, z)) > 0.45) steep.push(`${x},${z}`);
    expect(steep).toEqual([]);
  });
  it('iskeleden balinaya kuru yürünür', () => {
    setTide(0); const a = anchor('mirrorcove', 'sea-bed')!;
    for (let k = 0; k <= 1; k += 0.05) expect(wet(a.x + (BERTH.x - a.x) * k, a.z + (BERTH.z - a.z) * k)).toBe(false);
  });
  it('lambanın yanında durulacak bir kat vardır', () => {
    const solids = new Solids(); for (const s of new Settlements(field as unknown as Terrain).solids) solids.add(s);
    const lamp = anchor('mirrorcove', 'lamp')!, y = placeY(field as unknown as Terrain, lamp); expect(Math.abs(solids.topAt(lamp.x, lamp.z, y + 0.8) - y)).toBeLessThan(0.8);
  });
});
