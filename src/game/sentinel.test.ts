import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import type { Damage } from '../contracts';
import { blow, flatland } from '../creatures/koruyucu/testkit';
import { Sentinel } from '../creatures/sentinel';
import { SentinelFoe } from './sentinel';

const DT = 1 / 30, HARD = 4000;

const open = async (opened = false) => {
  const { ctx, scene, flags, falls, puppet } = flatland(), player = puppet(new Vector3(0, 0, -11)), empty = scene.children.length;
  const foe = new SentinelFoe(ctx, new Sentinel(new Vector3()), opened);
  await foe.ready;
  const wait = (s: number): void => { for (let t = 0; t < s; t += DT) foe.step(DT, t, true); };
  const strike = (element: Damage['element']): void => foe.hit(blow(HARD, foe.weakPoints[0]!, element));
  wait(0.1);
  return { foe, player, scene, empty, flags, falls, wait, strike };
};
const wrists = (flags: string[]): string[] => flags.filter((f) => f === 'sentinel.wrists');

it('iki bilek kırılınca bir kez haber verir, yıldırım sakinleştirir', async () => {
  const { foe, flags, falls, wait, strike } = await open();
  expect(foe.kind).toBe('stone-sentinel');
  strike(null);
  expect(wrists(flags)).toEqual([]);
  wait(0.2);
  strike('fire');
  expect(wrists(flags)).toHaveLength(1);
  wait(3);
  strike('storm'); wait(3); strike('storm');
  expect(falls).toEqual(['stone-sentinel']);
  expect(wrists(flags)).toHaveLength(1);
});

it('kayıttan dönüşte ve düşüp kalkınca bilekler kırık başlar, bayrak yinelenmez', async () => {
  const { foe, flags, falls, wait, strike } = await open(true);
  expect(foe.weakPoints).toHaveLength(1);
  foe.reset();
  wait(0.1);
  expect(foe.weakPoints).toHaveLength(1);
  strike('storm'); wait(3); strike('storm');
  expect(falls).toEqual(['stone-sentinel']);
  expect(wrists(flags)).toEqual([]);
});

it('sahneden iz bırakmadan kalkar', async () => {
  const { foe, scene, empty } = await open();
  foe.dispose();
  await foe.ready;
  await Promise.resolve();
  expect(scene.children).toHaveLength(empty);
});

it('yeniden doğan baştan, iki bileğiyle gelir; görünene dek vurulmaz, hikâyeye haber vermez', async () => {
  const { foe, flags, falls, wait, strike } = await open(true);
  foe.wake('stone-sentinel', new Vector3(), 0, false, 1);
  foe.hit(blow(HARD, foe.position, 'storm'));
  expect([foe.alive, foe.stage.visible, foe.hp]).toEqual([false, false, foe.maxHp]);
  foe.arrive(); wait(3);
  expect([foe.arrived, foe.alive, foe.weakPoints.length]).toEqual([true, true, 2]);
  strike(null); wait(0.2); strike(null); wait(3); strike('storm'); wait(3); strike('storm');
  expect([falls, flags]).toEqual([['stone-sentinel'], []]);
});
