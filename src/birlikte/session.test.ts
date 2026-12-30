import { describe, expect, it, vi } from 'vitest';
import { createRng } from '../core/rng';
import { plain } from './crew.testkit';
import { openBlind, type Table } from './open';
import { CoopSession } from './session';
import { STEP } from './wire.testkit';

vi.setConfig({ testTimeout: 60_000 });
describe('robotla deneme', () => {
  it('robot odaya gelir, hazır olur, dövüş başlar; ayrılınca iz kalmaz', async () => {
    const land = plain(), rng = createRng(3); let robot: Table | null = null;
    const session: CoopSession = new CoopSession({ server: '', clock: () => 0, dial: () => { throw new Error('ağ yok'); }, rng, warden: () => mine.bout.keeper, companion: async (client, clock) => (robot = await openBlind({ client, clock, ...land, seed: 9 })) });
    const mine = await openBlind({ client: session.client, clock: session.now, ...land, hosting: () => session.hosting }), { client } = session, { bout } = mine; bout.hooks = session.heard;
    const step = (): void => { session.step(STEP); mine.game.advance(STEP); }, until = async (done: () => boolean, most = 1500): Promise<void> => { for (let i = 0; i < most && !done(); i++) { step(); if (i % 8 === 0) await new Promise((r) => { setTimeout(r); }); } expect(done()).toBe(true); };
    await session.spar('Ada', 'frost-stag'); expect(session.practice).toBe(true); expect(session.waiting).toBe(false); expect(client.owner).toBe(true);
    await until(() => client.crew[1]?.ready === true && client.crew[1].set && !bout.loading); expect(client.crew[1]?.name).toBe('Robot'); expect(client.phase).toBe('lobby');
    for (const t of [mine, robot!]) for (const s of [0, 1] as const) { const { x, z } = t.bout.lair.stand(s, true), { position: p } = s === t.bout.client.seat ? t.player : t.bout.mates.at(s).puppet; expect(Math.hypot(p.x - x, p.z - z), `koltuk ${s}`).toBeLessThan(0.1); }
    client.wear(client.gear, true); await until(() => bout.fighting); expect(bout.lair.pack!.foe.alive).toBe(true); await until(() => bout.lair.pack!.model.hp < bout.lair.pack!.model.maxHp, 1200);
    session.leave(); step(); expect(session.practice).toBe(false); expect(client.code).toBe(''); expect(bout.meeting).toBe(true);
    const { x, z } = bout.lair.stand(0, true); expect(Math.hypot(mine.player.position.x - x, mine.player.position.z - z)).toBeLessThan(0.1); expect(bout.lair.pack!.foe.alive).toBe(false); mine.game.dispose();
  });
});
