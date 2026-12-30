import type { Vector3 } from 'three';

/** `Terrain` sözleşmesinde olmayan doğa: hava akımı ve içine düşülen bulut denizi. */
export interface Nature {
  /** Noktadaki hava hızını `out`a yazar, 0..1 gücünü döndürür. */ air(x: number, y: number, z: number, out: Vector3): number;
  /** Bulut denizinin yüzeyi; yoksa -Infinity. */ cloudAt(x: number, z: number): number;
}
export const STILL: Nature = { air: (_x, _y, _z, out) => { out.set(0, 0, 0); return 0; }, cloudAt: () => -Infinity };
