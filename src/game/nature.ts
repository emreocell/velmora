/** Haritanın hava akımları, kenar rüzgârı ve Rüzgâr Dişleri'nin bulut denizi. */
import type { Nature } from '../core/nature';
import { anchor, CLOUD_LEVEL, REGIONS } from '../world/layout';
import { currentAt } from '../world/layout/currents';

const teeth = REGIONS.find((r) => r.id === 'windteeth')!;
/** Turnanın çevresinde yükselen hava: yarıçapı, hızı (m/s) ve söndüğü yükseklik aralığı. */
const UPDRAFT = { radius: 34, speed: 6, from: 192, to: 204 };
const nest = anchor('windteeth', 'cliff-crane')!;

export const realNature: Nature = {
  air: currentAt,
  cloudAt: (x, z) => (Math.hypot((x - teeth.x) / teeth.rx, (z - teeth.z) / teeth.rz) < 1 ? CLOUD_LEVEL : -Infinity),
};
/** `on` sürerken turnanın alanı asayı yukarı taşır; dövüş havada kalır. */
export const withUpdraft = (on: () => boolean): Nature => ({
  ...realNature,
  air: (x, y, z, out) => {
    const strength = currentAt(x, y, z, out), d = Math.hypot(x - nest.x, z - nest.z) / UPDRAFT.radius;
    if (d >= 1 || y > UPDRAFT.to || !on()) return strength;
    const k = (1 - d * d) * Math.min(1, (UPDRAFT.to - y) / (UPDRAFT.to - UPDRAFT.from));
    out.y += UPDRAFT.speed * k;
    return Math.max(strength, k * 0.5);
  },
});
