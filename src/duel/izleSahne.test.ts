import { describe, expect, it, vi } from 'vitest';
import { STEP } from '../core/loop';
import { DuelClient } from './client';
import { FoeSpells } from './foeSpells';
import { openBlind } from './open';
import type { Rival } from './client';
import { SEATS } from './rules';
import { arena } from './testkit';

const STAFF = { weapon: 'staff', spare: 'bow', element: 'storm', outfit: 'cirak' } as const, SWORD = { weapon: 'sword', spare: 'bow', element: 'fire', outfit: 'cirak' } as const;

describe('izleyenin sahnesi', () => {
  it('iki dövüşçüyü yerinde, canı ve büyüsüyle gösterir; kendi kahramanı görünmez, çıkınca geri gelir', async () => {
    const a = await arena(11, { delay: 0.02, jitter: 0, loss: 0 }, [STAFF, SWORD]), w = new DuelClient();
    const table = await openBlind({ client: w, clock: a.room.clock, seed: 5 }), { bout, player } = table, sewn: string[] = []; bout.tailor = (_, outfit) => { sewn.push(outfit); return new Promise(() => {}); }; bout.prepare(); bout.prepare(); expect([sewn, player.body.object.visible, bout.ring!.first.alive]).toEqual([['cirak'], true, false]);
    w.watching = true; const mine = vi.spyOn(w, 'pose'), begun = vi.spyOn(FoeSpells.prototype, 'begin');
    a.room.join(w, a.clients[0].code, 'izleyen'); for (const c of a.clients) c.wear(c.gear, true); const faces: (Rival | null)[] = [], far: number[][] = [[], []], sides = new Set<unknown>(); bout.hooks = { peer: (r) => { faces.push(r); } };
    a.run(30, () => {
      table.game.advance(STEP); if (w.view.phase !== 'fight' || a.clients[0].view.phase !== 'fight') return;
      for (const s of SEATS) { const at = bout.ring!.at(s); far[s]!.push(at.position.distanceTo(a.tables[s].player.position)); expect(at.hp).toBe(w.view.hp[s]); }
    });
    expect(sewn).toHaveLength(1); expect(faces.length).toBeGreaterThan(0); expect(player.body.object.visible).toBe(false); expect(mine).not.toHaveBeenCalled(); expect(bout.meeting).toBe(false);
    for (const s of SEATS) { const sorted = far[s]!.sort((x, y) => x - y); expect(sorted.length).toBeGreaterThan(600); expect(sorted[Math.floor(sorted.length * 0.9)]).toBeLessThan(4); }
    const hands = (bout.ring as unknown as { hands: FoeSpells[] }).hands; for (const h of begun.mock.contexts) if (hands.includes(h as FoeSpells)) sides.add(h); expect(sides.size).toBe(2);
    w.leave(); w.watching = false; for (let k = 0; k < 5; k++) table.game.advance(STEP);
    expect(player.body.object.visible).toBe(true); expect(bout.ring!.first.alive).toBe(false);
    for (const t of [...a.tables, table]) t.game.dispose(); vi.restoreAllMocks();
  }, 60_000);
});
