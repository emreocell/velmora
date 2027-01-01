import { describe, expect, it, vi } from 'vitest';
import { stubCanvas } from '../combat/testkit';
import { STEP } from '../core/loop';
import { createRng } from '../core/rng';
import { FIELDS } from '../duel/arena/fields';
import { DYE } from './bodies';
import type { TeamEvents } from './client';
import { openBlind, type Table } from './open';
import { Pilot } from './pilot';
import { USUAL_PLAN, type Plan } from './protocol';
import { sideOf } from './rules';
import { TeamSession } from './session';
import { homeOf, meetOf } from './spots';

vi.setConfig({ testTimeout: 120_000 });
interface Trial { session: TeamSession; table: Table; pilot: Pilot; run(seconds: number, each?: () => void): void; until(done: () => boolean, most?: number): void }
async function trial(plan: Partial<Plan> = {}, hooks: TeamEvents = {}, seed = 3): Promise<Trial> {
  stubCanvas(); const rng = createRng(seed), session = new TeamSession({ server: '', clock: () => 0, dial: () => { throw new Error('ağ yok'); }, rng }), table = await openBlind({ client: session.client, clock: session.now, seed }), pilot = new Pilot(table, rng.fork('ben'));
  table.bout.hooks = { ...session.heard, ...hooks }; session.spar('Ada', { ...USUAL_PLAN, ...plan }, seed);
  const step = (each?: () => void): void => { session.step(STEP); pilot.step(STEP); table.game.advance(STEP); each?.(); };
  const it: Trial = { session, table, pilot, run: (seconds, each) => { for (let i = 0; i < seconds / STEP; i++) step(each); }, until: (done, most = 60) => { for (let i = 0; i < most / STEP && !done(); i++) step(); expect(done()).toBe(true); } };
  it.until(() => session.client.crew[0] !== undefined && session.client.crew[0] !== null); return it;
}
const near = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);

describe('takım dövüşü bu ekranda', () => {
  it('hazırlıkta sırada, sayımda kendi yerinde durulur; dost ve rakip ayrılır', async () => {
    const { session: { client }, table: { bout, player, game }, until, run } = await trial({ people: 6, arena: 'avlu' }); run(0.1);
    expect(bout.meeting).toBe(true); expect(bout.plan.field.id).toBe('avlu'); expect(near(player.position, meetOf('avlu', client.seat, 6))).toBeLessThan(0.1);
    client.wear(client.gear, true); until(() => client.view.phase === 'count' && client.crew.every(Boolean)); run(0.5);
    expect(near(player.position, homeOf('avlu', client.seat, 6))).toBeLessThan(0.3); expect(bout.figures.map((f) => f.seat)).toEqual([1, 2, 3, 4, 5]);
    for (const f of bout.figures) { expect(f.mate, `koltuk ${f.seat}`).toBe(sideOf(f.seat) === client.side); expect(f.puppet.team).toBe(f.mate ? 'player' : 'enemy'); expect(f.puppet.view.dyed).toBe(DYE[sideOf(f.seat)]); expect(near(f.puppet.position, homeOf('avlu', f.seat, 6))).toBeLessThan(0.3); }
    expect(game.combat.query(player.position, 200, 'enemy', []).length).toBe(3); game.dispose(); expect(game.combat.query(player.position, 200, 'enemy', []).length).toBe(0);
  });
  it('dövüş sürer: vuruşlarım sayılır, dosta geçmez, düşen kendi yerinde kalkar', async () => {
    const struck: { seat: number; from: number }[] = []; let denied = 0, falls = 0, rises = 0, off = 0;
    const t = await trial({ people: 4, arena: 'halka' }, { struck: (m) => struck.push(m), deny: () => denied++, down: (s) => { if (s === client.seat) falls++; }, rise: (s) => { if (s !== client.seat) return; rises++; off = Math.max(off, near(t.table.player.position, homeOf('halka', s, 4))); expect(t.table.bout.vitals.mana).toBeGreaterThan(90); } }), { session: { client }, table: { bout, player, game }, run } = t;
    client.wear(client.gear, true); t.until(() => bout.fighting); let casts = 0; const send = client.cast.bind(client); client.cast = (c) => { casts++; return send(c); }; let far = 0;
    for (let i = 0; i < 100 && (falls === 0 || rises < falls) || i < 45; i++) run(1, () => { far = Math.max(far, Math.hypot(player.position.x, player.position.z)); });
    const mine = struck.filter((m) => m.from === client.seat); expect(casts).toBeGreaterThan(10); expect(mine.length).toBeGreaterThan(3); expect(struck.some((m) => sideOf(m.seat) === sideOf(m.from))).toBe(false); expect(struck.some((m) => m.seat === client.seat)).toBe(true);
    expect(denied / casts).toBeLessThan(0.1); expect(falls).toBeGreaterThan(0); expect(rises).toBeGreaterThan(0); expect(off).toBeLessThan(0.1); expect(far).toBeLessThanOrEqual(FIELDS.halka.radius); game.dispose();
  });
  it('mührü tutan puan alır; maç bitince robotlar sonuçta görünür, hazırlığa dönünce gider', async () => {
    const t = await trial({ kind: 'muhur', arena: 'halka' }), { session: { client }, table: { bout, game } } = t; client.wear(client.gear, true); t.until(() => client.view.phase === 'done', 260);
    expect(Math.max(...client.view.score)).toBeGreaterThan(5); t.run(0.2); expect(client.result?.rows.length).toBe(4); expect(bout.meeting).toBe(false); expect(bout.figures.filter((f) => f.puppet.alive || client.hp(f.seat) <= 0).length).toBeGreaterThanOrEqual(3);
    bout.gather(); t.run(0.2); expect(bout.meeting).toBe(true); expect(bout.figures.some((f) => f.puppet.alive)).toBe(false);
    client.wear(client.gear, true); t.until(() => client.view.phase === 'count'); expect(bout.meeting).toBe(false); game.dispose();
  });
  it('ayrılınca oda da deneme de biter', async () => {
    const { session, table: { bout, game }, until, run } = await trial(); session.client.wear(session.client.gear, true); until(() => bout.fighting); session.leave(); run(0.1);
    expect(session.practice).toBe(false); expect(session.client.code).toBe(''); expect(bout.meeting).toBe(true); expect(session.online).toBe(false); game.dispose();
  });
});
