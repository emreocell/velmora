/** Karışım haritaları: ekran kartı için paketlenmiş dokular ve bitki, kaya, hava için işlemci sorgusu. */
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, type Texture } from 'three';
import type { RegionId } from '../../contracts';
import { REGION_IDS } from '../../render/mood';
import { paintUniforms } from '../../render/uniforms';
import { PADS, type PadKind } from '../layout';
import type { LandTextures } from '../vegetation/land';
import { EXTENT } from './field';
import type { Packed } from './packed';
import { RoadField } from './roads';

export const LAYERS = ['wheat', 'soil', 'rock', 'sand', 'snow', 'ash', 'moss'] as const;
export type Layer = (typeof LAYERS)[number] | 'meadow';
export type MapName = (typeof LAYERS)[number] | 'road' | 'wet' | 'ao' | 'shore' | 'depth' | 'tree' | 'rocks' | 'flower' | RegionId;
/** Karışım düzlemlerinde tam örtü değeri. */
const FULL = 248;
/** Yapı alanlarının ayak basılmış toprağı: örtü payı. Yazılmayan tür olduğu gibi kalır. */
const TRODDEN: Partial<Record<PadKind, number>> = { village: 0.72, house: 0.55, mill: 0.62, quay: 0.5, terrace: 0.4, camp: 0.6, shelf: 0.3, lighthouse: 0.3 };

const finish = (d: Uint8Array<ArrayBuffer>, n: number): DataTexture => {
  const t = new DataTexture(d, n, n);
  t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
};
const pack = (planes: readonly Uint8Array[], n: number): DataTexture => {
  const d = new Uint8Array(n * n * 4);
  planes.forEach((p, q) => { for (let k = 0; k < n * n; k++) d[k * 4 + q] = p[k]!; });
  return finish(d, n);
};

interface Plane { n: number; data: Uint8Array; full: number }

export class GroundMaps {
  /** a: buğday, toprak, kaya, kum. b: kar, kül, yosun, basılmış yer (tarla değil). land: ıslaklık, açıklık, kıyı uzaklığı, derinlik. */
  readonly textures: LandTextures;
  readonly roads: RoadField;
  private readonly regions: Plane[];
  private readonly planes = new Map<string, Plane>();
  /** Son sorulan noktanın ızgara yeri; aynı noktanın katmanları art arda sorulur. */
  private readonly at = { x: NaN, z: NaN, n: 0, k: 0, a: 0, b: 0, c: 0, d: 0 };

  constructor(file: Packed, roads?: Uint8Array<ArrayBuffer>) {
    this.roads = new RoadField(roads);
    for (const [name, p] of Object.entries(file.planes)) this.planes.set(name, { n: p.n, data: p.data as Uint8Array, full: (LAYERS as readonly string[]).includes(name) ? FULL : 255 });
    this.regions = REGION_IDS.map((id) => this.planes.get(id)!);
    const trod = this.tread();
    const get = (name: MapName): Uint8Array => this.planes.get(name)!.data, n = this.planes.get('wheat')!.n, cell = EXTENT / (n - 1);
    this.textures = {
      a: pack([get('wheat'), get('soil'), get('rock'), get('sand')], n), b: pack([get('snow'), get('ash'), get('moss'), trod], n), land: pack([get('wet'), get('ao'), get('shore'), get('depth')], n),
      x: -(EXTENT + cell) / 2, z: -(EXTENT + cell) / 2, size: EXTENT + cell,
    };
  }

