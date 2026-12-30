import { expect, it } from 'vitest';
import { STEP } from '../core/loop';
import { GROUND } from '../player/tuning';
import { RIVER_LINES } from '../world/layout';
import { memory, open } from './testing';

it('donmuş suda yürüyen dere yatağının eğimiyle kaymaz', async () => {
  const { player, game } = await open(memory().save()), { ctx } = game, bad: string[] = [];
  let tried = 0;
  for (const { pts } of RIVER_LINES) for (let i = 1; i < pts.length - 1; i += 4) {
    const [x, z] = pts[i] as [number, number];
    if (ctx.terrain.waterAt(x, z) - ctx.terrain.heightAt(x, z) < 0.3) continue;
    for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      player.spawn(x, z, yaw);
      for (const [a, b] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]] as const) ctx.marks.add({ kind: 'frost', x: x + a, z: z + b, radius: 6, strength: 1, seed: 1 });
      for (let t = 0; t < 0.4; t += STEP) game.advance(STEP);
      const { pos } = player.motion, from = pos.clone();
      let slid = 0;
      game.input.set('script', 'forward', true);
      for (let t = 0; t < 0.7; t += STEP) { game.advance(STEP); if (player.motion.mode === 'slide' && ctx.marks.sample(pos.x, pos.z, 'frost') > GROUND.iceHold && ctx.terrain.waterAt(pos.x, pos.z) > ctx.terrain.heightAt(pos.x, pos.z)) slid++; }
      game.input.set('script', 'forward', false);
      tried++;
      const far = Math.hypot(pos.x - from.x, pos.z - from.z);
      if (slid) bad.push(`${x | 0},${z | 0} yaw ${yaw.toFixed(1)}: ${far.toFixed(1)} m, kayma ${slid}`);
    }
  }
  expect(tried).toBeGreaterThan(100);
  expect(bad).toEqual([]);
}, 90_000);
