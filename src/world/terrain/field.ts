import type { Vector3 } from 'three';
import type { RegionId, Terrain } from '../../contracts';
import { raiseBed } from '../ebb/bed';
import { seaLevel } from '../ebb/tide';
import { EXTENT, RIVER_LINES, lakeAt, regionAt } from '../layout';
import type { Packed } from './packed';

export { EXTENT };
/** Hücre 1,5 m; `TILE * 2^(LEVELS-1)`in tam katı olmalıdır. */
export const CELL = 1.5;
export const CELLS = EXTENT / CELL;
export const OUTER_EXTENT = 12288;
const HALF = EXTENT / 2;
/** En küçük çizim karosu (hücre) ve en üst ağaç katı. */
export const TILE = 16;
export const LEVELS = 6;
const RIVER_CELL = 12;
const RIVER_BANK = 1.2;

/** Buz gibi yürünebilen ek yüzey; yoksa -Infinity döner. */
export type Overlay = (x: number, z: number) => number;

/** Santimetre tam sayısından metreye; dört milyon değerde `from` döngüden on kat yavaştır. */
const metres = (data: ArrayLike<number>, base: number): Float32Array => { const out = new Float32Array(data.length); for (let i = 0; i < out.length; i++) out[i] = data[i]! / 100 + base; return out; };

/** Kare başına çok sorulan arazi. Üçgenleme çizilen en ince örgüyle aynıdır, bu yüzden ayaklar yüzeye tam basar. */
export class HeightField implements Terrain {
  readonly n = CELLS + 1;
  readonly heights: Float32Array;
  readonly outerN: number;
  readonly outer: Float32Array;
  /** Kat kat [en alçak, en yüksek]; kat 0 = 16 hücrelik karo. */
  readonly bounds: Float32Array[] = [];
  /** Deniz buzu tabakası buraya takılır. */
  overlay: Overlay | null = null;
  private readonly river = new Map<number, number[]>();

  constructor(file: Packed) {
    const base = file.head.base as number; const h = file.planes.height!, o = file.planes.outer!;
    this.heights = metres(h.data, base); this.outer = metres(o.data, base); this.outerN = o.n;
    raiseBed(this.heights, this.n, CELL); this.buildBounds(); this.indexRivers();
  }

