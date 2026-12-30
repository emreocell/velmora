/** Rüzgârın üst yeteneklerinin ortak güz boyası: kızıl kuşak, ışıyan yaprak, saman. */
import * as THREE from 'three';
import type { Rng } from '../../../../contracts';
import { Sashes, type SashLook } from '../../../../fx/brush/sash';
import type { ParticleSpec } from '../../../../fx/particles/particles';
import type { Act } from '../../../act';
import { MOTE, TAU, motes } from '../../../kit';
import { LEAF, STRAW } from '../waves';

const tone = (c: string, k = 1): THREE.Color => new THREE.Color(c).multiplyScalar(k);
/** Çekirdek balmumu akı, gövde turuncu, gölge vişne */
export const AUTUMN: SashLook = { core: tone('#ffe9b8', 1.2), body: tone('#f0752a', 1.08), shade: tone('#93231f'), accent: tone('#ffc04a', 1.15), ink: tone('#3a0f1c'), light: 0.85 };
export const autumn = (a: Act): Sashes => a.take('sash-autumn', () => new Sashes(AUTUMN, 160, 56));

/** Yaprağın dört hâli: vişne, kızıl, turuncu, altın */
const HUES = [[0.985, 0.95, 0.24], [0.015, 0.97, 0.34], [0.05, 1, 0.42], [0.105, 1, 0.46]] as const;
export const autumnLeaf = (rng: Rng, least = 0.14, most = 0.34): ParticleSpec => {
  const [h, s, l] = HUES[Math.floor(rng.next() * HUES.length)]!; LEAF.color.setHSL((h + rng.range(-0.012, 0.012) + 1) % 1, s, l * rng.range(0.85, 1.15));
  LEAF.size = rng.range(least, most); LEAF.roll = rng.range(0, TAU); LEAF.spin = rng.range(-7, 7); return LEAF;
};

/** Göz arkadadır: oraya giden yaprak yavaş kalır, merceğe yapışmaz */
const BEHIND = -0.15;
const SHY = 0.3;
export interface Scatter { n: number; /** Doğduğu yarıçap aralığı ve yüksekliği, m */ out: readonly [number, number]; high: number; /** Dışa ve çevresine hız, m/sn */ away: number; round: number; up: readonly [number, number]; life: readonly [number, number]; within: number }
/** Bir noktanın çevresinden döne döne savrulan yaprak ve saman. */
export const scatter = (a: Act, at: THREE.Vector3, o: Scatter): void => {
  const dust = motes(a), { rng } = a;
  for (let i = 0; i < a.count(o.n); i++) {
    const s = rng.range(0, TAU), c = Math.cos(s), e = Math.sin(s), r = rng.range(...o.out), k = rng.range(0.5, 1.3) * (c * a.dir.x + e * a.dir.z < BEHIND ? SHY : 1), m = i % 6 ? autumnLeaf(rng) : STRAW; if (m === STRAW) m.roll = s;
    dust.fling(m, at.x + c * r, at.y + rng.range(0.1, o.high), at.z + e * r, (c * o.away - e * o.round) * k, rng.range(...o.up), (e * o.away + c * o.round) * k, rng.range(...o.life), rng.range(0, o.within));
  }
};
/** Yerden sürülen soluk toz halkası. */
export const dustRing = (a: Act, at: THREE.Vector3, n: number, radius: number, speed: number): void => {
  const dust = motes(a), { rng } = a; MOTE.dust.alpha = 0.3;
  for (let i = 0; i < a.count(n); i++) { const s = rng.range(0, TAU), c = Math.cos(s), e = Math.sin(s), v = speed * rng.range(0.5, 1.2), x = at.x + c * radius, z = at.z + e * radius; MOTE.dust.roll = s; dust.fling(MOTE.dust, x, a.ground(x, z) + 0.2, z, (c - e * 0.6) * v, rng.range(0.3, 1.4), (e + c * 0.6) * v, rng.range(0.6, 1.3), rng.range(0, 0.12)); }
};
