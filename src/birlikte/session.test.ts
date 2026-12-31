import { describe, expect, it, vi } from 'vitest';
import { createRng } from '../core/rng';
import type { Link } from '../net/link';
import { MemoryWire } from '../net/memory';
import { plain } from './crew.testkit';
import { ASIDE } from './balance';
import { coopHub } from './hub';
import { openBlind, type Table } from './open';
import type { Den } from './room';
import { CoopSession } from './session';
import { STEP, Stub } from './wire.testkit';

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

/** Sunucusu ve doğrudan yolu sahte iki sekme; koruyucu yerine sahte bekçi. */
function town({ most = 3, up = true, peers = true } = {}) {
  let now = 50; const rng = createRng(5), clock = (): number => now, stub = (): Den => Object.assign(new Stub(clock), { ready: true, still: false, broken: false, hear: () => true, field() {}, step() {}, dispose() {} });
  const state = { up, dials: 0, asked: [] as string[] }, hub = coopHub(() => rng.next(), clock, most, stub), wires: MemoryWire[] = [], doors = new Map<string, (l: Link) => void>();
  const line = (): MemoryWire => { const w = new MemoryWire(() => rng.next(), { delay: 0.02, jitter: 0, loss: 0 }); w.now = now; wires.push(w); return w; };
  const connect = (code: string, accept: (l: Link) => void, _f: unknown, table: { star?: string }): (() => void) => { state.asked.push(code); if (table.star === 'host') { doors.set(code, accept); return () => doors.delete(code); } const host = doors.get(code); if (host) { const w = line(); host(w.b); accept(w.a); } return () => undefined; };
  const tab = (): CoopSession => { const s: CoopSession = new CoopSession({ server: 'wss://oyun.example/birlikte', clock, rng, warden: () => new Stub(clock), companion: () => Promise.reject(new Error('yok')),
    dial: () => { state.dials++; if (!state.up) throw new Error('kapalı'); const w = line(); w.b.listen(hub.accept((t) => w.b.send(t), () => w.b.close())); return w.a; }, ...(peers && { peers: () => Promise.resolve({ connect } as never) }) }); s.client.events = s.heard; return s; };
  const run = async (seconds: number, ...tabs: CoopSession[]): Promise<void> => { for (let i = 0; i < seconds / STEP; i++) { now += STEP; hub.tick(); for (const w of wires) w.advance(now); for (const s of tabs) { s.step(STEP); s.client.update(s.now(), STEP); } if (i % 10 === 0) await new Promise((r) => { setTimeout(r); }); } };
  return { hub, state, wires, tab, run };
}
describe('sunucu varken', () => {
  it('oda sunucuda, seçilen koruyucuyla açılır; koda giren aynı odaya oturur, kimse hakem değildir', async () => {
    const { hub, state, tab, run } = town(), a = tab(), b = tab(); a.open('Ada', 'cliff-crane'); await run(0.5, a); expect(a.client.code).toHaveLength(5); expect(a.client.code[0]).not.toBe(ASIDE); expect(a.client.kind).toBe('cliff-crane'); expect(a.hosting).toBe(false); expect(a.served).toBe(true);
    b.enter(a.client.code, 'Deniz'); await run(0.5, a, b); expect(b.client.seat).toBe(1); expect(a.client.company).toBe(1); expect(hub.size).toEqual({ rooms: 1, guests: 2 }); expect(state.asked).toEqual([]);
  });
  it('sunucuya ulaşılamazsa oda bu sekmede kurulur; kodunu alan doğrudan o sekmeye gider', async () => {
    const { hub, state, tab, run } = town({ up: false }), a = tab(), b = tab(); a.open('Ada', 'root-mother'); await run(0.5, a); expect(a.trouble).toBeNull(); expect(a.hosting).toBe(true); expect(a.served).toBe(false); expect(a.client.kind).toBe('root-mother'); expect(a.client.code[0]).toBe(ASIDE);
    state.up = true; const { dials } = state; b.enter(a.client.code, 'Deniz'); await run(0.8, a, b); expect(b.client.code).toBe(a.client.code); expect(a.client.company).toBe(1); expect(state.dials).toBe(dials); expect(hub.size.rooms).toBe(0);
    a.leave(); a.open('Ada', 'frost-stag'); await run(0.5, a); expect(a.served).toBe(true); expect(a.hosting).toBe(false); // sunucu geri gelince yine önce o
  });
  it('sunucu dolu ya da suskunsa da oda açılır; doğrudan yol yoksa sorun söylenir', async () => {
    const full = town({ most: 1 }), a = full.tab(), b = full.tab(); a.open('Ada', 'frost-stag'); await full.run(0.4, a); b.open('Ege', 'frost-stag'); await full.run(0.6, a, b); expect(a.served).toBe(true); expect(b.hosting).toBe(true); expect(b.client.inRoom).toBe(true);
    const mute = town(), c = mute.tab(); c.open('Ada', 'frost-stag'); mute.wires[0]!.a.send = () => undefined; mute.wires[0]!.b.send = () => undefined; for (const w of mute.wires) w.b.listen({ message: () => undefined, close: () => undefined }); await mute.run(9, c); expect(c.hosting).toBe(true);
    const lone = town({ up: false, peers: false }), d = lone.tab(); d.open('Ada', 'frost-stag'); await lone.run(0.3, d); expect(d.trouble).toBe('silent'); expect(d.client.inRoom).toBe(false);
  });
  it('sunucunun koduna giren, sunucu kapalıysa boş bir oda kurmaz; kopan hat aynı koltuğa döner', async () => {
    const { state, tab, run, wires } = town(), a = tab(), b = tab(); a.open('Ada', 'frost-stag'); await run(0.5, a); const { code } = a.client; state.up = false; b.enter(code, 'Deniz'); await run(0.3, a, b); expect(b.trouble).toBe('silent'); expect(b.hosting).toBe(false);
    state.up = true; b.enter(code, 'Deniz'); await run(0.4, a, b); wires[0]!.a.close(); await run(0.2, a, b); expect(a.broken).toBe(true); expect(b.client.owner).toBe(true); await run(2, a, b); expect(a.broken).toBe(false); expect(a.client.code).toBe(code); expect(a.client.inRoom).toBe(true); expect(a.hosting).toBe(false); expect(b.client.company).toBe(1);
  });
});
