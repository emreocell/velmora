import { expect, it } from 'vitest';
import { PARTY, PURSE } from '../birlikte/balance';
import type { Bout } from '../birlikte/bout';
import type { Blow } from '../birlikte/protocol';
import { MANA } from '../combat/balance';
import { Solo } from './dovus';
import type { Rule } from './kural';

function setup(rule: Rule) {
  const client = new Solo({ rule, week: 0, kind: 'frost-stag' });
  const vitals = { grand: 0, mana: 40 }, motion = { canFly: true }, model = { grip: 1 };
  let amount = 0, heft = 1;
  const keeper = { haste: 1, summon() {}, rally() {}, take(_seat: number, b: Blow) { amount = b.a; } };
  const foe = { rally(o: { heft: number }) { heft = o.heft; } };
  client.begin({ keeper, vitals, player: { motion }, lair: { pack: { model, foe } } } as unknown as Bout);
  client.before(PARTY.count);
  const hit = (w: Blow['w'], a = 10) => {
    client.hurt({ w, a, e: 'fire', s: 0, d: [0, 0, 1], p: [0, 0, 0] });
    return amount;
  };
  return { client, hit, vitals, motion, model, heft, keeper };
}

it('yay ve tepkime kendi vuruşunu güçlendirir, keseden yalnız ham tutar düşer', () => {
  const bow = setup('bow'), blend = setup('blend');
  expect(bow.hit('staff')).toBe(10);
  expect(bow.hit('bow')).toBe(20);
  expect(blend.hit('bow')).toBe(10);
  expect(blend.hit(null)).toBe(20);
  expect(bow.hit('bow', 5000)).toBe(2 * PURSE.blow);
  expect(bow.hit('bow', 5000)).toBe(2 * (PURSE.most - PURSE.blow - 20));
});
it('uçuş, tempo, dayanıklılık, mühür ve mana gerçek dövüş değerlerini değiştirir', () => {
  const rush = setup('rush');
  expect(rush.keeper.haste).toBeLessThan(1);
  expect(rush.heft).toBeLessThan(1);
  expect(setup('poise').model.grip).toBe(0.5);
  expect(setup('ground').motion.canFly).toBe(false);
  expect(setup('seal').vitals.grand).toBe(1);
  expect(setup('spring').vitals.mana).toBe(MANA.max);
  const thirst = setup('thirst');
  thirst.vitals.mana = 40; thirst.client.before(0.04);
  expect(thirst.vitals.mana).toBeCloseTo(40 - MANA.perSecond * 0.02);
});
