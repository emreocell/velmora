/** Yakın bulutların dizilişi: birden belirmez, sıralıdır, kara üstünde durur; içi dışından ayrılır. */
import { describe, expect, it } from 'vitest';
import { createRng } from '../core/rng';
import { CloudField, FLOOR, MAX_CLOUDS } from './cloudField';

const PEAK = 520, STEP = 5, WALK = 400, sea = (): number => 0;
const visible = (f: CloudField): Map<string, number> => new Map(Array.from({ length: f.count }, (_, n) => [`${f.at[n * 4]!.toFixed(0)},${f.at[n * 4 + 2]!.toFixed(0)}`, f.look[n * 4 + 1]!]));

describe('bulut alanı', () => {
  it('uzaktan yakına dizilir ve sınırı aşmaz', () => {
    const f = new CloudField(createRng(4)); f.update(0, 0, 0, 0, 1, MAX_CLOUDS, sea);
    const away = Array.from({ length: f.count }, (_, n) => Math.hypot(f.at[n * 4]!, f.at[n * 4 + 2]!));
    expect(f.count).toBeGreaterThan(2); expect(f.count).toBeLessThanOrEqual(MAX_CLOUDS);
    expect(away).toEqual([...away].sort((a, b) => b - a));
  });

  it.each([3, 6, MAX_CLOUDS])('kamera yürürken bulut birden belirmez (sınır %i)', (limit) => {
    const f = new CloudField(createRng(4)); f.update(0, 0, 0, 0, 1, limit, sea);
    let before = visible(f), jump = 0;
    for (let i = 1; i < WALK; i++) {
      f.update(i * STEP, 0, 0, 0, 1, limit, sea);
      const now = visible(f); for (const [at, y] of now) jump = Math.max(jump, Math.abs(y - (before.get(at) ?? 0)));
      before = now;
    }
    expect(jump).toBeLessThan(0.1);
  });

  it('tabanı dağın üstünde kalır; merkezi içeride, uzağı dışarıdadır', () => {
    const f = new CloudField(createRng(4)); f.update(0, 0, 0, 0, 1, MAX_CLOUDS, () => PEAK);
    const n = (f.count - 1) * 4, [x, y, z, size] = [f.at[n]!, f.at[n + 1]!, f.at[n + 2]!, f.at[n + 3]!];
    expect(y + FLOOR * size).toBeGreaterThan(PEAK);
    expect(f.inside(x, y + FLOOR * size * 0.4, z)).toBeGreaterThan(0.3); expect(f.inside(x, y + size, z)).toBe(0);
  });

  it('bulutsuz bölgede boştur', () => {
    const f = new CloudField(createRng(4)); f.update(0, 0, 0, 0, 0, MAX_CLOUDS, sea);
    expect(f.count).toBe(0);
  });
});
