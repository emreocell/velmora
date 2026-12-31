/** Bir karoda hangi bitki nerede biter? Sahneyi bilmeyen saf hesap: ana döngü de işçi de aynı kodu çalıştırır. */
import type { Terrain } from '../../contracts';
import { REGION_IDS } from '../../render/mood';
import { FLORA, type Grass, WILD_REGION } from './flora';
import type { LandLayer, LandMaps } from './land';

export type Look = 'stalk' | 'clump' | 'flower' | 'wild';
/** Ekilecek karo. `side`: bir kenardaki ekim yeri. `dry`: deniz altına ekilmez. */
export interface Bed { look: Look; tile: number; side: number; dry: boolean }
export interface Seeds { root: Float32Array; look: Uint8Array; slope: Int8Array }
/** Biten karo. low ve high: en alçak ve en yüksek kök. */
export interface Crop extends Seeds { count: number; low: number; high: number }

/** Harita karo başına bu aralıkla okunur, saplar arada karıştırır. Uzak halka kaba okur. */
const LATTICE = 0.8, LATTICE_FAR = 1.7, FAR_TILE = 20;
/** Yol üstündeki ot öbeği: yolun payı bundan çoksa, bu boyda lekelerin en gürü. */
export const TUFT = { path: 0.45, size: 0.8, rare: 0.8, height: 0.3, droop: 0.7 } as const;
/** Tarla öbek öbektir: bu boyda lekelerde ekin en çok şu orana kısalır. */
const WHEAT_PATCH = 4.5, WHEAT_LOW = 0.74;
/** Küme kartında yulaf payı azalır: bir kart birçok sapın yerini tutar. */
const CLUMP_OAT = 0.3;
/** Çiçek boyları bu ot boyuna göre çizildi (Altınova). */
const GRASS_BASE = 0.58;

