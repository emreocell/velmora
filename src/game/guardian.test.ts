import { Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { Combatant } from '../contracts';
import { blow, keepers, memory, open, playTo } from './testing';

vi.setConfig({ testTimeout: 30_000 });

const HOME = new Vector3(0, 0, -968);
const stage = async () => {
  const s = await open(memory().save()), all = await keepers(s.game.ctx), falls: Combatant[] = [];
  s.game.ctx.events.on('combat:death', ({ target }) => { falls.push(target); });
  return { ...s, all, falls };
};

describe('koruyucular', () => {
  it('fırtınası dağılan ejderha taçla sürer, sonra dinlenir', async () => {
    const { game, all, falls } = await stage(), dragon = all['last-guardian-storm']!;
    dragon.wake('last-guardian-storm', HOME, 0, false);
    game.ctx.camera.position.copy(HOME);
    expect(dragon).toBe(all['last-guardian-crown']);
    for (let i = 0; i < 4000 && dragon.kind === 'last-guardian-storm'; i++) dragon.hit(blow(40));
    expect(dragon.kind).toBe('last-guardian-crown');
    expect(dragon.hp).toBe(dragon.maxHp);
    for (let i = 0; i < 4000 && dragon.alive; i++) { dragon.hit(blow(33)); dragon.step(0.1, 0, true); }
    expect(dragon.hp).toBe(0);
    expect(falls).toEqual([dragon, dragon]);
  });
  it('geyik gövdesine vurularak da yenilir; duruşu dışarıdan okunur', async () => {
    const { game, all, falls } = await stage(), stag = all['frost-stag']!.wake('frost-stag', HOME, 0, false);
    game.ctx.camera.position.copy(HOME);   // uzaktaki koruyucu uyur
    stag.hit(blow(17.3));
    expect(stag.poise).toBeGreaterThan(0);
    for (let i = 0; i < 4000 && stag.alive; i++) { stag.hit({ ...blow(17.3), point: stag.weakPoints[0]!.clone() }); stag.step(0.1, 0, true); }
    expect(stag.hp).toBe(0);
    expect(falls).toEqual([stag]);
  });
  it('çan turnanın duruşunu kırar: aynı vuruş çok daha derine işler', async () => {
    const { game, all } = await stage(), crane = all['cliff-crane']!.wake('cliff-crane', HOME, 0, false);
    crane.hit(blow(20));
    const shut = crane.maxHp - crane.hp;
    game.ctx.events.emit('story:flag', { flag: 'windteeth.bells' });
    expect(crane.poise).toBe(1);
    crane.hit(blow(20));
    expect(crane.maxHp - crane.hp - shut).toBeGreaterThan(shut * 2);
  });
  it('sakinleşmiş doğar, kalkar, yeniden çağrılınca tam canla gelir', async () => {
    const { all } = await stage(), stag = all['frost-stag']!.wake('frost-stag', HOME, 0, true);
    expect(stag.alive).toBe(false);
    stag.dispose();
    expect(stag.stage.visible).toBe(false);
    stag.wake('frost-stag', HOME, 0, false);
    expect([stag.alive, stag.hp]).toEqual([true, stag.maxHp]);
  });
});

describe('çanlar', () => {
  it('turna dövüşünde uyanır; çalan çan bir süre susar', async () => {
    const s = await playTo('wind.6'), { bells } = s.flow, rung: string[] = [];
    s.game.ctx.events.on('story:flag', ({ flag }) => { rung.push(flag); });
    s.game.advance(0.05);
    expect(bells.awake).toBe(true);
    bells.update(10); // sıra bulmacasında çalanlar dinlensin
    const all = bells.spots.length, [first] = bells.spots;
    expect(all).toBeGreaterThan(3);
    s.game.ctx.events.emit('spell:impact', { id: 'test-wind', point: first!.position.clone() } as never);
    s.game.advance(0.05);
    expect(rung).toContain('windteeth.bells');
    expect(bells.spots.length).toBe(all - 1);
    bells.update(10);
    expect(bells.spots.length).toBe(all);
  }, 60_000);
});
