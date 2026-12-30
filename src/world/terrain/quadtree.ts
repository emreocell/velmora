/** Kameraya göre karo seçimi. Kare başına nesne üretmez; sonuç iki sabit diziye yazılır. */
import type { Quality } from '../../contracts';
import type * as THREE from 'three';
import { CELL, CELLS, EXTENT, LEVELS, TILE, type HeightField } from './field';

const HALF = EXTENT / 2, ROOTS = CELLS / TILE / 2 ** (LEVELS - 1);
export const MAX_TILES: Record<Quality, number> = { low: 2048, mid: 2048, high: 2048, ultra: 8192 };
/** Morf, kat aralığının bu payında başlar ve biter. Gölgelendiriciyle ortak. */
export const MORPH_START = 0.7, MORPH_SPAN = 0.25;

export class Quadtree {
  /** Örnek başına: köşe hücresi x, z, adım, kat */
  readonly full: Float32Array;
  readonly quarter: Float32Array;
  fullCount = 0; quarterCount = 0;
  private x = 0; private z = 0; private lift = 0; private range = 200;
  private planes: readonly THREE.Plane[] = [];

  constructor(private readonly field: HeightField, capacity = MAX_TILES.high) {
    this.full = new Float32Array(capacity * 4);
    this.quarter = new Float32Array(capacity * 4);
  }

  /** `lift`: kameranın araziden yüksekliği; yükseldikçe ince katlar bırakılır. */
  select(x: number, z: number, lift: number, range: number, frustum: THREE.Frustum): void {
    this.x = x; this.z = z; this.lift = lift; this.range = range; this.planes = frustum.planes; this.fullCount = this.quarterCount = 0;
    for (let j = 0; j < ROOTS; j++) for (let i = 0; i < ROOTS; i++) this.visit(LEVELS - 1, x > 0 ? ROOTS - 1 - i : i, z > 0 ? ROOTS - 1 - j : j);
  }

  private near(l: number, i: number, j: number): number {
    const s = TILE * CELL * 2 ** l, dx = Math.max(0, Math.abs(this.x + HALF - (i + 0.5) * s) - s / 2), dz = Math.max(0, Math.abs(this.z + HALF - (j + 0.5) * s) - s / 2);
    return Math.sqrt(dx * dx + dz * dz + this.lift * this.lift);
  }

  private visible(l: number, i: number, j: number): boolean {
    const s = TILE * CELL * 2 ** l, k = (j * (CELLS / TILE / 2 ** l) + i) * 2, lo = this.field.bounds[l]![k]!, hi = this.field.bounds[l]![k + 1]!; const cx = (i + 0.5) * s - HALF, cz = (j + 0.5) * s - HALF, cy = (lo + hi) / 2;
    for (const p of this.planes) { const n = p.normal; if (n.x * cx + n.y * cy + n.z * cz + p.constant < -(Math.abs(n.x) + Math.abs(n.z)) * s / 2 - Math.abs(n.y) * (hi - lo) / 2) return false; }
    return true;
  }

  private visit(l: number, i: number, j: number): void {
    if (!this.visible(l, i, j)) return;
    if (l === 0 || this.near(l, i, j) > this.range * 2 ** (l - 1)) { this.fullCount = put(this.full, this.fullCount, i * TILE * 2 ** l, j * TILE * 2 ** l, l); return; }
    // Yakın çeyrek önce: arkada kalan pikseller boyanmadan elenir.
    const s = TILE * CELL * 2 ** l, first = (this.x + HALF > (i + 0.5) * s ? 1 : 0) | (this.z + HALF > (j + 0.5) * s ? 2 : 0);
    for (let k = 0; k < 4; k++) {
      const q = k ^ first, a = i * 2 + (q & 1), b = j * 2 + (q >> 1);
      if (this.near(l - 1, a, b) <= this.range * 2 ** (l - 1)) this.visit(l - 1, a, b);
      else if (this.visible(l - 1, a, b)) this.quarterCount = put(this.quarter, this.quarterCount, a * TILE * 2 ** (l - 1), b * TILE * 2 ** (l - 1), l);
    }
  }
}

function put(to: Float32Array, n: number, x: number, z: number, l: number): number {
  if (n * 4 >= to.length) return n;
  to[n * 4] = x; to[n * 4 + 1] = z; to[n * 4 + 2] = 2 ** l; to[n * 4 + 3] = l;
  return n + 1;
}
