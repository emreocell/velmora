import { Vector3 } from 'three';
import type { Terrain } from '../contracts';
import { fbm2, noise2 } from './noise';

/** Haritanın yarı boyu; `world/layout` ve iz dokusu (`core/marks`) ile aynıdır. */
export const WORLD_HALF = 960;
/** Zemin üçgenlerinin kenarı; yürünen yükseklik çizilen üçgenin tam kendisidir. */
export const CELL = 4;
const NORMAL_STEP = 1.5;
const RAY_STEP = 0.6;
const RAY_GROW = 1.02;
const REFINE = 7;
export const LAKE_LEVEL = 6;
/** Dağ kuşağının başladığı yer, yarı boya oranla. */
const RIM_FROM = 0.66;

/** Tepe, sırt ve göl çanağı; kenarda dağlara yükselir. */
const shape = (x: number, z: number, seed: number): number => {
  const warpX = x + 60 * noise2(x * 0.004, z * 0.004, seed + 7);
  const warpZ = z + 60 * noise2(x * 0.004 + 9, z * 0.004, seed + 8);
  const rolling = fbm2(warpX * 0.0042, warpZ * 0.0042, seed, 4);
  const ridge = 1 - Math.abs(fbm2(warpX * 0.0021, warpZ * 0.0021, seed + 31, 3));
  const small = fbm2(x * 0.021, z * 0.021, seed + 53, 2);
  const rim = Math.min(1.2, Math.max(0, (Math.hypot(x, z) / WORLD_HALF - RIM_FROM) / (1 - RIM_FROM)));
  const crest = 1 - Math.abs(fbm2(warpX * 0.0031 + 40, warpZ * 0.0031, seed + 71, 4)) * 1.7;
  return 22 + rolling * 46 + (ridge ** 4 - 0.4) * 34 + small * 2.2 + rim ** 1.7 * (36 + 150 * Math.max(0, crest) ** 2);
};

/** Boş tepelik dünya: yükseklikler bir ızgaraya pişirilir. `world/` gelince yerine onunki takılır. */
export class HillTerrain implements Terrain {
  readonly side = (WORLD_HALF * 2) / CELL + 1;
  readonly heights = new Float32Array(this.side * this.side);

  constructor(seed: number) {
    for (let j = 0; j < this.side; j++) for (let i = 0; i < this.side; i++) {
      this.heights[j * this.side + i] = shape(i * CELL - WORLD_HALF, j * CELL - WORLD_HALF, seed);
    }
  }

  heightAt(x: number, z: number): number {
    const last = this.side - 1.0001;
    const u = Math.min(last, Math.max(0, (x + WORLD_HALF) / CELL)), v = Math.min(last, Math.max(0, (z + WORLD_HALF) / CELL));
    const i = Math.floor(u), j = Math.floor(v), fx = u - i, fz = v - j, k = j * this.side + i, h = this.heights;
    const b = h[k + 1]!, c = h[k + this.side]!;
    if (fx + fz <= 1) { const a = h[k]!; return a + (b - a) * fx + (c - a) * fz; }
    const d = h[k + this.side + 1]!;
    return d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
  }
  /** Üçgen kenarında sıçramasın diye bir hücreye yayılır. */
  normalAt(x: number, z: number, out: Vector3): Vector3 {
    const s = NORMAL_STEP;
    return out.set(this.heightAt(x - s, z) - this.heightAt(x + s, z), 2 * s, this.heightAt(x, z - s) - this.heightAt(x, z + s)).normalize();
  }
  waterAt(x: number, z: number): number { return this.heightAt(x, z) < LAKE_LEVEL ? LAKE_LEVEL : -Infinity; }
  regionAt(): null { return null; }

  raycast(origin: Vector3, dir: Vector3, maxDist: number, out: Vector3): Vector3 | null {
    const above = (t: number): number => origin.y + dir.y * t - this.heightAt(origin.x + dir.x * t, origin.z + dir.z * t);
    let before = 0, t = 0, step = RAY_STEP;
    while (t < maxDist) {
      t = Math.min(maxDist, t + step);
      step *= RAY_GROW;
      if (above(t) <= 0) {
        for (let i = 0; i < REFINE; i++) { const mid = (before + t) / 2; if (above(mid) <= 0) t = mid; else before = mid; }
        return out.copy(dir).multiplyScalar(t).add(origin);
      }
      before = t;
    }
    return null;
  }
}
