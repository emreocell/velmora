/** Uçuşun geçici hâlleri oyunun içinde: kaçışın dokunulmaz anı, isabetin soluğu, yorgunluk dersleri. */
import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import type { Damage, Element } from '../contracts';
import { STEP } from '../core/loop';
import { BREATH, FLY } from '../player/tuning';
import { LESSONS } from './lessons';
import { memory, open } from './testing';

const HIGH = 160, LONG = 60_000;
const aloft = async () => {
  const s = await open(memory().save()), { player } = s, { motion } = player;
  s.flow.begin(true); motion.canFly = true;
  player.spawn(0, 0, 0, HIGH); motion.mode = 'air'; motion.mount();
  const wait = (seconds: number): void => { for (let t = 0; t < seconds; t += STEP) { if (s.flow.view.talk) s.flow.talkDone(s.flow.view.talk); s.game.advance(STEP); } };
  return { ...s, motion, wait };
};
const blow = (source: Damage['source'], element: Element | null): Damage => ({ amount: 10, element, stagger: 0, dir: new Vector3(0, 0, 1), point: new Vector3(), source }) as Damage;

it('fıçının başında gelen vuruş boşa gider ve bir kez soluk verir; sonundaki can yakar', async () => {
  const { player, motion } = await aloft();
  motion.lungs.value = 0.5; motion.spinLeft = FLY.rollSeconds;
  player.hit(blow('enemy', null)); player.hit(blow('enemy', null));
  expect(player.hp).toBe(player.maxHp); expect(motion.breath).toBeCloseTo(0.5 + BREATH.dodge);
  motion.spinLeft = 0.05; player.hit(blow('enemy', null));
  expect(player.hp).toBeLessThan(player.maxHp);
}, LONG);

it('havada isabet eden büyü aralıklı bir lokma soluk verir; kılıç ve yer vermez', async () => {
  const { player, motion, game: { ctx: { events } } } = await aloft();
  const target = { ...player, id: 'hedef', alive: true, height: 1, radius: 1, position: new Vector3(4, HIGH, 4) } as never, strike = (d: Damage): void => events.emit('combat:hit', { target, damage: d });
  motion.lungs.value = 0.5;
  strike(blow('player', null)); expect(motion.breath).toBe(0.5);
  strike(blow('player', 'fire')); strike(blow('player', 'fire')); expect(motion.breath).toBeCloseTo(0.5 + BREATH.hit);
  player.update(BREATH.hitEvery + STEP, 0); strike(blow('player', 'frost')); expect(motion.breath).toBeCloseTo(0.5 + 2 * BREATH.hit);
}, LONG);

it('soluk dersi süzülme dersinden sonra, tükenme ipucu ilk tükenişte bir kez çıkar', async () => {
  const { flow, motion, wait } = await aloft(), all = LESSONS.filter((l) => l !== 'breath' && l !== 'spent');
  flow.lessons.restore([...all, 'spent']); wait(1);
  expect(flow.view.lesson).toBe('breath');
  wait(9.5); expect(flow.lessons.known).toContain('breath');
  flow.lessons.restore([...all, 'breath']); motion.lungs.value = 0.0001; motion.lungs.bite(1); wait(0.6);
  expect(flow.view.lesson).toBe('spent');
  wait(8); expect(flow.lessons.known).toContain('spent'); expect(flow.view.lesson).not.toBe('spent');
}, LONG);

it('yorgunluk kapalıyken soluk dersi çıkmaz', async () => {
  const { flow, motion, wait } = await aloft();
  flow.lessons.restore(LESSONS.filter((l) => l !== 'breath')); motion.lungs.tires = false; wait(1.5);
  expect(flow.view.lesson).toBeNull();
}, LONG);
