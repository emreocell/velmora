/** Başak Ovası: akşam ışığında hafif engebeli geniş tarla. Birkaç yatık ve dikili anıt taş; kıyısında yıkık değirmen ve tek ulu ağaç. */
import type { Field } from '../fields';
import { across, beside } from '../spots';
import { paired, stand, standSolids } from '../stands';

/** Engebe, m; ortada yatışır. Bakışımlıdır: yarım dönüşte aynı tepe. Ova deniz düzeyinin üstündedir: altında bitki bitmez. */
const ROLL = { base: 2.4, high: 0.62, calm: 7 };
const heightAt = (x: number, z: number): number => {
  const calm = Math.min(1, Math.hypot(x, z) / ROLL.calm), waves = Math.cos(x * 0.1 + z * 0.052) * Math.cos(z * 0.088 - x * 0.034) + 0.45 * Math.cos(x * 0.19 - z * 0.15);
  return ROLL.base + ROLL.high * (waves - 1.45 * (1 - calm * calm * (3 - 2 * calm)));
};
export const STANDS = paired([stand('lying', -8.2, 7.6, 24), stand('slab', 12.4, 5.2, 68), stand('lying', 22.5, 14.5, 112), stand('slab', -21, 13.6, -34), stand('slab', 4.4, 27.6, 12), stand('lying', -31, -4.5, 78)]);
export const OVA: Field = { id: 'ova', radius: 42, ceiling: 18, breath: 9, hour: 17.9, spawn: across(16), meet: beside(0, -2), heightAt, might: { 3: { sword: 1.11, staff: 0.93, bow: 1.01 }, 2: { sword: 0.94, staff: 1.02, bow: 1.06 }, 1: { sword: 1.09, staff: 0.95 } }, solids: standSolids(STANDS, heightAt) };
