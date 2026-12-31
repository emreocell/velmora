/** Yıkık Avlu'nun arazisi: düz avlu, çevresinde yosunlu orman yamaçları. */
import type { Terrain } from '../../../contracts';
import { fbm2, noise2 } from '../../../core/noise';
import { pointMaps } from '../../../world/vegetation';
import { Land, mix, peaks, smooth } from '../land';
import { AVLU, POOL } from './field';

/** Döşemenin dış kenarı ve avlunun düz kaldığı yarıçap, m. */
export const COURT = { stone: 25.4, flat: 33 };
/** Ormanı saran dev gövdenin düzlüğü. */
export const GIANT = { x: -10, z: -112, y: -2, r: 50 };
const SEED = 83, UNDER = 0.13;
const WOODS = { size: 0.013, high: 15, rise: 0.05 };

function shape(x: number, z: number): number {
  const r = Math.hypot(x, z); if (r < COURT.flat) return AVLU.heightAt(x, z);
  const hills = (fbm2(x * WOODS.size, z * WOODS.size, SEED, 3) + 0.12) * WOODS.high * smooth(COURT.flat, 95, r) + smooth(60, 420, r) * WOODS.rise * 300, y = hills + peaks(x, z, SEED);
  return mix(GIANT.y, y, smooth(GIANT.r, GIANT.r * 1.7, Math.hypot(x - GIANT.x, (z - GIANT.z) * 1.7)));
}
export const avluLand = (): Land => new Land(shape, COURT.flat, 'rootlibrary');

/** Taşı sökülmüş yerler: buradan ot ve eğrelti biter. Havuzda ve siperlerin dibinde yoktur. */
export const broken = (x: number, z: number): boolean => { const r = Math.hypot(x, z); return r > POOL.out + 1.6 && noise2(x * 0.2 + 3, z * 0.2, SEED + 4) + smooth(15, 26, r) * 0.34 > 0.62; };
export const under = (x: number, z: number): number => (Math.hypot(x, z) < COURT.stone && !broken(x, z) ? UNDER : 0);

/** Duvarların ardındaki çayır içeriden az görünür; seyrek olması yeter. */
const SPARSE = 0.5;

export const avluMaps = (ground: Terrain) => pointMaps((x, z, g) => {
  const r = Math.hypot(x, z), clump = fbm2(x * 0.03, z * 0.03, SEED + 11, 2), low = smooth(COURT.stone - 2, COURT.stone + 4, r), out = smooth(COURT.flat - 4, COURT.flat + 12, r);
  const slope = Math.hypot(ground.heightAt(x + 1, z) - ground.heightAt(x - 1, z), ground.heightAt(x, z + 1) - ground.heightAt(x, z - 1)) / 2;
  g.road = (1 - low) * 0.35; g.soil = 0.25 * (1 - out) + 0.1; g.rock = r < COURT.flat ? 0 : smooth(0.7, 1.1, slope); g.moss = (0.35 + 0.65 * smooth(-0.2, 0.35, clump)) * (1 - g.rock);
  g.meadow = (1 - g.rock) * (0.45 + 0.55 * smooth(0.1, -0.3, clump)) * mix(1, SPARSE, smooth(COURT.flat, COURT.flat + 14, r)); g.flower = 0.5 * g.meadow; g.ao = 1; g.shore = 1; // Kuzeyde dev gövdenin önü açıktır.
  const glade = z < 0 ? smooth(30, 17, Math.abs(x - GIANT.x * (z / GIANT.z))) * smooth(GIANT.z - 30, GIANT.z, z) : 0;
  g.tree = out * 0.7 * smooth(-0.35, 0.2, clump) * (1 - glade); g.rocks = out * 0.6; g.rootlibrary = 0.16; g.goldenfield = 0.34;
});
