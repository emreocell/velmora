import { describe, expect, it, vi } from 'vitest';
import type { HuntCast } from '../combat/act';
import { STEP } from '../core/loop';
import { LIMITS, ROWS } from './balance';
import type { Cast } from './protocol';
import { MATCH } from './rules';
import { arena, verdict } from './testkit';

const STAFF = { weapon: 'staff', spare: 'bow', element: 'storm', outfit: 'cirak' } as const, SWORD = { weapon: 'sword', spare: 'bow', element: 'fire', outfit: 'cirak' } as const;

describe('iki ekranlı düello', () => {
  it('150 ms tek yönde asa aynı bedeni izler, atan kaçınca iki ekranda da iner', async () => {
    const a = await arena(7, { delay: .15, jitter: 0, loss: 0 }, [STAFF, SWORD]);
    const [caster, runner] = a.tables, drop = vi.spyOn(a.clients[0], 'drop');
    const marks = a.tables.map(t => vi.spyOn(t.game.ctx.marks, 'add'));
    let locked = false;
    caster.game.ctx.events.on('spell:cast', ({ cast }) => { locked = (cast as HuntCast).prey === caster.bout.foe; });
    for (const c of a.clients) c.wear(c.gear, true);
    const run = (seconds: number) => {
      for (let i = 0; i < Math.round(seconds / STEP); i++) {
        a.room.step(STEP); for (const t of a.tables) t.game.advance(STEP);
      }
    };
    run(MATCH.count + 1);
    caster.game.input.set('script', 'fire', true); run(.1); caster.game.input.set('script', 'fire', false);
    runner.game.input.set('script', 'right', true); run(.2);
    caster.game.input.set('script', 'dash', true); run(ROWS['staff-fire']!.impactAt);
    expect(locked).toBe(true); expect(drop).not.toHaveBeenCalled();
    const [here, there] = marks.map(log => log.mock.calls.find(([m]) => m.kind === 'crater')![0]);
    expect(Math.abs(here!.x)).toBeGreaterThan(3);
    expect(Math.hypot(here!.x - there!.x, here!.z - there!.z)).toBeLessThanOrEqual(.6);
    for (const t of a.tables) t.game.dispose();
  }, 30_000);
  it('bir maç iki ekranda aynı biter; beden sıçramaz, büyü karşıda vaktinde başlar', async () => {
    const sent: Cast[] = [], heard: { c: Cast; late: number }[] = []; let refused = 0, thrown = 0, jump = 0, told = 0;
    const a = await arena(1, { delay: 0.09, jitter: 0.015, loss: 0.02 }, [STAFF, SWORD], [{ deny: () => refused++ }, { cast: (c) => heard.push({ c, late: a.clients[1].server - c.t }), deny: () => refused++ }]);
    const send = a.clients[0].cast.bind(a.clients[0]); a.clients[0].cast = (c) => { const n = send(c); sent.push({ ...c, n, t: a.clients[0].server }); return n; }; const his = a.clients[1].cast.bind(a.clients[1]); a.clients[1].cast = (c) => { thrown++; return his(c); };
    for (const c of a.clients) c.wear(c.gear, true); const foe = a.tables[1].bout.foe, last = foe.position.clone();
    for (let t = 0; t < 400 && a.clients.some((c) => c.view.phase !== 'done'); t++) a.run(1, () => { if (a.tables[1].bout.fighting && a.clients[1].left < MATCH.fight - 0.5) { const far = last.distanceTo(foe.position); told++; if (far > 1.1) jump++; } last.copy(foe.position); });
    expect(verdict(a.clients[0])).toEqual(verdict(a.clients[1])); expect(a.clients[0].view).toMatchObject({ phase: 'done' }); expect(a.clients[0].view.round).toBeGreaterThanOrEqual(MATCH.wins);
    expect(jump / told).toBeLessThan(0.002);
    expect(heard.length).toBeGreaterThan(20); for (const { c, late } of heard) { const mine = sent.find((s) => s.n === c.n)!; expect(c).toMatchObject({ id: mine.id }); expect(Math.abs(c.seed - mine.seed)).toBeLessThan(1); expect(late).toBeLessThan(0.9); }
    // Hesap iki uçta da tutar: dürüst oyuncunun atışını yalnız haberi yolda olan sersemlik ya da raunt sonu geri çevirir.
    expect(refused / (sent.length + thrown)).toBeLessThan(0.05);
  }, 120_000);
  it('arenadan çıkılamaz, tavan ve basılı tutma sınırlı', async () => {
    const a = await arena(3, { delay: 0.03, jitter: 0, loss: 0 }, [STAFF, SWORD]), [{ game, player, bout }] = a.tables; for (const c of a.clients) c.wear(c.gear, true); a.run(MATCH.count + 1); expect(bout.fighting).toBe(true);
    let far = 0, high = 0, longest = 0; for (let k = 0; k < 60 * 12; k++) {
      a.room.step(1 / 60); game.input.set('script', 'forward', k < 500); game.input.set('script', 'dash', k % 40 < 5); game.input.set('script', 'jump', k % 30 < 15); game.input.set('script', 'frost', k > 520); a.bots[1].step(1 / 60);
      for (const t of a.tables) t.game.advance(1 / 60); far = Math.max(far, Math.hypot(player.position.x, player.position.z)); high = Math.max(high, player.position.y); longest = Math.max(longest, bout.fight.combat.loading?.load.time ?? 0);
    }
    expect(far).toBeLessThanOrEqual(18); expect(high).toBeLessThanOrEqual(13.2); expect(longest).toBeLessThan(LIMITS.hold + 0.1);
  }, 60_000);
});
