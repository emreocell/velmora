/** Otuz altı salkımın en az bu kadarı her yönde ayakta kalır. */
const LEAST = 12;

/** Kök Ana'nın sarayı: galeriye iki merdivenden de yürüyerek çıkılır, dövüşün kök duvarı sütuna girmez. */
import { expect, it } from 'vitest';
import { STEP } from '../core/loop';
import { carried } from '../world/layout';
import { HALL, ISLE } from '../world/settlements/data/rootlibrary';
import { toWorld } from '../world/settlements/plan';
import { Vector3 } from 'three';
import { keepers, memory, open } from './testing';

const FLOOR = ISLE + 6, hall = { ...carried('rootlibrary', { x: HALL[0], z: HALL[1] }), yaw: Math.PI / 4, scale: [1, 1, 1] as [number, number, number] };
const WAYS: Record<string, [number, number][]> = {
  'kök merdiveni': [[-15, 27], [-15, 8], [-15, 0]],
  'uzun yokuş': [[8, 50], [8, 27], [8.2, 24.3], [9.4, 20.8], [12.4, 16.8], [16.6, 12], [17, 4]],
};

it.each(Object.entries(WAYS))('%s galeriye çıkar', async (_, way) => {
  const { game, player, flow } = await open(memory().save()), at = way.map(([x, z]) => toWorld(hall, x, z));
  player.spawn(at[0]![0], at[0]![1], 0); flow.journey.talks.length = 0;
  const stuck: string[] = [];
  for (const [i, [x, z]] of at.slice(1).entries()) {
    let t = 0;
    for (; t < 14 && Math.hypot(x - player.position.x, z - player.position.z) > 0.8; t += STEP) {
      player.rig.yaw = Math.atan2(player.position.x - x, player.position.z - z);
      game.input.stick('script', 0, 1); flow.journey.talks.length = 0; game.advance(STEP);
    }
    if (t >= 14) { stuck.push(`${i + 1}. durak: ${player.position.toArray().map((n) => n.toFixed(1))}`); break; }
  }
  expect(stuck).toEqual([]);
  expect(player.position.y).toBeCloseTo(FLOOR, 0);
}, 60_000);

it('kök duvarı hangi yöne kurulursa kurulsun sütunların arasında kalır', async () => {
  const { game } = await open(memory().save()), at = new Vector3(hall.x, ISLE, hall.z), spot = new Vector3();
  for (const yaw of [0, 0.8, 1.6, 2.4, 3.2, 4]) {
    const foe = (await keepers(game.ctx))['root-mother']!, model = (foe as unknown as { model: unknown }).model as { buildRooms(): void; walls: { solid: { x: number; z: number } }[] };
    foe.wake('root-mother', at, yaw, false);
    // Duvarlar inikken katı değildir; ölçülen yalnız saraydır.
    model.buildRooms();
    for (const { solid: { x, z } } of model.walls) expect(game.solids.pushOut(spot.set(x, game.ctx.terrain.heightAt(x, z) + 2.5, z), new Vector3(), 0.9, 1)).toBe(false);
    expect(model.walls.length).toBeGreaterThanOrEqual(LEAST);
  }
}, 60_000);