  private buildBounds(): void {
    let m = CELLS / TILE; let level = new Float32Array(m * m * 2);
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
      let lo = Infinity, hi = -Infinity; for (let b = 0; b <= TILE; b++) for (let a = 0, k = (j * TILE + b) * this.n + i * TILE; a <= TILE; a++, k++) { const v = this.heights[k]!; if (v < lo) lo = v; if (v > hi) hi = v; }
      level[(j * m + i) * 2] = lo; level[(j * m + i) * 2 + 1] = hi;
    }
    this.bounds.push(level);
    for (let l = 1; l < LEVELS; l++) {
      const p = level, q = m; m /= 2; level = new Float32Array(m * m * 2);
      for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const k = [0, 1, q, q + 1].map((e) => ((j * 2) * q + i * 2 + e) * 2); level[(j * m + i) * 2] = Math.min(...k.map((e) => p[e]!)); level[(j * m + i) * 2 + 1] = Math.max(...k.map((e) => p[e + 1]!)); }
      this.bounds.push(level);
    }
  }

  private indexRivers(): void {
    RIVER_LINES.forEach((r, ri) => r.pts.forEach((p, i) => {
      for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) { const key = this.riverKey(p[0]! + k * RIVER_CELL, p[1]! + j * RIVER_CELL); const list = this.river.get(key) ?? []; list.push(ri, i); this.river.set(key, list); }
    }));
  }
  private riverKey(x: number, z: number): number { return Math.floor((z + HALF) / RIVER_CELL) * 1024 + Math.floor((x + HALF) / RIVER_CELL); }

  /** Arazinin kendisi; buz katmanı hariç. */
  groundAt(x: number, z: number): number {
    let u = (x + HALF) / CELL, v = (z + HALF) / CELL;
    if (u < 0 || v < 0 || u >= CELLS || v >= CELLS) return this.outerAt(x, z);
    const i = u | 0, j = v | 0, k = j * this.n + i, h = this.heights; u -= i; v -= j;
    const a = h[k]!, d = h[k + this.n + 1]!;
    if (u > v) { const b = h[k + 1]!; return a + (b - a) * u + (d - b) * v; }
    const c = h[k + this.n]!; return a + (d - c) * u + (c - a) * v;
  }
  private outerAt(x: number, z: number): number {
    const n = this.outerN, s = OUTER_EXTENT / (n - 1); const u = Math.min(Math.max((x + OUTER_EXTENT / 2) / s, 0), n - 1.001), v = Math.min(Math.max((z + OUTER_EXTENT / 2) / s, 0), n - 1.001);
    const i = u | 0, j = v | 0, k = j * n + i, a = u - i, b = v - j, o = this.outer;
    return a > b ? o[k]! + (o[k + 1]! - o[k]!) * a + (o[k + n + 1]! - o[k + 1]!) * b : o[k]! + (o[k + n + 1]! - o[k + n]!) * a + (o[k + n]! - o[k]!) * b;
  }
  heightAt(x: number, z: number): number {
    const g = this.groundAt(x, z);
    return this.overlay && g < 2 ? Math.max(g, this.overlay(x, z)) : g;
  }

  /** Köşe eğimleri merkez farkıyla, arası doğrusal: gölgelendiricideki normal dokusuyla aynı kural. */
  normalAt(x: number, z: number, out: Vector3): Vector3 {
    const u = (x + HALF) / CELL, v = (z + HALF) / CELL;
    if (u < 1 || v < 1 || u >= CELLS - 1 || v >= CELLS - 1) return out.set(this.groundAt(x - 24, z) - this.groundAt(x + 24, z), 48, this.groundAt(x, z - 24) - this.groundAt(x, z + 24)).normalize();
    if (this.overlay && this.overlay(x, z) > this.groundAt(x, z)) return out.set(0, 1, 0);
    const i = u | 0, j = v | 0, a = u - i, b = v - j, n = this.n, h = this.heights; let nx = 0, nz = 0, ny = 0;
    for (let q = 0; q < 4; q++) {
      const k = (j + (q >> 1)) * n + i + (q & 1), w = (q & 1 ? a : 1 - a) * (q >> 1 ? b : 1 - b); const dx = h[k - 1]! - h[k + 1]!, dz = h[k - n]! - h[k + n]!; const l = w / Math.hypot(dx, 2 * CELL, dz);
      nx += dx * l; nz += dz * l; ny += 2 * CELL * l;
    }
    return out.set(nx, ny, nz).normalize();
  }

  waterAt(x: number, z: number): number {
    const g = this.groundAt(x, z);
    if (g < 0) { const sea = seaLevel(x, z); if (g < sea) return sea; }
    const lake = lakeAt(x, z); if (lake && g < lake.level) return lake.level;
    const near = this.river.get(this.riverKey(x, z)); if (!near) return -Infinity;
    let best = Infinity, level = -Infinity;
    for (let e = 0; e < near.length; e += 2) {
      const pts = RIVER_LINES[near[e]!]!.pts, i = near[e + 1]!, p = pts[i]!, q = pts[Math.min(i + 1, pts.length - 1)]!; const dx = q[0]! - p[0]!, dz = q[1]! - p[1]!; const t = Math.min(1, Math.max(0, ((x - p[0]!) * dx + (z - p[1]!) * dz) / (dx * dx + dz * dz || 1)));
      const d = Math.hypot(x - p[0]! - dx * t, z - p[1]! - dz * t); if (d < best && d < p[3]! / 2 + RIVER_BANK) { best = d; level = p[2]! + (q[2]! - p[2]!) * t; }
    }
    return level > g ? level : -Infinity;
  }

  regionAt(x: number, z: number): RegionId | null { return regionAt(x, z); }

  /** Boş karoları en yüksek noktasına bakarak atlar, dolu karoda hücre hücre yürür. */
  raycast(origin: Vector3, dir: Vector3, maxDist: number, out: Vector3): Vector3 | null {
    const flat = Math.hypot(dir.x, dir.z) || 1e-6; let before = 0;
    for (let t = 0; t <= maxDist;) {
      const x = origin.x + dir.x * t, y = origin.y + dir.y * t, z = origin.z + dir.z * t;
      const skip = this.clearance(x, y, z, dir.y / flat);
      if (skip > 0) { before = t; t += skip / flat; continue; }
      if (y <= this.heightAt(x, z)) {
        let a = before, b = t; for (let s = 0; s < 14; s++) { const m = (a + b) / 2; if (origin.y + dir.y * m <= this.heightAt(origin.x + dir.x * m, origin.z + dir.z * m)) b = m; else a = m; }
        return out.copy(dir).multiplyScalar(b).add(origin);
      }
      before = t; t += Math.min(CELL * 0.6 / flat, Math.max(0.3, y - this.heightAt(x, z)));
    }
    return null;
  }
  /** Bu noktadan yatayda kaç metre çarpmadan gidilebileceği; bilinmiyorsa 0. */
  private clearance(x: number, y: number, z: number, slope: number): number {
    if (Math.abs(x) >= HALF || Math.abs(z) >= HALF) return y > 620 || y < -60 ? 1e9 : 0;
    for (let l = LEVELS - 1; l >= 0; l--) {
      const s = TILE * CELL * 2 ** l, m = CELLS / TILE / 2 ** l; const i = Math.floor((x + HALF) / s), j = Math.floor((z + HALF) / s); const top = this.bounds[l]![(j * m + i) * 2 + 1]!;
      const run = Math.min(x + HALF - i * s, (i + 1) * s - x - HALF, z + HALF - j * s, (j + 1) * s - z - HALF); if (run < 0.5) continue;
      if (y + Math.min(0, slope * run) > Math.max(top, 2)) return run;
    }
    return 0;
  }
}
