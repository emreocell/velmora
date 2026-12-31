/** Halka Tepesi: ortası dümdüz taş halka, çevresi çayır, aşağıda ekin vadisi, ufukta sıradağ. Yükseklik ve örtü tek yerden okunur. */
import type { Terrain } from '../../../contracts';
import { fbm2, noise2 } from '../../../core/noise';
import { pointMaps } from '../../../world/vegetation';
import { Land, mix, peaks, smooth } from '../land';
import { HALKA } from './field';

/** Oyuncunun gidebildiği yarıçap ve taş halkanın dış kenarı, m. */
export const FLOOR = { walk: HALKA.radius, stone: 19.6 };
/** Uzak işaretlerin düzlükleri: kuzeyde yarık kubbe, güneyde kule. */
export const MOUNDS = { dome: { x: -34, z: -172, y: 9, r: 26 }, tower: { x: 62, z: 196, y: 2, r: 20 } } as const;
const SEED = 41;
/** Halka çevresindeki sırt, yamacın bittiği yer ve düşüşü, m. */
const HILL = { lip: 21, shoulder: 38, foot: 210, fall: 34 }, ROLL = { size: 0.0062, high: 13 }, KNOLL = { size: 0.045, high: 1.5 };
/** Taş levhanın altında kalan toprak bu kadar iner, m. */
const UNDER = 0.12;

function shape(x: number, z: number): number {
  const r = Math.hypot(x, z); if (r < HILL.lip) return 0;
  const knoll = (fbm2(x * KNOLL.size, z * KNOLL.size, SEED, 2) + 0.25) * KNOLL.high * smooth(HILL.lip, HILL.shoulder, r);
  const valley = fbm2(x * ROLL.size, z * ROLL.size, SEED + 3, 3) * ROLL.high * smooth(70, 260, r) - HILL.fall * smooth(HILL.shoulder, HILL.foot, r);
  let y = knoll + valley + peaks(x, z, SEED);
  for (const m of Object.values(MOUNDS)) y = mix(m.y, y, smooth(m.r, m.r * 3.4, Math.hypot(x - m.x, z - m.z)));
  return y;
}

export const halkaLand = (): Land => new Land(shape, HILL.lip, 'observatory');
/** Taş levhanın altında kalan toprak iner. */
export const under = (x: number, z: number): number => UNDER * smooth(FLOOR.stone + 0.8, FLOOR.stone - 0.4, Math.hypot(x, z));

/** Örtü: halkada taş ve toprak, tepede çiçekli çayır, vadide ekin tarlaları ve koruluklar. */
export const halkaMaps = (ground: Terrain) => pointMaps((x, z, g) => {
  const r = Math.hypot(x, z), ragged = noise2(x * 0.5, z * 0.5, SEED + 1), clump = fbm2(x * 0.02, z * 0.02, SEED + 11, 2), field = fbm2(x * 0.0085, z * 0.0085, SEED + 13, 2), low = smooth(60, 130, r);
  const slope = Math.hypot(ground.heightAt(x + 1, z) - ground.heightAt(x - 1, z), ground.heightAt(x, z + 1) - ground.heightAt(x, z - 1)) / 2;
  const trail = Math.max(smooth(2.6, 1.2, Math.abs(x + 6 * Math.sin(z * 0.045)) + ragged * 0.8), 0) * smooth(150, 110, r);
  g.road = Math.max(smooth(FLOOR.stone + 1.1, FLOOR.stone - 0.4, r + ragged * 0.9), trail * 0.8);
  g.wheat = low * smooth(0.02, 0.1, field) * smooth(0.34, 0.24, slope) * (1 - g.road); g.rock = smooth(0.62, 0.95, slope); g.soil = 0.08; g.moss = smooth(0.1, 0.5, clump) * 0.3 * (1 - g.road);
  g.meadow = (1 - g.road) * (1 - g.wheat) * (1 - g.rock); g.flower = smooth(0, 0.35, clump) * (1 - low * 0.5) * g.meadow; g.ao = 1; g.shore = 1;
  g.tree = smooth(46, 80, r) * smooth(0.05, 0.3, clump) * (1 - g.wheat); g.rocks = smooth(24, 34, r) * 0.5; g.goldenfield = low; g.observatory = 1 - low;
});
