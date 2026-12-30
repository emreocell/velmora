import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Damage } from '../../contracts';
import { blow, DT, flatland } from '../koruyucu/testkit';
import { Sentinel } from '.';
import { WRIST } from './moves';

async function duel(freed = false) {
  const { ctx, flags, sounds, puppet } = flatland(), hits: Damage[] = [], unit = new Sentinel();
  unit.freed = freed;
  await unit.init(ctx);
  unit.reset();
  const step = (seconds: number): void => { for (let i = 0; i < Math.round(seconds / DT); i++) unit.update(DT); };
  const strike = (amount: number, i: number, element: Damage['element'] = null): void => unit.hit(blow(amount, unit.weakPoints[i]!, element));
  return { unit, flags, sounds, hits, step, strike, puppet };
}

describe('Taş Nöbetçi', () => {
  it('kimse yokken diz çökmüş uyur, oyuncu gelince doğrulup saldırır', async () => {
    const { unit, hits, step, puppet } = await duel();
    step(4);
    expect(unit.clip).toBe('idle');
    puppet(new Vector3(0, 0, -11), hits);
    step(0.1);
    expect(unit.clip).toBe('rise');
    step(20);
    expect(hits.length).toBeGreaterThan(0);
  });
  it('kırılan ilk bilek mührü çökertir, ikincisi çanı açar', async () => {
    const { unit, sounds, step, strike, puppet } = await duel();
    puppet(new Vector3(0, 0, -11));
    step(0.1);
    strike(WRIST.hp, 0);
    expect([unit.opened, unit.phase, unit.activePoint(0), unit.activePoint(1)]).toEqual([true, 0, false, true]);
    expect(sounds).toContain('sentinel.crack');
    strike(WRIST.hp, 1);
    expect([unit.phase, unit.activePoint(1), unit.activePoint(2)]).toEqual([1, false, true]);
  });
  it('çanı yalnız yıldırım susturur; öteki darbeler duruşu yorar', async () => {
    const { unit, flags, step, strike, puppet } = await duel(true);
    puppet(new Vector3(0, 0, -11));
    step(0.1);
    const full = unit.hp;
    strike(20, 2, 'fire');
    expect(unit.hp).toBe(full);
    expect(unit.poise).toBeGreaterThan(0);
    for (let i = 0; i < 240; i++) { strike(60, 2, 'fire'); step(0.1); }
    expect(unit.hp).toBe(1);
    expect(flags).toEqual([]);
    step(3);
    strike(20, 2, 'storm');
    expect([unit.alive, unit.clip, flags]).toEqual([false, 'calm', ['sentinel.calm']]);
  });
});
