/** Başak Ovası'nın arazisi ve örtüsü: tarla, içinden geçen patika, çevrede yamalı bohça gibi ekinler, ufukta dağlar. */
import type { Terrain } from '../../../contracts';
import { fbm2, noise2 } from '../../../core/noise';
import { pointMaps } from '../../../world/vegetation';
import { Land, mix, peaks, smooth } from '../land';
import { OVA, STANDS } from './field';

const SEED = 211;
/** Değirmenin ve ağacın tümseği; uzaktaki köyün düzlüğü. */
export const MILL = { x: -37, z: -33, r: 9 }, TREE = { x: 38.5, z: 31, r: 9 }, VILLAGE = { x: 62, z: -178, r: 46, y: 7 };
const OUT = { size: 0.0075, base: 4, low: -3.4, high: 19, from: OVA.radius + 3 }, KNOLL = 1.7;
/** Tarlaların karesi, m, ve çiğnenmiş ortanın yarıçapı. */
const PLOT = 46, TROD = 3.6;

function shape(x: number, z: number): number {
  const r = Math.hypot(x, z); if (r < OUT.from) return OVA.heightAt(x, z);
  let y = mix(OUT.base, OVA.heightAt(x, z), smooth(110, OUT.from, r)) + Math.max(OUT.low, fbm2(x * OUT.size, z * OUT.size, SEED, 3) * OUT.high) * smooth(OUT.from, 170, r) + peaks(x, z, SEED);
  y = mix(VILLAGE.y, y, smooth(VILLAGE.r, VILLAGE.r * 2, Math.hypot(x - VILLAGE.x, z - VILLAGE.z)));
  for (const m of [MILL, TREE]) y += KNOLL * smooth(m.r * 1.7, m.r * 0.5, Math.hypot(x - m.x, z - m.z)) * smooth(OUT.from, OUT.from + 6, r); return y;
}
export const ovaLand = (): Land => new Land(shape, OUT.from + 1, 'goldenfield');

/** Patikanın ortası: bir uçtan ötekine hafif kıvrılır. */
const lane = (x: number, z: number): number => Math.abs(x - 3.2 * Math.sin(z * 0.075) - (Math.abs(z) > 60 ? (Math.abs(z) - 60) * 0.12 * Math.sign(z) : 0));
export const ovaMaps = (ground: Terrain) => pointMaps((x, z, g) => {
  const r = Math.hypot(x, z), ragged = noise2(x * 0.5, z * 0.5, SEED + 1), clump = fbm2(x * 0.02, z * 0.02, SEED + 11, 2), out = smooth(OVA.radius + 2, OVA.radius + 14, r);
  const slope = Math.hypot(ground.heightAt(x + 1, z) - ground.heightAt(x - 1, z), ground.heightAt(x, z + 1) - ground.heightAt(x, z - 1)) / 2, far = smooth(300, 620, r);
  let close = 9; for (const s of STANDS) close = Math.min(close, Math.hypot(x - s.x, z - s.z)); for (const m of [MILL, TREE]) close = Math.min(close, Math.hypot(x - m.x, z - m.z) - m.r * 0.72);
  const path = smooth(1.5, 0.7, lane(x, z) + ragged * 0.6) * smooth(240, 180, r), trod = smooth(TROD + 1.4, TROD - 0.6, r + ragged * 1.6), glade = smooth(3.6, 2.2, close + ragged);
  // Uzakta her tarla ya ekin ya nadas ya çayır; aralarında ot şeridi.
  const u = x / PLOT + 0.18 * noise2(z * 0.012, x * 0.012, SEED + 4), v = z / PLOT + 0.18 * noise2(x * 0.012, z * 0.012, SEED + 6), cell = noise2(Math.floor(u) * 7.31, Math.floor(v) * 5.17, SEED + 8), rim = Math.min(u - Math.floor(u), 1 - u + Math.floor(u), v - Math.floor(v), 1 - v + Math.floor(v)) * PLOT;
  const crop = mix(1, smooth(-0.18, -0.1, cell) * smooth(1.2, 2.4, rim), out);
  g.rock = smooth(0.62, 0.95, slope); g.road = Math.max(path * 0.85, trod * 0.7); g.wheat = crop * (1 - path) * (1 - trod) * (1 - glade) * (1 - far) * (1 - g.rock); g.soil = 0.12 + 0.6 * out * smooth(-0.3, -0.42, cell) * (1 - far);
  g.meadow = (1 - g.wheat) * (1 - g.road) * (1 - g.rock) * (1 - g.soil * 0.7); g.flower = g.meadow * (0.35 + 0.65 * smooth(-0.1, 0.35, clump)); g.moss = 0.15 * glade; g.ao = 1; g.shore = 1;
  g.tree = out * smooth(62, 90, r) * smooth(0.12, 0.34, clump) * (1 - g.wheat); g.rocks = out * 0.25; g.goldenfield = 1;
});
