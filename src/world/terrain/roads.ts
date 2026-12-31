/** Yolların uzaklık alanı. Karışım haritasının 3 metrelik yolu boncuk boncuk görünür; bu ızgara yol çizgisinden kurulur, kenarı düzgündür. */
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RGFormat } from 'three';
import { ROAD_LINES } from '../layout';
import { EXTENT } from './field';
import { pave } from './paving';

const SIZE = 2048, CELL = EXTENT / SIZE;
/** İlk kanal 0..1: kenara işaretli uzaklık, -REACH..+REACH metre; yolun içi artı. İkinci kanal taş döşemenin payı. */
export const ROAD_REACH = 6;
const CHANNELS = 2;
/** `SURFACE_GLSL`den sonra gelir. */
export const ROAD_GLSL = /* glsl */ `
uniform sampler2D uRoads;
/** x: yolun kenarına işaretli uzaklık (m), içi artı. y: taş döşemenin payı. */
vec2 roadAt(vec2 p) { vec2 r = texture(uRoads, worldUv(p)).rg; return vec2((r.x * 2. - 1.) * ${ROAD_REACH.toFixed(1)}, r.y); }
`;
/** Yol, planındaki enden bu kadar geniş basılır; ince patika ızgarada kopmaz. */
const SPREAD = 0.35;
const VERGE = 0.16, VERGE_REACH = 3.6;

export class RoadField {
  readonly texture: DataTexture;
  readonly data: Uint8Array<ArrayBuffer>;

  constructor(ready?: Uint8Array<ArrayBuffer>) {
    this.data = ready ?? new Uint8Array(SIZE * SIZE * CHANNELS);
    if (!ready) {
      for (const { width, pts } of ROAD_LINES) for (let i = 1; i < pts.length; i++) this.stamp(pts[i - 1]!, pts[i]!, width / 2 + SPREAD);
      pave(CELL, SIZE, EXTENT, this.data, CHANNELS, 1);
    }
    const t = new DataTexture(this.data, SIZE, SIZE, RGFormat);
    t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.unpackAlignment = 1; t.needsUpdate = true;
    this.texture = t;
  }

  private stamp(a: readonly number[], b: readonly number[], half: number): void {
    const ax = a[0]!, az = a[1]!, dx = b[0]! - ax, dz = b[1]! - az, len = dx * dx + dz * dz || 1, reach = half + ROAD_REACH, cell = (v: number): number => (v + EXTENT / 2) / CELL - 0.5;
    const x0 = Math.max(0, Math.floor(cell(Math.min(ax, b[0]!) - reach))), x1 = Math.min(SIZE - 1, Math.ceil(cell(Math.max(ax, b[0]!) + reach))), z0 = Math.max(0, Math.floor(cell(Math.min(az, b[1]!) - reach))), z1 = Math.min(SIZE - 1, Math.ceil(cell(Math.max(az, b[1]!) + reach)));
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
      const x = (i + 0.5) * CELL - EXTENT / 2 - ax, z = (j + 0.5) * CELL - EXTENT / 2 - az, t = Math.min(1, Math.max(0, (x * dx + z * dz) / len));
      const v = 127.5 + ((half - Math.hypot(x - dx * t, z - dz * t)) / ROAD_REACH) * 127.5, k = (j * SIZE + i) * CHANNELS;
      if (v > this.data[k]!) this.data[k] = v;
    }
  }

  /** Yolun örtüsü 0..1; dışında birkaç metre süren ince kuyruk yol kenarını gösterir, çiçek orada en zengindir. */
  cover(x: number, z: number): number {
    const u = Math.min(Math.max((x + EXTENT / 2) / CELL - 0.5, 0), SIZE - 1.001), v = Math.min(Math.max((z + EXTENT / 2) / CELL - 0.5, 0), SIZE - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j, d = this.data, k = (j * SIZE + i) * CHANNELS, down = k + SIZE * CHANNELS;
    const mixed = (d[k]! * (1 - f) + d[k + CHANNELS]! * f) * (1 - g) + (d[down]! * (1 - f) + d[down + CHANNELS]! * f) * g;
    const edge = (mixed / 127.5 - 1) * ROAD_REACH, t = Math.min(1, Math.max(0, edge + 0.6));
    return Math.max(t * t * (3 - 2 * t), VERGE * Math.min(1, Math.max(0, (edge + VERGE_REACH) / 1.5)));
  }

  dispose(): void { this.texture.dispose(); }
}