  /** Köy meydanı ve avluların otunu çiğnenmiş toprağa çevirir. */
  private tread(): Uint8Array {
    const { n, data: soil } = this.planes.get('soil')!, cell = EXTENT / (n - 1), rest = LAYERS.filter((l) => l !== 'soil').map((l) => this.planes.get(l)!.data), trod = new Uint8Array(n * n);
    for (const p of PADS) {
      const amount = TRODDEN[p.kind]; if (!amount || p.ice) continue;
      const i0 = Math.floor((p.x - p.r + EXTENT / 2) / cell), j0 = Math.floor((p.z - p.r + EXTENT / 2) / cell), across = Math.ceil((p.r * 2) / cell) + 1;
      for (let j = j0; j <= j0 + across; j++) for (let i = i0; i <= i0 + across; i++) {
        const x = i * cell - EXTENT / 2 - p.x, z = j * cell - EXTENT / 2 - p.z, wave = 0.12 * Math.sin(Math.atan2(z, x) * 5 + p.x) + 0.1 * Math.sin(x * 0.31 + z * 0.23), t = Math.min(1, Math.max(0, (1 - Math.hypot(x, z) / p.r - wave) * 2.4)), k = j * n + i, w = amount * t * t * (3 - 2 * t);
        for (const other of rest) other[k] = other[k]! * (1 - w);
        soil[k] = soil[k]! * (1 - w) + FULL * w; trod[k] = Math.max(trod[k]!, 255 * w);
      }
    }
    return trod;
  }

  /** Yerleşimin basılmış toprağını çemberin içine işler; doku ekran kartına gitmeden çağrılır. */
  press(worn: (x: number, z: number) => number, x: number, z: number, r: number): void {
    const { n } = this.planes.get('soil')!, cell = EXTENT / (n - 1), planes = LAYERS.map((l) => this.planes.get(l)!.data), across = Math.ceil((r * 2) / cell) + 1;
    const first = (v: number): number => Math.max(0, Math.floor((v - r + EXTENT / 2) / cell)), i0 = first(x), j0 = first(z), paint = [this.textures.a, this.textures.b].map((t) => t.image.data as Uint8Array);
    for (let j = j0; j < Math.min(n, j0 + across); j++) for (let i = i0; i < Math.min(n, i0 + across); i++) {
      const k = j * n + i, w = worn(i * cell - EXTENT / 2, j * cell - EXTENT / 2); if (w <= 0) continue;
      planes.forEach((p, q) => { p[k] = p[k]! * (1 - w) + (LAYERS[q] === 'soil' ? FULL * w : 0); paint[q >> 2]![k * 4 + (q & 3)] = p[k]!; }); paint[1]![k * 4 + 3] = Math.max(paint[1]![k * 4 + 3]!, 255 * w);
    }
  }

  /** Serpmede aynı noktanın yedi katmanı arka arkaya okunur. */
  pickRegion(x: number, z: number, roll: number): RegionId | undefined {
    for (let i = 0; i < this.regions.length; i++) {
      roll -= this.read(this.regions[i]!, x, z);
      if (roll < 0) return REGION_IDS[i];
    }
    return undefined;
  }

  /** 0..1; çayır, diğer katmanlardan artandır. */
  sample(map: MapName | 'meadow', x: number, z: number): number {
    if (map === 'road') return this.roads.cover(x, z);
    if (map === 'meadow') { let rest = 1; for (const l of LAYERS) rest -= this.read(this.planes.get(l)!, x, z); return Math.max(0, rest); }
    return this.read(this.planes.get(map)!, x, z);
  }

  private read({ n, data, full }: Plane, x: number, z: number): number {
    const at = this.at;
    if (x !== at.x || z !== at.z || n !== at.n) {
      const u = Math.min(Math.max((x / EXTENT + 0.5) * (n - 1), 0), n - 1.001), v = Math.min(Math.max((z / EXTENT + 0.5) * (n - 1), 0), n - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j;
      at.x = x; at.z = z; at.n = n; at.k = j * n + i; at.a = (1 - f) * (1 - g); at.b = f * (1 - g); at.c = (1 - f) * g; at.d = f * g;
    }
    const k = at.k;
    return Math.min(1, (data[k]! * at.a + data[k + 1]! * at.b + data[k + n]! * at.c + data[k + n + 1]! * at.d) / full);
  }

  /** Bölge renkleri ortak boya tablosundadır. */
  get rockTint(): Texture { return paintUniforms.uRockTint.value; }
  get groundTint(): Texture { return paintUniforms.uGrassTint.value; }

  dispose(): void { for (const t of [this.textures.a, this.textures.b, this.textures.land]) t.dispose(); this.roads.dispose(); }
}
