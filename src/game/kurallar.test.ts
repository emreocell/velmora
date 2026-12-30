import { describe, expect, it } from 'vitest';
import type { Action } from '../core/actions';
import { MAX_FRAME, STEP } from '../core/loop';
import { GROUND } from '../player/tuning';
import { blow, memory, open, playTo } from './testing';

describe('kurallar', () => {
  it('asa alınmadan uçulmaz, büyü öğrenilmeden atılmaz', async () => {
    const { flow, player, game } = await open(memory().save());
    const press = (a: Action, frames = 8): void => { game.input.set('script', a, true); game.advance(STEP); game.input.set('script', a, false); for (let i = 0; i < frames; i++) game.advance(STEP); };
    press('jump', 4); press('jump', 4); press('fire', 2); press('swap', 2);
    expect([player.motion.mode, Object.keys(flow.fight.used).length, flow.vitals.weapon]).toEqual(['air', 0, 'sword']);
  });

  it('kılıç sallayarak koşudan hızlı gidilmez', async () => {
    for (const forward of [false, true]) {
      const { player, game } = await open(memory().save());
      let top = 0;
      game.input.set('script', 'forward', forward);
      for (let t = 0; t < 8; t += STEP) { game.input.set('script', 'attack', t % 0.2 < 0.1); game.advance(STEP); top = Math.max(top, player.motion.flatSpeed); }
      expect(top).toBeLessThan(GROUND.run * 1.05);
    }
  });

  it('görev eşyası ve koruyucu yalnız sırası gelince doğar', async () => {
    const s = await playTo('herbs.0');
    expect([s.flow.things.left.length, s.flow.encounters.foes.length]).toEqual([0, 0]);
    s.until(() => s.flow.things.left.some((l) => l.id === 'sunwort'));
    s.game.advance(STEP);
    // Eşya yalnız kayıtta değil, sahnede de durur.
    for (const { position } of s.flow.things.left) expect(s.game.ctx.scene.children.some((o) => o.position.distanceTo(position) < 0.01)).toBe(true);
    s.game.advance(STEP);
    expect(s.flow.things.left).toHaveLength(3);
    s.until(() => s.flow.journey.done('spark'));
    expect(s.flow.encounters.nearest('stone-sentinel')).toBeNull();
    s.until(() => s.flow.encounters.nearest('stone-sentinel') !== null);
    expect(s.flow.journey.waiting('flag', 'sentinel.wrists')).toBeDefined();
  }, 240_000);

  it('diz çöken Nöbetçi yalnız yıldırımla sakinleşir', async () => {
    const { flow } = await playTo('sentinel.2'), foe = flow.encounters.nearest('stone-sentinel')!, { hp } = foe;
    foe.hit(blow(50));
    expect(foe.hp).toBe(hp);
    foe.hit(blow(hp, 'storm'));
    expect([foe.alive, flow.journey.done('sentinel')]).toEqual([false, true]);
  }, 240_000);

  it('yerleşimde yaban düşmanı doğmaz, ıssızda doğar ve uzaklaşınca temizlenir', async () => {
    const { flow, player, game } = await playTo('sentinel.0'), rest = (n: number): void => { for (let i = 0; i < n; i++) game.advance(MAX_FRAME); };
    const wild = () => flow.encounters.foes.filter((f) => f.kind !== 'stone-sentinel');
    let seen = 0;
    for (const r of flow.places.regions) if (r.id === 'goldenfield' || r.id === 'mirrorcove') for (const [x, z] of [[0, 0], [60, 40], [-70, 50]] as const) { player.spawn(r.x + x, r.z + z, 0); rest(30); expect(wild().filter((f) => flow.places.regionAt(f.position.x, f.position.z) === r.id)).toHaveLength(0); }
    for (let x = -400; x <= 400; x += 100) { player.spawn(x, -330, 0); rest(12); seen = Math.max(seen, wild().length); }
    expect(seen).toBeGreaterThan(0);
    player.spawn(0, 560, 0);
    rest(140);
    expect(wild()).toHaveLength(0);
  }, 240_000);

  it('yirmi dört keşfin hepsi bulunur', async () => {
    const { flow, player, game } = await open(memory().save());
    for (const d of flow.places.discoveries) {
      player.spawn(d.x, d.z + 1, 0);
      game.advance(STEP);
      expect(flow.things.focus?.id).toBe(d.id);
      flow.things.use();
      while (flow.journey.talk) flow.talkDone(flow.journey.talk);
    }
    expect(flow.places.discoveries).toHaveLength(24);
    expect(flow.places.discoveries.every((d) => flow.things.found(d.id))).toBe(true);
  });

  it('usta kaybolur, ejderhanın yanında bulunur, sonunda evine döner', async () => {
    const { flow, robot, until } = await open(memory().save()), oda = flow.people.find('oda')!, seen: string[] = [];
    until(() => { const at = oda.around ? flow.places.regionAt(oda.goal.x, oda.goal.z)! : 'yok'; if (seen[seen.length - 1] !== at) seen.push(at); return robot.finished; });
    expect(seen).toEqual(['yok', 'goldenfield', 'yok', 'ashcrown', 'goldenfield'].slice(seen[0] === 'yok' ? 0 : 1));
  }, 240_000);

  it('alçak uçuş olayı 0,1 saniyeden sık gelmez', async () => {
    const { flow, player, game } = await playTo('spark.0'), at: number[] = [];
    game.ctx.events.on('player:skim', () => at.push(game.clock.time));
    game.input.releaseAll('script');
    player.motion.mount();
    game.input.set('script', 'forward', true); game.input.set('script', 'dash', true);
    for (let i = 0; i < 360; i++) { player.rig.pitch = -0.4; game.advance(STEP); }
    expect(at.length).toBeGreaterThan(5);
    for (let i = 1; i < at.length; i++) expect(at[i]! - at[i - 1]!).toBeGreaterThan(0.095);
    expect(flow.view.player.heading).toBeCloseTo(-player.motion.yaw);
  }, 240_000);
});
