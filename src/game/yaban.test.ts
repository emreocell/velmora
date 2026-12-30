import { describe, expect, it, vi } from 'vitest';
import { eliteOf } from '../creatures/small/elite';
import { STEP } from '../core/loop';
import { flatDistance } from './places';
import { SPOILS } from './spoils';
import { blow, memory, playTo } from './testing';
import { powerOf } from './wild';

vi.setConfig({ testTimeout: 240_000 });

describe('yaban', () => {
  it('oyuncuyla büyür ama ondan yavaş; kül tacı çayırdan serttir', () => {
    const early = powerOf('goldenfield', 0, 1), late = powerOf('goldenfield', 5, 4), harsh = powerOf('ashcrown', 5, 4);
    expect(late.heft / early.heft).toBeGreaterThan(1.3);
    // Dört kademe silah, ustalık ve üst yetenekler oyuncuyu bundan çok güçlendirir.
    expect(late.heft / early.heft).toBeLessThan(2);
    expect(harsh.heft).toBeGreaterThan(late.heft);
    expect(harsh.force).toBeLessThan(1.35);
  });

  it('ıssızda bir seçkin ve en çok iki küçük gezer; yenilince ışığı akar, yurdu boş kalır, hikâye saymaz', async () => {
    const { flow, player, game } = await playTo('wind.0', memory().save()), { encounters, vitals, journey } = flow, wild = () => encounters.foes.filter((f) => f.kind !== 'stone-sentinel');
    const rest = (seconds: number): void => { for (let t = 0; t < seconds; t += STEP) { journey.talks.length = 0; game.advance(STEP); } };
    for (let x = -400; x <= 400 && !wild().length; x += 100) { player.spawn(x, -330, 0); rest(3); }
    const foes = wild(), elites = foes.filter((f) => eliteOf(f.kind));
    expect(elites.length).toBeGreaterThan(0);
    expect(foes.length - elites.length).toBeLessThanOrEqual(2 * elites.length);
    const [elite] = elites, home = elite!.position.clone(), near = () => wild().filter((f) => eliteOf(f.kind) && flatDistance(f.position, home) < 60).length;
    player.spawn(home.x + 3, home.z, 0); rest(1); player.hp = 40; vitals.mana = 0; vitals.grand = 0;
    const story = JSON.stringify(journey.state);
    for (let i = 0; i < 40 && elite!.alive; i++) elite!.hit(blow(400, (['fire', 'frost', 'wind', 'storm'] as const)[i % 4]));
    expect(elite!.alive).toBe(false);
    game.ctx.events.emit('foe.elite' as 'combat:death', { target: elite! });
    for (const f of wild()) if (f.alive && flatDistance(f.position, home) < 30) for (let i = 0; i < 20; i++) f.hit(blow(400));
    const before = player.hp;
    rest(4);
    expect(player.hp - before).toBeGreaterThan(player.maxHp * SPOILS.hp * 0.7);
    expect(vitals.grand).toBeGreaterThan(SPOILS.grand * 0.9);
    expect(JSON.stringify(journey.state)).toBe(story);
    rest(20);
    expect(near()).toBe(0);
  });
});
