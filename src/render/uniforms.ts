/** Bütün boyalı malzemelerin paylaştığı canlı değerler. Nesneler paylaşılır, kopyalanmaz. */
import { Color, DataTexture, DepthTexture, LessEqualCompare, LinearFilter, Matrix4, RedFormat, RepeatWrapping, SRGBColorSpace, type Texture, Vector2, Vector3, Vector4 } from 'three';

const blank = (r: number, g: number, b: number, a: number): DataTexture => {
  const t = new DataTexture(new Uint8Array([r, g, b, a]), 1, 1);
  t.needsUpdate = true;
  return t;
};
const blankShadow = (): DepthTexture => {
  const t = new DepthTexture(1, 1);
  t.compareFunction = LessEqualCompare; t.minFilter = t.magFilter = LinearFilter; t.needsUpdate = true;
  return t;
};
const EMPTY = blank(0, 0, 0, 0), REST = blank(128, 128, 128, 128);
/** Altınova'nın ot ve kaya tonu (sRGB #7e8b3b, #a39896); bölge haritası bağlanana kadar geçerlidir. */
const GRASS = blank(126, 139, 59, 255), ROCK = blank(163, 152, 150, 0);
GRASS.colorSpace = ROCK.colorSpace = SRGBColorSpace;
export const CASCADES = 3;
/** Gürültü düğümlerinin yinelenme aralığı. */
export const LATTICE_SIZE = 256;
const nodes = new Uint8Array(LATTICE_SIZE ** 2);
/** Gürültü düğümünün değeri, 0..1; ekran kartındakiyle aynıdır. */
export const latticeAt = (i: number, j: number): number => nodes[(j & (LATTICE_SIZE - 1)) * LATTICE_SIZE + (i & (LATTICE_SIZE - 1))]! / 255;
const lattice = (): DataTexture => {
  const d = nodes, t = new DataTexture(d, LATTICE_SIZE, LATTICE_SIZE, RedFormat);
  for (let i = 0; i < d.length; i++) { let h = Math.imul(i ^ 0x5bd1e995, 0x27d4eb2d); h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); d[i] = (h ^ (h >>> 16)) & 255; }
  t.wrapS = t.wrapT = RepeatWrapping; t.minFilter = t.magFilter = LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
};

export const makeUniforms = () => ({
  uTime: { value: 0 },
  /** Işığa doğru birim vektör (güneş ya da ay). */ uSunDir: { value: new Vector3(0, 1, 0) },
  /** Diskin gerçek yönü; sis ve gökyüzü bunu kullanır. */ uSunDisc: { value: new Vector3(0, 1, 0) },
  uSunColor: { value: new Color(3, 2.6, 2) },
  uAmbientSky: { value: new Color(0.4, 0.45, 0.7) },
  uAmbientGround: { value: new Color(0.3, 0.25, 0.2) },
  uShadowTint: { value: new Color('#2b3158') },
  uFogColor: { value: new Color() },
  uFogSun: { value: new Color() },
  /** Göğün rengi: tepe, orta, ufuk, güneş yanı. Kubbe, sudaki yansıma ve uzağın eridiği renk aynı yerden gelir. */
  uSkyTop: { value: new Color() }, uSkyMid: { value: new Color() }, uSkyEdge: { value: new Color() }, uSkyGlow: { value: new Color() },
  /** Uzak nesnenin göğe karışmaya başladığı ve bittiği yer (m), fırtınanın ufku kapatması. */ uFogFar: { value: new Vector3(1500, 3800, 0) },
  /** Bulut denizi: elips merkezi xz, yarıçapları; w üstü (m). */ uCloudSea: { value: new Vector4(0, 0, 1, 1) }, uCloudTop: { value: -1e4 },
  /** x yoğunluk, y yükseklik azalması, z taban yüksekliği, w en çok örtme */ uFogShape: { value: new Vector4(0.00075, 0.016, 0, 0.94) },
  /** xy yön (xz düzlemi), z şiddet, w birikmiş yol */ uWind: { value: new Vector4(1, 0, 0.6, 0) },
  /** rgb, çakma şiddeti a */ uFlash: { value: new Vector4(0.8, 0.75, 1, 0) },
  /** xz çakmanın yeri */ uFlashAt: { value: new Vector2() },
  uWet: { value: 0 },
  /** Mantar ve kor gibi kendi ışığı olanların gücü. */ uGlow: { value: 0 },
  uBrush: { value: REST as Texture },
  /** Kor damarında merkez hücrenin komşu sıraları. */ uVeinRadius: { value: 1 },
  /** `vnoise`in düğümleri. */ uLattice: { value: lattice() as Texture },
  /** Arazinin kendi gölgesi: R gölge tavanı (m), G gölgeyi atana uzaklık. */ uLandShade: { value: EMPTY as Texture },
  /** xy başlangıç, z 1/boy; 0 kapalı */ uLandShadeAt: { value: new Vector3(0, 0, 0) },
  /** Sürüklenen bulut gölgesi: xy kayma (m), z güç */ uCloudShade: { value: new Vector3(0, 0, 0) },
  uCsm: { value: Array.from({ length: CASCADES }, blankShadow) as Texture[] },
  uCsmMatrix: { value: Array.from({ length: CASCADES }, () => new Matrix4()) },
  /** Kademelerin bittiği uzaklık; gölge haritası yokken 0. */ uCsmFar: { value: new Vector3() },
  /** Kademelerin metre cinsinden piksel boyu. */ uCsmTexel: { value: new Vector3(0.02, 0.06, 0.2) },
  /** Metre başına doku payı. */ uCsmUv: { value: new Vector3(0.03, 0.01, 0.003) },
  /** Bölgenin ot ve kaya tonu (rgb); kayada a = iç kor. */ uGrassTint: { value: GRASS as Texture }, uRockTint: { value: ROCK as Texture },
  /** xy başlangıç, z 1/boy */ uTintAt: { value: new Vector3(0, 0, 0) },
  uMarks: { value: EMPTY as Texture },
  /** xy başlangıç, z 1/boy */ uMarksAt: { value: new Vector3(0, 0, 0) },
  /** RG yatış (m), BA hız; bkz. BendField */ uBend: { value: EMPTY as Texture },
  uBendAt: { value: new Vector3(0, 0, 0) },
});
export type PaintUniforms = ReturnType<typeof makeUniforms>;
/** Tek sahne çizildiği için tek kopya; malzemeler oluşturulurken bunu bağlar. */
export const paintUniforms: PaintUniforms = makeUniforms();
