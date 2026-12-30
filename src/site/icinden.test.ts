import { describe, expect, it } from 'vitest';
import { landing, lane, spring } from './icinden';

describe('çekim şeridi', () => {
  it('her kâğıt en yakın yanda durur, dizi iki yöne de halkadır', () => {
    expect([0, 1, 2].map((i) => lane(i, 0, 3))).toEqual([0, 1, -1]); expect([0, 1, 2].map((i) => lane(i, 2, 3))).toEqual([1, -1, 0]); expect([0, 1, 2].map((i) => lane(i, -1, 3))).toEqual([1, -1, 0]);
    expect(lane(1, 0.4, 3)).toBeCloseTo(0.6); expect(lane(2, -0.4, 3)).toBeCloseTo(-0.6); expect(lane(0, 30001, 3)).toBe(-1);
  });
  it('iki çekimde de sürüklenen yanda komşu vardır', () => { expect(lane(1, 0.1, 2)).toBeCloseTo(0.9); expect(lane(1, -0.1, 2)).toBeCloseTo(-0.9); });
  it('az sürüklenen geri oturur, çok sürüklenen ya da savrulan geçer', () => { expect(landing(0.1, 0)).toBe(0); expect(landing(0.4, 0)).toBe(1); expect(landing(-0.4, 0)).toBe(-1); expect(landing(0.08, 0.002)).toBe(1); expect(landing(-0.08, -0.002)).toBe(-1); });
  it('geri savurmak vazgeçmektir', () => { expect(landing(0.4, -0.002)).toBe(0); });
  it('yay hedefi aşmadan oturur', () => { let x = 0, v = 0, most = 0; for (let i = 0; i < 120; i++) { [x, v] = spring(x, v, 1, 1 / 60); most = Math.max(most, x); } expect(x).toBeCloseTo(1, 3); expect(most).toBeLessThan(1.005); });
});
