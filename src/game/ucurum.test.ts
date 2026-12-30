import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { MAX_FRAME } from '../core/loop';
import { MESAS } from '../world/layout';
import { hurt, playTo } from './testing';

it('turnanın rüzgârı uçurumdan atınca kahraman tepeye döner, dövüş ve kalan can sürer', async () => {
  const { game, player, flow } = await playTo('wind.6');
  const run = (seconds: number, stop: () => boolean): void => { for (let t = 0; t < seconds && !stop(); t += MAX_FRAME) { flow.journey.talks.length = 0; game.advance(MAX_FRAME); } };
  game.input.releaseAll('script');
  const nest = flow.encounters.guardian?.foe.position ?? new Vector3(), mesa = MESAS.reduce((a, b) => (Math.hypot(a.x - player.position.x, a.z - player.position.z) < Math.hypot(b.x - player.position.x, b.z - player.position.z) ? a : b));
  const out = new Vector3(mesa.x - nest.x, 0, mesa.z - nest.z).setLength(1);
  if (player.motion.mode === 'ride') player.motion.dismount();
  player.spawn(mesa.x, mesa.z, 0);
  run(4, () => flow.encounters.guardian !== null && player.motion.grounded);
  expect(flow.encounters.guardian).not.toBeNull();
  run(1, () => false);
  // Kenarda yakalar: savrulan kendi başına dönemez.
  player.motion.pos.x = mesa.x + out.x * (mesa.r + 5); player.motion.pos.z = mesa.z + out.z * (mesa.r + 5);
  player.motion.mode = 'air';
  player.immune = 0;
  player.hit({ ...hurt(12), element: 'wind', stagger: 1, dir: out });
  const { hp } = player;
  run(12, () => player.motion.carried);
  expect(player.motion.carried).toBe(true);
  expect(player.hp).toBe(hp);
  run(6, () => !player.motion.carried && player.motion.grounded);
  expect(Math.hypot(player.position.x - mesa.x, player.position.z - mesa.z)).toBeLessThan(mesa.r);
  expect(player.hp).toBeGreaterThan(0);
  expect(flow.encounters.guardian?.foe.alive).toBe(true);
}, 60_000);
