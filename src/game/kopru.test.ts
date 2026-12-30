import { describe, expect, it } from 'vitest';
import { MAX_FRAME } from '../core/loop';
import { BRIDGES } from '../world/layout';
import { memory, open } from './testing';

/** Köprü başından bu kadar geride başlar, sonunu bu kadar geçince varmıştır; ipin en çok sarkması, m. */
const RUN_UP = 3, PAST = 2, SAG = 4;
const PACE = 2.5;

describe('köprüler', () => {
  it('her köprü iki yönde de düşmeden yürünür', async () => {
    const { game, player, flow } = await open(memory().save()), stuck: string[] = [];
    flow.idle = false;
    for (const bridge of BRIDGES) for (const [name, a, b] of [['gidiş', bridge.a, bridge.b], ['dönüş', bridge.b, bridge.a]] as const) {
      const long = Math.hypot(b[0]! - a[0]!, b[2]! - a[2]!), dx = (b[0]! - a[0]!) / long, dz = (b[2]! - a[2]!) / long, floor = Math.min(a[1]!, b[1]!) - SAG;
      player.spawn(a[0]! - dx * RUN_UP, a[2]! - dz * RUN_UP, Math.atan2(-dx, -dz), a[1]! + 1);
      game.input.set('script', 'forward', true);
      const along = (): number => (player.position.x - a[0]!) * dx + (player.position.z - a[2]!) * dz;
      let low = Infinity;
      for (let t = 0; t < (long + RUN_UP + PAST) / PACE && along() < long + PAST && !player.motion.carried; t += MAX_FRAME) { flow.journey.talks.length = 0; game.advance(MAX_FRAME); low = Math.min(low, player.position.y); }
      game.input.releaseAll('script');
      if (along() < long + PAST || low < floor) stuck.push(`${bridge.id} ${name}: ${along().toFixed(1)}/${long.toFixed(1)} m, en alçak ${low.toFixed(1)} (${floor.toFixed(1)})`);
    }
    expect(stuck).toEqual([]);
  }, 120_000);
});
