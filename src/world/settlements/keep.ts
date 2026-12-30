/** Yerleşimin yere bıraktığı iz: bitkiyi kesen harita ve basılmış toprak. Bir kez pişer, dizi okumasıyla cevap verir. */
import { WORLD_HALF as HALF } from '../layout';
import type { LandMaps } from '../vegetation';
import { isHouse, partInfo } from './parts';
import { partId } from './plan';
import { isSoft } from './solids';
import type { Placed, SiteData } from './types';

const EXTENT = HALF * 2;
/** Duvar dibinde kesilen pay ve bunun ötesinde yumuşama, metre. */
const EDGE = 0.5, FEATHER = 1;
/** Basılmış toprağın duvar dibindeki eni, kenar yumuşaması ve kenar dalgası. */
const APRON = 0.7, WORN_FEATHER = 1.6, RAGGED = 1.5;
/** Bu kadar basılan yerde ekin değil çayır biter. */
const NO_WHEAT = 0.12;
const DOOR_PATH = 1.5;

const hash = (x: number, z: number): number => { let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(z, 0x165667b1); h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
const noise = (x: number, z: number): number => { const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, s = f * f * (3 - 2 * f), t = g * g * (3 - 2 * g), a = hash(i, j) * (1 - s) + hash(i + 1, j) * s, b = hash(i, j + 1) * (1 - s) + hash(i + 1, j + 1) * s; return a * (1 - t) + b * t; };
const clamp = (v: number): number => Math.min(1, Math.max(0, v));

type Distance = (x: number, z: number) => number;
class Grid {
  private readonly cells = new Uint8Array(EXTENT * EXTENT);
  /** En yakın hücre. */
  near(x: number, z: number): number { const i = Math.floor(x + HALF), j = Math.floor(z + HALF); return i < 0 || j < 0 || i >= EXTENT || j >= EXTENT ? 0 : this.cells[j * EXTENT + i]! / 255; }
  /** Hücreler arası yumuşak okuma. */
  smooth(x: number, z: number): number {
    const u = x + HALF - 0.5, v = z + HALF - 0.5, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= EXTENT - 1 || j >= EXTENT - 1) return 0;
    const f = u - i, g = v - j, k = j * EXTENT + i, c = this.cells; return ((c[k]! * (1 - f) + c[k + 1]! * f) * (1 - g) + (c[k + EXTENT]! * (1 - f) + c[k + EXTENT + 1]! * f) * g) / 255;
  }
  /** Kutunun içinde `value` ile büyütür. */
  raise(cx: number, cz: number, reach: number, value: Distance): void {
    const i0 = Math.max(0, Math.floor(cx - reach + HALF)), i1 = Math.min(EXTENT - 1, Math.ceil(cx + reach + HALF)), j0 = Math.max(0, Math.floor(cz - reach + HALF)), j1 = Math.min(EXTENT - 1, Math.ceil(cz + reach + HALF));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const v = clamp(value(i + 0.5 - HALF, j + 0.5 - HALF)) * 255, k = j * EXTENT + i; if (v > this.cells[k]!) this.cells[k] = v; }
  }
}

export class KeepMap {
  private readonly cut = new Grid();
  private readonly worn = new Grid();
  private readonly bloom = new Grid();
  /** Çiçekli bahçede toprak örtülür. */
  private trodden(x: number, z: number): number { return this.worn.smooth(x, z) * (1 - this.bloom.smooth(x, z)); }

  /** 1 = bitki serbest, 0 = yapı ya da meydan. */
  at = (x: number, z: number): number => 1 - this.cut.near(x, z);

  /** Zemin haritasının üstüne basılmış toprağı ve kesilmiş bitkiyi işler; arazi boyası da ot da bundan okur. */
  over(maps: LandMaps): LandMaps {
    return { sample: (layer, x, z) => {
      const v = maps.sample(layer, x, z);
      switch (layer) {
        case 'road': return Math.max(v, this.trodden(x, z));
        case 'wheat': return v * clamp(1 - Math.max(this.worn.smooth(x, z), this.bloom.smooth(x, z)) / NO_WHEAT);
        case 'meadow': { const w = this.trodden(x, z), b = this.bloom.smooth(x, z); return Math.max(v + maps.sample('wheat', x, z) * clamp(Math.max(w, b) / NO_WHEAT), b) * (1 - w); }
        case 'soil': case 'sand': case 'snow': case 'ash': case 'rock': return v * (1 - Math.max(this.trodden(x, z), this.bloom.smooth(x, z)));
        case 'flower': return Math.max(v, this.bloom.smooth(x, z)) * (1 - this.cut.smooth(x, z));
        case 'moss': return v * (1 - this.cut.smooth(x, z));
        case 'tree': case 'rocks': return v * (1 - this.cut.near(x, z));
        default: return v;
      }
    } };
  }

