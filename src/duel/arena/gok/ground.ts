/** Gök Adaları'nın arazisi: ayağın altında boşluk, uzakta bulutu delen doruklar; büyü ve ot ise adaların üstünü görür. */
import type { Terrain } from '../../../contracts';
import { fbm2, noise2 } from '../../../core/noise';
import { pointMaps } from '../../../world/vegetation';
import { share, surfaceOf, WIDEST } from '../isles';
import { Land, peaks, smooth } from '../land';
import { GOK, SKY, VOID } from './field';

const SEED = 131;
/** Uzaktaki dorukların bulutun üstünde kalan payı. */
const PEAKS = { sunk: -150, high: 1.25 };
const isles = surfaceOf(SKY);
/** Orta adanın döşemesinin yarıçapı, m; kenarında taşlar seyrelir. */
export const COURT = 8.6;

export const gokVoid = (): Land => new Land((x, z) => { const r = Math.hypot(x, z); return r < GOK.radius * 3 ? VOID : VOID + smooth(GOK.radius * 3, 700, r) * (PEAKS.sunk - VOID) + peaks(x, z, SEED) * PEAKS.high; }, GOK.radius * 2, 'windteeth');
export const gokLand = (): Land => new Land(isles, GOK.radius + 4, 'windteeth');

/** Adaların örtüsü: ortada aşınmış taş ve patika, kıyıya doğru çiçekli çayır; kıyının kendisi kaya. */
export const gokMaps = (_ground: Terrain) => pointMaps((x, z, g) => {
  let near = 1, home = false;
  for (const s of SKY.isles) {
    if (Math.abs(x - s.x) > s.r * WIDEST || Math.abs(z - s.z) > s.r * WIDEST) continue;
    const d = share(s, x, z); if (d < near) { near = d; home = s.r > 10; }
  }
  const on = near < 1 ? 1 : 0, ragged = noise2(x * 0.55, z * 0.55, SEED + 1), clump = fbm2(x * 0.09, z * 0.09, SEED + 5, 2), r = Math.hypot(x, z);
  g.ao = 1; g.shore = 1; g.tree = g.rocks = 0; g.rock = on * smooth(0.92, 0.99, near + ragged * 0.03);
  g.depth = 1 - on; // Bulutun üstünde çalı ve taş bitmez.
  g.road = !on ? 1 : home ? smooth(COURT + 1.2, COURT - 0.6, r + ragged * 1.4) : 0; g.soil = on * smooth(0.2, 0.55, ragged) * 0.35; g.moss = on * smooth(0, 0.4, clump) * 0.5;
  g.meadow = on * (1 - g.rock) * (1 - g.road) * smooth(0.99, 0.9, near) * (0.55 + 0.45 * smooth(-0.3, 0.2, clump)); g.flower = g.meadow * smooth(-0.1, 0.3, noise2(x * 0.13, z * 0.13, SEED + 9));
  g.windteeth = 0.45; g.goldenfield = 0.5;
});
