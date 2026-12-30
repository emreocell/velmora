import { describe, expect, it } from 'vitest';
import { JOINTS, makePose, type Mood, poseAt, smooth, STAGGER } from './pose';

const mood = (m: Partial<Mood>): Mood => ({ state: 'idle', age: 0, gather: 0, struck: false, pace: 0, hurt: 0, parted: 0, ...m });
const at = (m: Partial<Mood>, t = 2): ReturnType<typeof makePose> => poseAt(makePose(), mood(m), t);
/** Beklerken eklemlerin toplam oynayışından farkı. */
const change = (m: Partial<Mood>): number => { const a = at({}), b = at(m); return JOINTS.reduce((sum, j) => sum + Math.hypot(...b[j].map((v, i) => v - a[j][i]!)), 0); };

describe('Suskun duruşu', () => {
  it('her an sonlu ve bükülebilir açılar verir', () => {
    for (const state of ['idle', 'chase', 'gather', 'rest'] as const) for (const struck of [true, false]) for (let k = 0; k <= 1; k += 0.1) for (const j of JOINTS)
      for (const v of at({ state, struck, age: k * 2, gather: k, pace: k, hurt: k, parted: 0 }, k * 40)[j]) expect(Math.abs(v), `${state} ${j}`).toBeLessThan(2.6);
  });
  it('zayıf an ve saldırı beklemekten açıkça ayrılır', () => {
    expect(change({ state: 'gather', gather: 0.6 })).toBeGreaterThan(5);
    expect(change({ state: 'rest', struck: true, age: 0.1 })).toBeGreaterThan(3);
    expect(change({ state: 'rest', struck: false, age: 0.2 })).toBeGreaterThan(2.5);
  });
  it('sersemleme biter, süzülürken öne eğilir', () => {
    expect(change({ state: 'rest', struck: false, age: STAGGER + 0.75 })).toBeLessThan(1.2);
    expect(at({ state: 'chase', pace: 1 }).kok[0]).toBeLessThan(at({}).kok[0] - 0.1);
    expect(at({ state: 'gather', gather: 0.7 }).rise).toBeGreaterThan(at({}).rise + 0.1);
  });
  it('geçiş eğrisi uçlarda durur', () => { expect([smooth(0, 1, -1), smooth(0, 1, 0.5), smooth(0, 1, 3)]).toEqual([0, 0.5, 1]); });
});
