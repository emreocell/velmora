import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { MAX_FRAME } from '../core/loop';
import { NPCS } from '../story/npcs';
import { flatDistance, standOn } from './places';
import { memory, open } from './testing';
import { CROWD, DETOUR, PEOPLE } from './tuning';

/** En uzun yürüyüşe tanınan süre, sn. */
const LONGEST = 110;

it('kişiler duraktan durağa evin içinden geçmeden, zıplamadan yürür', async () => {
  const { game, flow } = await open(memory().save()), { people } = flow, { ctx } = game, wrong: string[] = [], player = new Vector3(), from = new Vector3(), to = new Vector3(), probe = new Vector3(), last = new Vector3();
  const lift = (p: Vector3): number => p.y - ctx.terrain.heightAt(p.x, p.z);
  let walks = 0;
  for (const npc of NPCS) for (const [i, routine] of npc.routine.entries()) {
    const next = npc.routine[(i + 1) % npc.routine.length]!, a = people.placeOf(npc, routine), b = people.placeOf(npc, next);
    if (!a || !b || a === b) continue;
    const far = flatDistance(standOn(ctx, a, from), standOn(ctx, b, to));
    if (far > PEOPLE.stroll || Math.abs(lift(from) - lift(to)) > DETOUR.floor) continue;
    walks++;
    people.reset();
    game.air.hour = routine.from + 0.01; people.update(0, 0, player.copy(from));
    game.air.hour = next.from + 0.01; people.update(0, 0, player);
    const { goal, view: { position } } = people.find(npc.id)!;
    let inside = 0, jump = 0, t = 0;
    last.copy(position);
    for (; t < LONGEST && flatDistance(position, goal) > 0.3; t += MAX_FRAME) {
      people.update(MAX_FRAME, t, player.copy(position));
      jump = Math.max(jump, position.distanceTo(last)); last.copy(position);
      if (flatDistance(position, goal) > DETOUR.near && game.solids.pushOut(probe.copy(position), new Vector3(), DETOUR.body - 0.05, PEOPLE.tall)) inside += MAX_FRAME;
    }
    if (t >= LONGEST || inside > 0.5 || jump > 0.6) wrong.push(`${npc.id} ${routine.spot}→${next.spot} ${far.toFixed(0)} m: ${t.toFixed(0)} sn, içerde ${inside.toFixed(1)} sn, kalan ${flatDistance(position, goal).toFixed(1)}, sıçrama ${jump.toFixed(2)}`);
  }
  expect(walks).toBeGreaterThan(30);
  expect(wrong).toEqual([]);
}, 60_000);

it('aynı durağı paylaşanlar iç içe durmaz', async () => {
  const { game, flow: { people } } = await open(memory().save()), close: string[] = [], far = new Vector3();
  for (let hour = 0; hour < 24; hour++) {
    game.air.hour = hour; people.update(0, 0, far);
    people.list.forEach((a, i) => people.list.slice(i + 1).forEach((b) => { if (a.around && b.around && a.goal.distanceTo(b.goal) < CROWD.apart) close.push(`${hour}:00 ${a.npc.id} ile ${b.npc.id}`); }));
  }
  expect(close).toEqual([]);
}, 60_000);
