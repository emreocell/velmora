/** Yıkık Avlu: kubbesi çökmüş kütüphanenin avlusu. Sütunlar, yıkık duvarlar, iki kemerli geçit ve ortada kuru havuz. */
import type { Field } from '../fields';
import { across, beside } from '../spots';
import { paired, stand, standSolids } from '../stands';

/** Havuzun dibi, yamacı ve dudağı: yarıçap ve yükseklik, m. */
export const POOL = { floor: 4.1, slope: 5.2, lip: 5.9, out: 6.6, deep: -0.75, high: 0.22 } as const;
const ease = (a: number, b: number, v: number): number => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const heightAt = (x: number, z: number): number => {
  const r = Math.hypot(x, z); if (r >= POOL.out) return 0;
  return r < POOL.lip ? POOL.deep + (POOL.high - POOL.deep) * ease(POOL.floor, POOL.slope, r) : POOL.high * (1 - ease(POOL.lip, POOL.out, r));
};

export const STANDS = paired([
  stand('wall', -5.6, 9.4, 10), stand('ledge', 6.8, 12.6, -28), stand('arch', 14.2, 3.4, 78), stand('drum', 15.6, 12.4, 38), stand('ledge', -15.8, 8.4, 62),
  stand('column', 8.6, 6.4), stand('column', -9.4, 5), stand('column', -11, 14.6), stand('column', 2.4, 20.6),
]);
export const AVLU: Field = { id: 'avlu', radius: 24, ceiling: 13, breath: 7, hour: 16.6, spawn: across(16.4), meet: beside(0, -12.5), heightAt, might: { 3: { sword: 1.05, staff: 0.88, bow: 1.12 }, 2: { sword: 0.97, staff: 0.98, bow: 1.08 }, 1: { sword: 1.06, staff: 0.93, bow: 1.06 } }, solids: standSolids(STANDS, heightAt) };
