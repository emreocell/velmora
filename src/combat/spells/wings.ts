/** Büyülü yayın altın kanatları: kabzadan üst ve alt kola savrulan tüy tüy fırça vuruşları. */
import * as THREE from 'three';
import { sashSpec, type Sashes } from '../../fx/brush/sash';
import type { Act } from '../act';

/** Yayın ekseni: kabza, okun sağı, yukarısı ve yönü */
export interface WingFrame { grip: THREE.Vector3; side: THREE.Vector3; top: THREE.Vector3; flat: THREE.Vector3 }
const PLUME = sashSpec({ draw: 0.14, fade: 0.32, wobble: 0.04 });
/** Kanadın katları: uzun mürekkep, turuncu gövde, kabzada ak çekirdek */
const PLUMES = [{ long: 1.2, width: 0.12, tone: 0.2, heat: 0.2, dry: 0.4 }, { long: 1.05, width: 0.15, tone: 1.3, heat: 0, dry: 0.42 }, { long: 0.95, width: 0.1, tone: -0.6, heat: 0, dry: 0.4 }, { long: 0.95, width: 0.14, tone: 0.2, heat: 0.4, dry: 0.36 }, { long: 0.66, width: 0.17, tone: 0, heat: 1.15, dry: 0.2 }] as const;
const p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), p2 = new THREE.Vector3(), p3 = new THREE.Vector3();

/** `hold`: kanatların açık kaldığı süre, sn; `size`: kolların boy çarpanı; `heat`: aklık çarpanı, gecede düşük tutulur */
export const wings = (a: Act, gold: Sashes, ink: Sashes, f: WingFrame, hold: number, size = 1, heat = 1): void => {
  const { rng } = a, off = (out: THREE.Vector3, x: number, y: number, z: number): THREE.Vector3 => out.copy(f.grip).addScaledVector(f.side, x).addScaledVector(f.top, y).addScaledVector(f.flat, z);
  for (const up of [1, -1]) for (let i = 0, n = a.count(up > 0 ? 50 : 26); i < n; i++) { // üst kanat geriye, alt kanat dışa süpürür
    const p = PLUMES[i % PLUMES.length]!, k = rng.next(), l = size * (up > 0 ? 1.9 : 1.35) * p.long * (0.55 + 0.45 * Math.sin(Math.PI * (0.25 + k * 0.6))) * rng.range(0.85, 1.15), lean = up > 0 ? 0.55 - 1.25 * k : -0.35 + 1.5 * k;
    const root = rng.range(0, 0.55) * up; off(p0, 0.05 * Math.cos(root * 3), root, 0.05); off(p1, 0.34 - lean * 0.3 + rng.range(-0.1, 0.1), root + up * l * 0.3, 0.12); off(p2, 0.26 + lean * l * 0.1, up * l * 0.85, 0.1); off(p3, lean * l * 1.1, up * l * (1.02 - 0.42 * Math.abs(lean)), -0.35);
    (i % PLUMES.length ? gold : ink).curve(Object.assign(PLUME, p, { heat: p.heat * heat - (1 - heat) * 0.5, width: p.width * size * rng.range(0.5, 1.4), delay: 0.03 + rng.range(0, 0.1), hold: hold + rng.range(0, 0.1), seed: rng.range(0, 9), curl: rng.range(-0.25, 0.1) * up }), p0, p1, p2, p3);
  }
};