const hash = (x: number, z: number, i: number): number => {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(z, 0x165667b1) ^ Math.imul(i, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Çiçek kümeleri için yumuşak leke 0..1. */
const patch = (x: number, z: number, scale: number, seed: number): number => {
  const u = x / scale, v = z / scale, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j;
  const s = f * f * (3 - 2 * f), t = g * g * (3 - 2 * g);
  const top = hash(i, j, seed) * (1 - s) + hash(i + 1, j, seed) * s, low = hash(i, j + 1, seed) * (1 - s) + hash(i + 1, j + 1, seed) * s;
  return top * (1 - t) + low * t;
};

const LAYERS = ['wheat', 'meadow', 'soil', 'road', 'moss', 'flower', 'rock', 'sand', 'snow', 'ash', ...REGION_IDS] as const satisfies readonly LandLayer[];
const FIRST_REGION = LAYERS.length - REGION_IDS.length, INDEX = Object.fromEntries(LAYERS.map((k, i) => [k, i])) as Record<LandLayer, number>;
/** Halka LAYERS'ın yalnız ilk şu kadarını okur: ot buğday, çayır, toprak, yol ve yosuna; yaban hepsine bakar. */
const NEEDS: Record<Look, number> = { stalk: 5, clump: 5, flower: 6, wild: FIRST_REGION };
/** Tek noktanın örtüsü; sırası LAYERS. */
const cover = new Float32Array(LAYERS.length), slope = { x: 0, z: 0, y: 0 };
const at = (k: (typeof LAYERS)[number]): number => cover[INDEX[k]]!;

/** Bir karonun düğümleri. */
export interface Sheet { n: number; step: number; x: number; z: number; size: number; values: Float32Array; heights: Float32Array; corners: Float32Array }
/** Karonun kaba harita kopyası: pahalı sorgular düğümlerde bir kez yapılır. */
export class Lattice {
  sheet: Sheet = { n: 0, step: 1, x: 0, z: 0, size: 1, values: new Float32Array(0), heights: new Float32Array(0), corners: new Float32Array(REGION_IDS.length * 4) };

  constructor(private readonly width: number) {}

  load(land: Pick<Terrain, 'heightAt'>, maps: LandMaps, x: number, z: number, size: number): void {
    const cells = Math.ceil(size / (size > FAR_TILE ? LATTICE_FAR : LATTICE)), n = cells + 1, { width, sheet } = this;
    sheet.n = n; sheet.size = size; sheet.step = size / cells; sheet.x = x; sheet.z = z;
    for (let c = 0; c < 4; c++) for (let r = 0; r < REGION_IDS.length; r++) sheet.corners[c * REGION_IDS.length + r] = maps.sample(REGION_IDS[r]!, x + (c % 2) * size, z + (c >> 1) * size);
    if (sheet.heights.length < n * n) { sheet.heights = new Float32Array(n * n); sheet.values = new Float32Array(n * n * width); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const px = x + i * sheet.step, pz = z + j * sheet.step, k = j * n + i;
      sheet.heights[k] = land.heightAt(px, pz);
      for (let c = 0; c < width; c++) sheet.values[k * width + c] = maps.sample(LAYERS[c]!, px, pz);
    }
  }

  /** İşçiye gidecek kopya; bellek devredilir. */
  copy(): Sheet { const { n, values, heights, corners, ...rest } = this.sheet; return { ...rest, n, values: values.slice(0, n * n * this.width), heights: heights.slice(0, n * n), corners: corners.slice() }; }

  /** `cover` ve `slope`u doldurur. */
  read(x: number, z: number): void {
    const { width, sheet } = this, { n, step, size, values, heights, corners } = sheet, R = REGION_IDS.length, u = (x - sheet.x) / step, v = (z - sheet.z) / step, i = Math.min(n - 2, Math.floor(u)), j = Math.min(n - 2, Math.floor(v)), f = u - i, g = v - j;
    const k = j * n + i, a = (1 - f) * (1 - g), b = f * (1 - g), c = (1 - f) * g, d = f * g;
    for (let q = 0, p = k * width; q < width; q++, p++) cover[q] = values[p]! * a + values[p + width]! * b + values[p + n * width]! * c + values[p + (n + 1) * width]! * d;
    const s = (x - sheet.x) / size, t = (z - sheet.z) / size;
    for (let q = 0; q < R; q++) cover[FIRST_REGION + q] = (corners[q]! * (1 - s) + corners[R + q]! * s) * (1 - t) + (corners[2 * R + q]! * (1 - s) + corners[3 * R + q]! * s) * t;
    const h00 = heights[k]!, h10 = heights[k + 1]!, h01 = heights[k + n]!, h11 = heights[k + n + 1]!;
    slope.y = h00 * a + h10 * b + h01 * c + h11 * d;
    slope.x = -((h10 - h00) * (1 - g) + (h11 - h01) * g) / step; slope.z = -((h01 - h00) * (1 - f) + (h11 - h10) * f) / step;
  }
}
const WILD_INDEX = REGION_IDS.indexOf(WILD_REGION as (typeof REGION_IDS)[number]), PLANTS = REGION_IDS.map((id) => FLORA[id]);
/** Bölge sınırında türler harmanlanır: her bitki kendi zarıyla bir bölge seçer. */
const regionOf = (dice: number): number => {
  for (let i = 0; i < REGION_IDS.length; i++) { dice -= cover[FIRST_REGION + i]!; if (dice < 0) return i; }
  return WILD_INDEX;
};

const smoothStep = (a: number, b: number, v: number): number => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const slopeByte = (v: number): number => Math.max(-127, Math.min(127, v * 127));

const picked = { column: 0, height: 0, width: 0, droop: 0 };

/** Dik kayada ot tutunmaz. */
const hold = (): number => smoothStep(1.05, 0.6, Math.hypot(slope.x, slope.z));

/** Bu noktada ne biter? height metre (en çok 1,6), width sütun eninin katı (en çok 2). */
function pick(x: number, z: number, s: number, r: number, look: Look): typeof picked | null {
  const region = regionOf((s * 57.3) % 1);
  if (look === 'wild') return pickWild(x, z, s, r, region);
  const wheat = at('wheat'), path = at('soil') + at('road');
  if (look === 'flower') return pickFlower(x, z, s, r, wheat, at('meadow'), path, PLANTS[region]!);
  const grass: Grass = PLANTS[region]!.grass, moss = at('moss'), meadow = (at('meadow') + moss * 0.5) * grass.dense, grown = (1 - Math.min(1, path * 1.6)) * hold();
  if (path > TUFT.path && at('wheat') < 0.5) {
    // Yolun ortasında ve kıyısında tek tük kuru ot öbeği.
    if (look === 'clump' || patch(x, z, TUFT.size, 33) < TUFT.rare || r > 0.7) return null;
    picked.column = 6 + (Math.floor(s * 997) % 2); picked.height = TUFT.height * (0.6 + 0.7 * s); picked.width = 0.9; picked.droop = TUFT.droop;
    return picked;
  }
  if (r > (wheat + meadow) * grown) return null;
  const clump = look === 'clump', isWheat = s < wheat / (wheat + meadow + 1e-4), vary = 0.85 + 0.3 * hash(Math.floor(x * 97), Math.floor(z * 97), 3);
  if (isWheat) { picked.column = clump ? Math.floor(s * 997) % 4 : Math.floor(s * 997) % 5; picked.height = 1.12 * vary * (0.72 + 0.28 * grown) * (WHEAT_LOW + (1 - WHEAT_LOW) * smoothStep(0.2, 0.75, patch(x, z, WHEAT_PATCH, 21))); picked.width = clump ? 0.92 : 1; picked.droop = clump ? 0.3 : 0.45 + 0.55 * r; return picked; }
  const oat = (s * 31) % 1 < grass.oat * (clump ? CLUMP_OAT : 1), short = 1 - 0.45 * moss;
  picked.column = clump ? (oat ? 4 : 6) + (Math.floor(s * 997) % 2) : oat ? 5 : 6 + (Math.floor(s * 997) % 2);
  picked.height = grass.height * (oat ? 1.48 : 0.52 + 0.48 * Math.min(1, meadow)) * short * vary * (0.4 + 0.6 * grown); picked.width = (clump ? 0.74 : oat ? 0.87 : 1) * grass.width; picked.droop = oat ? 0.5 : grass.droop;
  return picked;
}

/** Bölgenin kendi yer bitkisi: eğrelti, mantar, yosun yastığı, kıyı otu, kül otu, kırağılı ot, papatya. */
function pickWild(x: number, z: number, s: number, r: number, region: number): typeof picked | null {
  const bare = Math.min(1, (at('soil') * 0.6 + at('road')) * 1.8);
  for (const w of PLANTS[region]!.wild) {
    let here = 0;
    for (const layer of w.on) here = Math.max(here, at(layer as (typeof LAYERS)[number]));
    if (here === 0) continue;
    r -= w.chance * here * (1 - bare) * hold() * smoothStep(0.4, 0.68, patch(x, z, w.patch, 11 + w.tile));
    if (r >= 0) continue;
    const size = 0.72 + 0.5 * s;
    picked.column = w.tile; picked.height = w.height * size; picked.width = w.width * size; picked.droop = 0.08;
    return picked;
  }
  return null;
}

/** Türler lekeler hâlinde biter; yol kenarı en zengin yerdir. */
function pickFlower(x: number, z: number, s: number, r: number, wheat: number, meadow: number, path: number, { bloom, flowers, grass }: (typeof PLANTS)[number]): typeof picked | null {
  if (!flowers) return null;
  const bare = path > 0.42, edge = Math.min(1, path * 5) * (bare ? 0 : 1), rich = bare ? 0 : (0.12 * wheat + 0.75 * meadow + 0.5 * edge) * (0.3 + 0.7 * at('flower'));
  // En sık leke bile yetmiyorsa lekeler hiç hesaplanmaz.
  if (r > (rich + 0.03 * meadow) * flowers) return null;
  const red = patch(x, z, 7, 1), blue = patch(x, z, 6, 2), white = patch(x, z, 5, 3), rare = patch(x, z, 9, 4);
  if (r > (rich * smoothStep(0.45, 0.85, Math.max(red, blue, white)) + (bare ? 0 : 0.03 * meadow)) * flowers) return null;
  const scores = [red * 1.32 * bloom[0], blue * 0.98 * bloom[1], white * (0.7 + 0.5 * meadow) * bloom[2], rare * 0.95 * (meadow + edge * 0.4) * bloom[3]];
  const best = scores.indexOf(Math.max(...scores)), odd = Math.floor(s * 991) % 2;
  picked.column = [0 + odd, 2 + odd, 4 + (s > 0.8 ? 3 : 0), 5 + odd][best]!;
  picked.height = [0.86, 0.94, 0.52, 0.74][best]! * (0.8 + 0.35 * s) * (wheat > 0.5 ? 1.32 : Math.min(1, 0.45 + (0.55 * grass.height) / GRASS_BASE)); picked.width = 1 + 0.2 * s; picked.droop = 0.12;
  return picked;
}

export const makeSeeds = (n: number): Seeds => ({ root: new Float32Array(n * 4), look: new Uint8Array(n * 4), slope: new Int8Array(n * 2) });

/** Karoyu satır satır eker; süre biterse kaldığı satırdan sürer. */
export class Sower {
  readonly lattice: Lattice;
  count = 0;
  low = 0;
  high = 0;
  private row = 0;
  private cx = 0;
  private cz = 0;
  private into!: Seeds;

  constructor(private readonly bed: Bed) { this.lattice = new Lattice(NEEDS[bed.look]); }

  start(cx: number, cz: number, into: Seeds): void { this.cx = cx; this.cz = cz; this.into = into; this.row = this.count = 0; this.low = Infinity; this.high = -Infinity; }

  /** Karo bittiyse true. */
  sow(deadline: number): boolean {
    const { cx, cz, into } = this, { tile, side, look, dry } = this.bed, step = tile / side, salt = side * 7919;
    for (; this.row < side; this.row++) {
      if (this.row > 0 && performance.now() > deadline) return false;
      for (let i = 0; i < side; i++) {
        const j = this.row, id = salt + j * side + i, r = hash(cx, cz, id), q = hash(cx, cz, id + 500009), s = hash(cx, cz, id + 900001);
        const x = cx * tile + (i + r) * step, z = cz * tile + (j + q) * step;
        this.lattice.read(x, z);
        if (dry && slope.y < 0) continue;
        const kind = pick(x, z, s, hash(cx, cz, id + 1300021), look), n = this.count;
        if (!kind) continue;
        const p = n * 4;
        into.root[p] = x; into.root[p + 1] = slope.y; into.root[p + 2] = z; into.root[p + 3] = s;
        into.look[p] = kind.column * 32; into.look[p + 1] = Math.min(255, kind.height * 159);
        into.look[p + 2] = Math.min(255, kind.width * 127); into.look[p + 3] = kind.droop * 255;
        into.slope[n * 2] = slopeByte(slope.x); into.slope[n * 2 + 1] = slopeByte(slope.z);
        this.low = Math.min(this.low, slope.y); this.high = Math.max(this.high, slope.y); this.count++;
      }
    }
    return true;
  }
}

/** İşçiye verilen karo ve dönen ekin. */
export interface Order { id: number; bed: Bed; cx: number; cz: number; sheet: Sheet }
export interface Harvest extends Crop { id: number }

const sowers = new Map<string, { sower: Sower; seeds: Seeds }>();
export function grow({ id, bed, cx, cz, sheet }: Order): Harvest {
  const key = `${bed.look} ${bed.tile} ${bed.side} ${bed.dry}`;
  let kept = sowers.get(key);
  if (!kept) sowers.set(key, kept = { sower: new Sower(bed), seeds: makeSeeds(bed.side ** 2) });
  const { sower, seeds } = kept;
  sower.lattice.sheet = sheet; sower.start(cx, cz, seeds); sower.sow(Infinity);
  const { count, low, high } = sower;
  return { id, count, low, high, root: seeds.root.slice(0, count * 4), look: seeds.look.slice(0, count * 4), slope: seeds.slope.slice(0, count * 2) };
}
