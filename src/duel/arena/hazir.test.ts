/** Arena kurulurken dövüş başlamaz; kurulunca söz kendiliğinden gider. */
import { describe, expect, it } from 'vitest';
import { STEP } from '../../core/loop';
import { DuelClient } from '../client';
import { LocalRoom } from '../local';
import { USUAL } from '../terms';
import { mayPrefetch } from './stage';

const WEATHER = { delay: 0.03, jitter: 0, loss: 0 };

describe('arena değişince', () => {
  it('beklerken yalnız uygun bağlantıda ve kalitede dosya indirir', () => {
    expect(mayPrefetch('low')).toBe(false);
    expect(mayPrefetch('high', { saveData: true })).toBe(false);
    expect(mayPrefetch('ultra', { type: 'cellular', effectiveType: '4g' })).toBe(false);
    expect(mayPrefetch('mid', { effectiveType: '3g' })).toBe(false);
    expect(mayPrefetch('high', { type: 'wifi', effectiveType: '4g' })).toBe(true);
  });

  it('iki uç da kurmadan geri sayım başlamaz', () => {
    const room = new LocalRoom(1, WEATHER), [a, b] = [new DuelClient(), new DuelClient()] as const;
    const run = (seconds: number): void => { for (let k = 0; k < seconds / STEP; k++) { room.step(STEP); for (const c of [a, b]) c.update(room.now, STEP); } };
    room.join(a, '', 'Ada'); run(0.5); room.join(b, a.code, 'Deniz'); run(0.5);
    a.propose({ ...USUAL, arena: 'ova' }); run(0.5); expect(b.terms.arena).toBe('ova');
    b.building(true); a.wear(a.gear, true); b.wear(b.gear, true); run(2);
    expect(b.ready).toBe(true); expect(a.view.phase).toBe('lobby'); expect(a.rival!.ready).toBe(false);
    b.building(false); run(0.5); expect(a.view.phase).toBe('count'); expect(b.view.phase).toBe('count');
  });
});
