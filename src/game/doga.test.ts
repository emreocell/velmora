import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { MAX_FRAME } from '../core/loop';
import { FLY, GROUND } from '../player/tuning';
import { CLOUD_LEVEL, ICE_LEVEL, MESAS, WORLD_HALF, anchor, carried } from '../world/layout';
import { CURRENT_LINES } from '../world/layout/currents';
import { memory, open } from './testing';

/** Hikâyesiz oyun: yalnız beden ve doğa. */
const stand = async (x: number, z: number, yaw = 0, y?: number) => {
  const s = await open(memory().save());
  s.flow.idle = false;
  s.player.motion.canFly = true;
  s.player.spawn(x, z, yaw, y);
  const run = (seconds: number, stop: () => boolean = () => false): void => { for (let t = 0; t < seconds && !stop(); t += MAX_FRAME) { s.flow.journey.talks.length = 0; s.game.advance(MAX_FRAME); } };
  return { ...s, run, motion: s.player.motion };
};

describe('su, buz, bulut ve rüzgâr', () => {
  it('köprüden bulut denizine düşen, can yitirmeden bastığı yere döner', async () => {
    const mesa = MESAS.find((m) => m.id === 'mesa-bells')!, { player, motion, run } = await stand(mesa.x, mesa.z);
    run(1);
    const hp = player.hp, from = motion.pos.clone();
    motion.pos.set(mesa.x + mesa.r + 14, CLOUD_LEVEL + 20, mesa.z + mesa.r + 14); motion.mode = 'air';
    run(6, () => motion.carried);
    expect(motion.carried).toBe(true);
    run(5, () => !motion.carried && motion.grounded);
    expect(motion.pos.distanceTo(from)).toBeLessThan(2);
    expect(player.hp).toBe(hp);
  });
  it('asa bulut denizinin üstünde süzülür', async () => {
    const gap = carried('windteeth', { x: -740, z: 150 }), { motion, run, game } = await stand(gap.x, gap.z, 0, CLOUD_LEVEL + 30);
    motion.mode = 'air'; motion.mount();
    game.input.set('script', 'descend', true);
    run(6);
    expect(motion.pos.y).toBeGreaterThan(CLOUD_LEVEL);
  });
  it('gök yolu uçanı taşır', async () => {
    const line = CURRENT_LINES.find((l) => l.plan.id === 'sky-south')!, k = 6 * Math.floor(line.count / 2), at = line.pts.subarray(k, k + 6);
    const { motion, run } = await stand(at[0]!, at[2]!, Math.atan2(-at[3]!, -at[5]!), at[1]!);
    motion.mode = 'air'; motion.mount();
    const from = motion.pos.clone();
    run(3);
    expect(motion.pos.distanceTo(from)).toBeGreaterThan(FLY.cruise * 3);
  });
  it('kenar rüzgârı hızlanan asayı bile haritada tutar, bırakınca geri çevirir', async () => {
    const { motion, run, game } = await stand(-300, WORLD_HALF - 100, Math.PI, 90);
    motion.mode = 'air'; motion.mount();
    game.input.set('script', 'forward', true); game.input.set('script', 'dash', true);
    run(20);
    expect(motion.pos.z).toBeLessThan(WORLD_HALF);
    const far = motion.pos.z;
    game.input.releaseAll('script');
    run(4);
    expect(motion.pos.z).toBeLessThan(far - 15);
  });
  it('derin suda batmaz, buzda ayağı kurudur', async () => {
    const bay = carried('mirrorcove', { x: 900, z: 740 }), rink = anchor('froststrait', 'frost-stag')!, sea = await stand(bay.x, bay.z);
    sea.run(1);
    expect(sea.motion.pos.y).toBeCloseTo(-GROUND.waterDepth, 1);
    const ice = await stand(rink.x, rink.z);
    ice.run(1);
    expect(ice.motion.pos.y).toBeCloseTo(ICE_LEVEL, 1);
    expect(ice.game.ctx.terrain.normalAt(rink.x, rink.z, new Vector3()).y).toBeGreaterThan(0.99);
  });
});
