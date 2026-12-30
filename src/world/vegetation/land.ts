/** Arazinin karışım haritalarına açılan kapı. Bitki yerleşimi, zemin boyası ve bölge havası aynı kaynaktan okur. */
import { ClampToEdgeWrapping, DataTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace, Color } from 'three';
import type { RegionId } from '../../contracts';
import { REGION_IDS, type RegionSampler } from '../../render/mood';
import { paintUniforms } from '../../render/uniforms';
import { FLORA, WILD_REGION } from './flora';

export const LAND_LAYERS = ['meadow', 'wheat', 'soil', 'rock', 'sand', 'snow', 'ash', 'moss', 'road', 'wet', 'ao', 'shore', 'depth', 'tree', 'rocks', 'flower'] as const;
export type LandLayer = (typeof LAND_LAYERS)[number] | RegionId;
export interface LandMaps { /** 0..1 */ sample(layer: LandLayer, x: number, z: number): number }
export type LandPoint = Record<LandLayer, number>;

/** Tek noktayı bütün katmanlarıyla dolduran işlevi haritaya çevirir; aynı noktaya art arda sorulan katmanlar bir kez hesaplanır. */
export function pointMaps(fill: (x: number, z: number, out: LandPoint) => void): LandMaps {
  const point = Object.fromEntries([...LAND_LAYERS, ...REGION_IDS].map((k) => [k, 0])) as LandPoint;
  let px = NaN, pz = NaN;
  return { sample: (layer, x, z) => { if (x !== px || z !== pz) { px = x; pz = z; fill(x, z, point); } return point[layer]; } };
}
export const regionSampler = (maps: LandMaps): RegionSampler => (x, z, out) => { REGION_IDS.forEach((id, i) => { out[i] = maps.sample(id, x, z); }); };

/** a: buğday, toprak, kaya, kum. b: kar, kül, yosun, yol. land: ıslaklık, açıklık, kıyı uzaklığı, derinlik. x, z sol üst köşe. */
export interface LandTextures { a: DataTexture; b: DataTexture; land: DataTexture; x: number; z: number; size: number }
const PACK = { a: ['wheat', 'soil', 'rock', 'sand'], b: ['snow', 'ash', 'moss', 'road'], land: ['wet', 'ao', 'shore', 'depth'] } as const;

const byte = (v: number): number => Math.max(0, Math.min(255, Math.round(v * 255)));
const finish = (data: Uint8Array<ArrayBuffer>, res: number): DataTexture => {
  const t = new DataTexture(data, res, res);
  t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.wrapS = t.wrapT = ClampToEdgeWrapping; t.anisotropy = 4; t.needsUpdate = true;
  return t;
};

export function bakeLand(maps: LandMaps, x: number, z: number, size: number, res: number): LandTextures {
  const keys = ['a', 'b', 'land'] as const, data = keys.map(() => new Uint8Array(res * res * 4));
  for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {
    const px = x + ((i + 0.5) / res) * size, pz = z + ((j + 0.5) / res) * size, at = (j * res + i) * 4;
    keys.forEach((k, n) => PACK[k].forEach((layer, c) => { data[n]![at + c] = byte(maps.sample(layer, px, pz)); }));
  }
  const [a, b, land] = data.map((d) => finish(d, res)) as [DataTexture, DataTexture, DataTexture];
  return { a, b, land, x, z, size };
}

/** Otun ve kayanın orta tonu; heat kayanın içindeki kor. Ot dokusunun alfası sıklıktır: seyrek otun dibi açık kalır. İlk satır bölgeler arası toprak. */
const LOOKS: Record<RegionId | 'wild', { grass: string; rock: string; heat?: number }> = {
  wild: { grass: '#7d8f3e', rock: '#a39896' }, goldenfield: { grass: '#7e8b3b', rock: '#a39896' }, observatory: { grass: '#7f9c42', rock: '#b0a596' },
  mirrorcove: { grass: '#8b9e4c', rock: '#cbb596' }, windteeth: { grass: '#7d9450', rock: '#d6c3a0' }, rootlibrary: { grass: '#5f7a30', rock: '#666f66' },
  froststrait: { grass: '#8a93a2', rock: '#8492b4' }, ashcrown: { grass: '#6b6250', rock: '#6d5550', heat: 1 },
};

/** Bölge renklerini iki küçük dokuya yazar ve bütün boyalı malzemelere bağlar. Dönen işlev dokuları bırakır. */
export function bindRegionTints(maps: LandMaps, x: number, z: number, size: number, res = 160): () => void {
  const grass = new Uint8Array(res * res * 4), rock = new Uint8Array(res * res * 4), rgb = { r: 0, g: 0, b: 0 };
  const table = (['wild', ...REGION_IDS] as const).map((id) => ({ grass: new Color(LOOKS[id].grass), rock: new Color(LOOKS[id].rock), heat: LOOKS[id].heat ?? 0, dense: Math.min(1, FLORA[id === 'wild' ? WILD_REGION : id].grass.height / 0.58) })), weight = new Float32Array(table.length), c = new Color();
  for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {
    const px = x + ((i + 0.5) / res) * size, pz = z + ((j + 0.5) / res) * size, at = (j * res + i) * 4;
    let sum = 0, heat = 0, dense = 0;
    REGION_IDS.forEach((id, n) => { weight[n + 1] = maps.sample(id, px, pz); sum += weight[n + 1]!; });
    weight[0] = Math.max(0, 1 - sum); sum = Math.max(1, sum);
    for (const [out, key] of [[grass, 'grass'], [rock, 'rock']] as const) {
      c.setRGB(0, 0, 0); table.forEach((t, n) => { const w = weight[n]! / sum, q = t[key]; c.r += q.r * w; c.g += q.g * w; c.b += q.b * w; });
      c.getRGB(rgb, SRGBColorSpace); out.set([byte(rgb.r), byte(rgb.g), byte(rgb.b), 255], at);
    }
    table.forEach((t, n) => { heat += (t.heat * weight[n]!) / sum; dense += (t.dense * weight[n]!) / sum; });
    rock[at + 3] = byte(heat); grass[at + 3] = byte(dense);
  }
  const textures = [finish(grass, res), finish(rock, res)], u = paintUniforms, before = { grass: u.uGrassTint.value, rock: u.uRockTint.value };
  for (const t of textures) t.colorSpace = SRGBColorSpace;
  u.uGrassTint.value = textures[0]!; u.uRockTint.value = textures[1]!; u.uTintAt.value.set(x, z, 1 / size);
  return () => { u.uGrassTint.value = before.grass; u.uRockTint.value = before.rock; u.uTintAt.value.set(0, 0, 0); textures.forEach((t) => t.dispose()); };
}