  private mark(cx: number, cz: number, reach: number, distance: Distance, wear: number): void {
    this.cut.raise(cx, cz, reach + EDGE + FEATHER, (x, z) => 1 - (distance(x, z) - EDGE) / FEATHER);
    if (wear > 0) this.worn.raise(cx, cz, reach + APRON + WORN_FEATHER + RAGGED, (x, z) => wear * (0.86 + 0.14 * noise(x * 0.9, z * 0.9)) * clamp(1 - (distance(x, z) - APRON + (noise(x * 0.45, z * 0.45) - 0.5) * RAGGED * 2) / WORN_FEATHER));
  }

  private path(points: readonly (readonly [number, number])[], width: number, wear: number): void {
    for (let i = 1; i < points.length; i++) {
      const [ax, az] = points[i - 1]!, [bx, bz] = points[i]!, dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, half = width / 2 - EDGE;
      this.mark((ax + bx) / 2, (az + bz) / 2, Math.sqrt(l2) / 2 + width / 2, (x, z) => { const t = clamp(((x - ax) * dx + (z - az) * dz) / l2); return Math.hypot(x - ax - dx * t, z - az - dz * t) - half; }, wear);
    }
  }

  private part(p: Placed, wear: number): void {
    if (isSoft(p.part) || p.deck) return;
    const [x0, x1, z0, z1] = partInfo(p.part).foot, c = Math.cos(p.yaw), s = Math.sin(p.yaw), mx = ((x0 + x1) / 2) * p.scale[0], mz = ((z0 + z1) / 2) * p.scale[2], cx = p.x + mx * c + mz * s, cz = p.z - mx * s + mz * c;
    const hx = ((x1 - x0) / 2) * p.scale[0], hz = ((z1 - z0) / 2) * p.scale[2];
    this.mark(cx, cz, Math.hypot(hx, hz), (x, z) => { const dx = x - cx, dz = z - cz; return Math.max(Math.abs(dx * c - dz * s) - hx, Math.abs(dx * s + dz * c) - hz); }, wear);
  }

  site(data: SiteData, placed: readonly Placed[]): void {
    const wear = data.wear ?? 0, [cx, cz] = data.centre;
    for (const [x, z, r, bare = wear * 0.9] of [...(data.open ?? []), ...(data.arena ?? [])]) this.mark(x, z, r, (u, v) => Math.hypot(u - x, v - z) - r, bare);
    for (const p of placed) this.part(p, wear);
    for (const [width, ...points] of data.paths ?? []) this.path(points, width, wear);
    // Kapısı bir yere bakan her evden oraya ayak yolu iner.
    for (const [part, x, z, facing] of data.places) if (isHouse(partId(data.set, part)) && typeof facing === 'object') this.path([[x, z], facing], DOOR_PATH, wear * 0.85);
    // Köyün içi çiğnenmiştir: ot kısa, ekin yok.
    if (data.trample) this.worn.raise(cx, cz, data.radius, (x, z) => data.trample! * clamp((data.radius - Math.hypot(x - cx, z - cz)) / 9 + noise(x * 0.12, z * 0.12) - 0.5) * (0.55 + 0.9 * noise(x * 0.28, z * 0.28)));
    for (const [x, z, r] of data.blooms ?? []) this.bloom.raise(x, z, r + 1, (u, v) => (r - Math.hypot(u - x, v - z)) / 1.5 + noise(u * 0.4, v * 0.4) - 0.2);
    for (const { a, b, width } of data.spans ?? []) for (const [x, , z] of [a, b]) this.mark(x, z, width, (u, v) => Math.hypot(u - x, v - z) - width, wear);
  }
}
