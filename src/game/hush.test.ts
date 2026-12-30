import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { REACTION_WINDOW } from '../combat/balance';
import type { Damage } from '../contracts';
import { STEP } from '../core/loop';
import { NPCS } from '../story/npcs';
import { anchor } from '../world/layout';
import { HUSH_BODY, HushFoe, HushMind } from './hush';
import { anchorsOf, realPlaces } from './places';
import { blow, memory, open } from './testing';

describe('Suskun kuralı', () => {
  it('vurulduğu elementi öğrenir, aynısı bir daha işlemez', () => {
    const mind = new HushMind();
    expect([mind.take('fire', 0), mind.learnt]).toEqual(['hurt', 'fire']);
    // Aynı büyünün hemen ardından gelen değişi daha tanınmaz.
    expect([mind.take('fire', 0.3), mind.take('fire', 1), mind.take('fire', 60)]).toEqual(['hurt', 'known', 'known']);
  });
  it('üst üste gelen iki element dağıtır; tanınan element de tepkir', () => {
    const mind = new HushMind();
    mind.take('fire', 0); mind.take('fire', 2);
    expect(mind.take('frost', 2 + REACTION_WINDOW)).toBe('scatter');
  });
  it('araya zaman girerse ikinci element yalnız öğrenilir', () => {
    const mind = new HushMind();
    mind.take('fire', 0);
    expect(mind.take('frost', REACTION_WINDOW + 0.1)).toBe('hurt');
    expect([mind.learnt, mind.take('frost', 60)]).toEqual(['frost', 'known']);
  });
  it('silahın kendisi öğretmez; unutunca baştan başlar', () => {
    const mind = new HushMind();
    expect([mind.take(null, 0), mind.learnt]).toEqual(['hurt', null]);
    mind.take('wind', 1); mind.forget();
    expect([mind.learnt, mind.take('wind', 90)]).toEqual([null, 'hurt']);
  });
});

describe('Suskun', () => {
  const spawn = async () => {
    const { game, player, flow } = await open(memory().save()), at = flow.places.anchor('mirrorcove', 'hush-1')!, heard: string[] = [];
    game.ctx.events.on('combat:death', ({ target }) => heard.push(target.kind ?? ''));
    // Yurdu kuru deniz yatağıdır.
    game.ctx.events.emit('story:flag', { flag: 'sky.torn' }); game.advance(STEP); flow.cove.settle(); game.advance(STEP);
    const foe = new HushFoe(game.ctx, { kind: 'hush', at: new Vector3(at.x, game.ctx.terrain.heightAt(at.x, at.z), at.z), yaw: 0, seed: 1, opened: false }), stop = game.ctx.combat.register(foe);
    const run = (seconds: number, until = (): boolean => false): void => { for (let t = 0; t < seconds && !until(); t += STEP) { player.immune = 0; player.hp = player.maxHp; foe.step(STEP, t, true); } };
    return { game, player, foe, stop, heard, run };
  };
  const spell = (amount: number, element: Damage['element']): Damage => ({ ...blow(amount, element), stagger: 0 });

  it('saldırmadan önce kâğıtlarını çeker; o sırada iki kat zarar görür, sarsılınca vazgeçer', async () => {
    const { game, player, foe, run } = await spawn();
    foe.hit(spell(10, null));
    expect(foe.hp).toBe(HUSH_BODY.hp - 10);
    player.spawn(foe.position.x + 2, foe.position.z, 0); game.advance(STEP);
    run(5, () => foe.exposed);
    expect(foe.exposed).toBe(true);
    foe.hit(spell(10, null));
    expect(foe.hp).toBe(HUSH_BODY.hp - 30);
    foe.hit({ ...spell(1, null), stagger: 1 });
    expect([foe.state, foe.reeling]).toEqual(['rest', true]);
  });
  it('sarsıntı zırhını yıpratır; kırılınca sendeler, sonra onarılır', async () => {
    const { foe, run } = await spawn(), strike = { ...spell(1, null), stagger: 0.75 };
    foe.hit(strike);
    expect(foe.poise).toBeGreaterThan(0.3); expect(foe.reeling).toBe(false);
    foe.hit(strike);
    expect([foe.poise, foe.reeling, foe.exposed]).toEqual([1, true, true]);
    run(HUSH_BODY.rest + 0.2);
    expect(foe.reeling).toBe(false); expect(foe.poise).toBeLessThan(0.1);
  });
  it('tepkime canı doluyken dağıtır, kâğıtları inince kalkar', async () => {
    const { foe, run, heard } = await spawn();
    foe.hit(spell(1, 'fire')); foe.hit(spell(1, 'frost'));
    expect([foe.alive, heard, foe.gone]).toEqual([false, ['hush'], false]);
    run(HUSH_BODY.part + 0.1);
    expect(foe.gone).toBe(true);
  });
  it('yerden doğan tepkime de dağıtır, uzaktaki dağıtmaz', async () => {
    const { game, foe } = await spawn(), far = foe.position.clone();
    far.x += 20;
    game.ctx.events.emit('reaction', { a: 'fire', b: 'wind', point: far });
    expect(foe.alive).toBe(true);
    game.ctx.events.emit('reaction', { a: 'fire', b: 'wind', point: foe.position.clone() });
    expect(foe.alive).toBe(false);
  });
  it('yurdundan uzaklaşmaz', async () => {
    const { game, player, foe, run } = await spawn(), home = foe.position.clone();
    for (let i = 0; i < 40; i++) { player.spawn(foe.position.x - 5, foe.position.z - 5, 0); game.advance(STEP); run(1); }
    // Uçurum da su da yolunu keser; asıl ölçü yurdun sınırıdır.
    expect(foe.position.distanceTo(home)).toBeGreaterThan(2);
    expect(Math.hypot(foe.position.x - home.x, foe.position.z - home.z)).toBeLessThanOrEqual(HUSH_BODY.roam + 0.5);
  });
});

it('köyün içinde Suskun çıkmaz: yurtları ve gezdikleri yer evlerden uzaktır', () => {
  const homes = NPCS.filter((n) => n.region === 'mirrorcove').flatMap((n) => n.routine.map((r) => anchor('mirrorcove', r.spot)!));
  const dens = anchorsOf(realPlaces, 'mirrorcove', 'hush');
  expect(dens).toHaveLength(5);
  for (const { place } of dens) for (const h of homes) expect(Math.hypot(h.x - place.x, h.z - place.z)).toBeGreaterThan(HUSH_BODY.roam + 5);
});
