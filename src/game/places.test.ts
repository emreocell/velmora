import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import type { RegionId, Terrain } from '../contracts';
import { LORE } from '../story/lore';
import { NPCS } from '../story/npcs';
import { QUESTS } from '../story/quests';
import { Solids } from '../core/solids';
import { testField } from '../world/layout/testWorld';
import { Settlements } from '../world/settlements';
import { anchorsOf, realPlaces as places, standOn, type Place } from './places';

const WILD_NEED: Record<string, string> = { 'last-guardian': 'last-guardian-crown' };
/** Bunların altındaki Camsırt yapı değildir; yerlerini cove.test sınar. */
const ON_WHALE = 'oda-letter';
/** Kahramanın kabaca eni ve boyu. */
const BODY = { radius: 0.35, height: 1.6 };

describe('hikâyenin yerleri', () => {
  let terrain: Terrain;
  const solids = new Solids();
  beforeAll(async () => { terrain = await testField(); for (const s of new Settlements(terrain).solids) solids.add(s); });

  it('her kişinin her durağı haritada vardır', () => {
    const lost = NPCS.flatMap((n) => n.routine.filter((r) => !places.anchor(n.region, r.spot)).map((r) => `${n.id}: ${n.region}/${r.spot}`));
    expect(lost).toEqual([]);
  });
  it('toplanacak ve dövüşülecek her şeyin yeri vardır, sayısı yeter', () => {
    const lost: string[] = [];
    for (const q of QUESTS) for (const [i, { when }] of q.steps.entries()) {
      if (when.on !== 'collect' && when.on !== 'defeat') continue;
      const id = when.on === 'collect' ? when.item : when.target, found = anchorsOf(places, q.region, id).length || anchorsOf(places, q.region, WILD_NEED[id] ?? id).length;
      if (found < (when.on === 'collect' ? when.count ?? 1 : 1)) lost.push(`${q.id}.${i}: ${q.region}/${id} ${found}`);
    }
    expect(lost).toEqual([]);
  });
  it('her taş ve masal keşif olarak yerindedir', () => {
    const known = new Set(places.discoveries.map((d) => d.id));
    expect(LORE.filter((l) => !known.has(l.id)).map((l) => l.id)).toEqual([]);
  });
  it('kimse duvarın içinde ya da havada durmaz', () => {
    const stops: [string, Place][] = [
      ['başlangıç', places.start],
      ...NPCS.flatMap((n) => n.routine.map((r): [string, Place] => [`${n.id} ${r.spot}`, places.anchor(n.region as RegionId, r.spot)!])),
      ...QUESTS.flatMap((q) => q.steps.flatMap(({ when }) => (when.on === 'collect' && when.item !== ON_WHALE ? anchorsOf(places, q.region, when.item).map(({ id, place }): [string, Place] => [id, place]) : []))),
      ...places.discoveries.map((d): [string, Place] => [d.id, d]),
    ];
    const bad = stops.flatMap(([id, place]) => {
      const at = standOn({ terrain, solids }, place, new Vector3()), moved = at.clone(), top = Math.max(terrain.heightAt(at.x, at.z), solids.topAt(at.x, at.z, at.y));
      solids.pushOut(moved, new Vector3(), BODY.radius, BODY.height);
      const inside = moved.distanceTo(at), high = at.y - top;
      return inside > 0.3 || high > 0.4 ? [`${id} (${at.x.toFixed(1)}, ${at.z.toFixed(1)}) içeride ${inside.toFixed(2)} havada ${high.toFixed(2)}`] : [];
    });
    expect(bad).toEqual([]);
  });
});
