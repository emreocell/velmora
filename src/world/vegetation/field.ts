/** Buğday, çayır otu, kır çiçekleri ve bölge yer bitkileri. Kamera çevresinde halka halka karolar; her halka bir ayrıntı düzeyi. */
import { BufferAttribute, BufferGeometry, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Sphere, type Texture, Vector3, Vector4 } from 'three';
import type { GameContext, Quality, System } from '../../contracts';
import { FOG, LIGHT, NOISE, SHADOW, WIND } from '../../render/glsl';
import { paintUniforms } from '../../render/uniforms';
import { REGION_IDS } from '../../render/mood';
import { FLORA, type Grass, WILD_REGION } from './flora';
import type { LandLayer, LandMaps } from './land';
import { JUMP } from './nearby';
import { TONES } from './tones';

/** Kendi ışığı olan yaban.webp karoları. */
const MUSHROOM = 2, CINDER = 5;
/** Kırağılı ot, buz izi değmiş gibi ağarır. */
const FROSTED = 6;

const VERTEX = /* glsl */`
attribute vec4 aRoot; attribute vec4 aLook; attribute vec2 aSlope;
uniform vec4 uRange; uniform vec2 uAtlas; uniform sampler2D uBend; uniform vec3 uBendAt; uniform sampler2D uBrush;
varying vec2 vUv2; varying vec3 vWorld; varying vec3 vN; varying vec4 vShade; varying vec4 vMark; varying vec3 vGold; varying vec3 vGreen; varying vec3 vGlow;
${NOISE}${WIND}${LIGHT}${SHADOW}${TONES}
const float RING_DRIFT = .4;
/** Ekran kenarında sapın boyuna ve enine eklenen pay, metre. */
const float REACH = .2;
/** Yanık, kırağı ve kesik izinin kenarındaki dağınıklık, metre. */
const float FRAY = 1.6;
/** Atlas sütunu -> uv. Tek saplar 1/16 en tam boy; kümeler 1/8 en yarım boy. */
vec2 atlasUv(float k, vec2 q){
  #ifdef WILD
    return vec2((mod(k, 4.) + q.x) * .25, (q.y + 1. - floor(k / 4.)) * .5);
  #elif defined(COLOR)
    return vec2((k + q.x) / 8., q.y);
  #elif defined(CLUMP)
    return vec2(.5 + (mod(k, 4.) + q.x) / 8., (q.y + 1. - floor(k / 4.)) * .5);
  #else
    return vec2((k + q.x) / 16., q.y);
  #endif
}
void main(){
  vec3 root = aRoot.xyz; float seed = aRoot.w, h = position.y; vec3 toCam = cameraPosition - root; float dist = length(toCam);
  float a = fract(seed * 7.31), b = fract(seed * 13.7), c = fract(seed * 29.3);
  // Komşu halkalar aynı bantta biri büyürken öteki küçülerek yer değiştirir.
  // Bant dünyaya bağlı öbeklerle ileri geri kayar, kameranın çevresinde çember çizmez; kayma hep içeri doğrudur, karo menzili aşılmaz.
  float far = dist * (1. + RING_DRIFT * (.5 + .25 * (sin(root.x * .23 + 2. * sin(root.z * .11)) + sin(root.z * .19))));
  float grow = (uRange.y > 0. ? smoothstep(uRange.x, uRange.y, far + (a - .5) * (uRange.y - uRange.x)) : 1.) * smoothstep(uRange.w, uRange.z, far + (b - .5) * (uRange.w - uRange.z) * .6);
  // Ekranın dışında kalan sap hiç işlenmez: karo kabaca elenir, asıl yük kenardaki karolardadır.
  vec4 clip = projectionMatrix * viewMatrix * vec4(root, 1.); vec2 beyond = abs(clip.xy) - clip.w - (aLook.y * 1.6 + aLook.z * uAtlas.x + REACH) * (1. + vec2(projectionMatrix[0][0], projectionMatrix[1][1]));
  // Denizin altında ot bitmez.
  if (grow < .02 || root.y < 0. || max(beyond.x, beyond.y) > 0.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  // İzin kenarı bitkinin kendi zarıyla dişlenir; gürültü okunmaz.
  vec2 trace = (root.xz + (vec2(a, c) - .5) * FRAY - uMarksAt.xy) * uMarksAt.z;
  vec4 m = uMarksAt.z == 0. || trace != clamp(trace, 0., 1.) ? vec4(0) : textureLod(uMarks, trace, 0.); float cut = smoothstep(.15, .45, m.b), burnt = smoothstep(.1, .55, m.r + (c - .5) * .2), frost = smoothstep(.08, .5, m.g);
  float keep = 1. - max(cut * (.76 + .1 * c), burnt * (.45 + .4 * b)), H = aLook.y * 1.6 * grow, t = h * keep;

  // Ekin sık durur: tek tek dağılmaz, rüzgâr bandıyla birlikte yatar.
  float tile = floor(aLook.x * 8. + .5), corn = CORN;
  float g = gust(root.xz), strength = uWind.z; vec2 across = vec2(-uWind.y, uWind.x);
  vec2 lean = (vec2(a, c) - .5) * SPLAY * (1. - corn * .45) + uWind.xy * strength * (g * mix(.46, .54, corn) + .04);
  lean += (uWind.xy * sin(uTime * (2.1 + b) + root.x * .9 + seed * 40.) * .5 + across * sin(uTime * (2.9 + a) + root.z * 1.1 + seed * 60.) * .35) * (.05 + .13 * g * strength);
  vec2 bu = (root.xz - uBendAt.xy) * uBendAt.z;
  vec2 push = bu.x > 0. && bu.y > 0. && bu.x < 1. && bu.y < 1. ? textureLod(uBend, bu, 0.).xy : vec2(0);
  lean = lean * (1. - .8 * min(1., length(push))) * (1. - frost * .75) + push;
  float bend = min(length(lean), 1.42) + 1e-3; vec2 way = lean / length(lean + 1e-5);
  // Sabit eğrilikli yay: boy korunur, uç aşağı sarkar.
  float arc = bend * t + aLook.w * mix(.75, 1.25, corn) * smoothstep(.45, 1., t), k = max(arc, 1e-3);
  vec3 at = root + vec3(0, H * t * sin(k) / k, 0); at.xz += way * H * t * (1. - cos(k)) / k; at.y -= .07;

  vec3 along = normalize(vec3(way.x * sin(arc), cos(arc), way.y * sin(arc)));
  float yaw = (c - .5) * uAtlas.y; vec3 face = normalize(vec3(toCam.x * cos(yaw) - toCam.z * sin(yaw), toCam.y * .35, toCam.x * sin(yaw) + toCam.z * cos(yaw)));
  vec3 side = normalize(cross(along, face)); float width = aLook.z * 2. * uAtlas.x * grow * (a > .5 ? 1. : -1.);
  at += side * position.x * width;

  vec3 up = normalize(vec3(aSlope.x, 1., aSlope.y));
  vN = normalize(up * .85 + side * position.x * 1.5 * sign(width) + face * .28 + along * .2);
  vUv2 = atlasUv(tile, vec2(position.x + .5, t));
  float shade = sunShadowVertex(root + vec3(0, H * .55, 0) + side * position.x * width, dist);
  float tone = textureLod(uBrush, root.xz * .055, 1.5).g + textureLod(uBrush, root.xz * .017 + .3, 2.).g - 1.;
  vShade = vec4(shade, t, g * strength, tone);
  vMark = vec4(burnt, frost, cut, dist);
  vGold = wheatTone(root.xz); vGreen = meadowTone(root.xz);
  #ifndef COLOR
    // Yol üstündeki öbek kurudur.
    if (tile > 5.5 && aLook.w > DRY) vGreen = mix(vGreen, vGold * vec3(1., .92, .8), .75);
  #endif
  // Seyrek ve kısa bitkinin dibi karanlık kalmaz: z açıklık payı.
  vGlow = vec3(0, 0, 1. - smoothstep(.5, 1., grassDepth(root.xz)));
  #ifdef WILD
    vGlow = vec3(step(abs(tile - ${MUSHROOM}.), .5), step(abs(tile - ${CINDER}.), .5), max(vGlow.z, .55)); if (abs(tile - ${FROSTED}.) < .5) vMark.y = max(vMark.y, .85);
  #elif defined(CLUMP)
    vGold = mix(vGold, vGreen * 1.7, step(3.5, tile) * .7);
  #endif
  vWorld = at; gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
}`;

const FRAGMENT = /* glsl */`
uniform sampler2D uAtlasMap;
varying vec2 vUv2; varying vec3 vWorld; varying vec3 vN; varying vec4 vShade; varying vec4 vMark; varying vec3 vGold; varying vec3 vGreen; varying vec3 vGlow;
${LIGHT}${FOG}
uniform float uTime, uGlow;
void main(){
  vec4 x = texture2D(uAtlasMap, vUv2); float dist = vMark.w, t = vShade.y;
  // Uzak mip'lerde ince sap silinmesin diye örtme güçlenir.
  float a = x.a * (1. + smoothstep(6., 60., dist) * .9);
  #ifdef WILD
    float across = fract(vUv2.x * 4.) * 2. - 1., foot = .13 * across * across + .03 * sin(across * 19. + vShade.w * 9.);
    a *= smoothstep(foot, foot + .05, t);
  #elif defined(CLUMP)
    // Kümenin dibi kavisli ve dişlidir; kart toprağa düz bir çizgiyle oturmaz.
    float across = fract(vUv2.x * 8.) * 2. - 1., foot = .16 * across * across + .05 * sin(across * 23. + vShade.w * 9.) + .04 * sin(across * 57.);
    a *= smoothstep(foot, foot + .1, t);
  #endif
  #ifdef SOFT
    a = clamp((a - .42) / max(fwidth(a), .001) + .5, 0., 1.); if (a < .02) discard;
  #else
    if (a < .42) discard;
  #endif
  vec3 v = normalize(cameraPosition - vWorld), n = normalize(vN);
  #ifdef COLOR
    vec3 albedo = pow(x.rgb, vec3(2.2)) * WILD_GAIN; float leafy = .55;
  #else
    vec3 albedo = mix(vGreen * vec3(1.15, 1.25, 1.), vGold * 1.12, smoothstep(.25, .85, x.g)) * (.16 + 1.42 * pow(x.r, 1.35)); float leafy = 1.;
  #endif
  albedo *= 1. + vShade.w * .55; albedo = mix(albedo, albedo * vec3(1.14, .96, .8), clamp(vShade.w * 1.6, -.5, .8));
  // Yukarıdan bakınca küme zemine karışır; koyu dibi leke gibi durmaz.
  float above = smoothstep(.22, .6, v.y) * smoothstep(14., 45., dist);
  albedo = mix(albedo, mix(vGreen, vGold * .8, smoothstep(.25, .85, x.g)), above * .92);
  float sheen = smoothstep(3., 40., dist);
  albedo *= mix(vec3(1.), mix(vec3(.76, .72, .78), vec3(1.2, 1.18, 1.1), min(1., vShade.z * 1.3)), sheen * smoothstep(.2, .7, t));
  albedo = mix(albedo, albedo * 1.2 + vec3(.05, .032, .01), vShade.z * .5 * smoothstep(.4, 1., t));
  albedo = mix(albedo, vec3(.024, .017, .02), vMark.x); albedo = mix(albedo, vec3(.4, .55, .8) * (.4 + x.r), vMark.y * (.35 + .4 * t));
  albedo = mix(albedo, albedo * vec3(1.15, 1.1, .8), vMark.z);
  albedo *= mix(1., .68, uWet) * .87;
  float ao = mix(mix(.55, .85, vGlow.z), 1., smoothstep(0., .72, t + vMark.z * .5)), deep = max(vGlow.z * .75, smoothstep(.12, .66, t + smoothstep(12., 60., dist) * .42 + vMark.z * .4)); ao = mix(ao, 1., above * .8); deep = mix(deep, 1., above * .8);
  float lit = mix(paintRamp(dot(n, uSunDir) * 1.1 + .12, (x.r - .5) * .7), .72, .35) * vShade.x * deep;
  float through = pow(max(0., dot(-v, uSunDir) * .5 + .5), 4.) * vShade.x * deep * leafy * .62;
  vec3 c = paintLight(albedo, n, v, lit, ao, .5 * deep, through);
  c += flashLight(albedo, n, vWorld) * deep;
  #ifdef WILD
    // Kırağı ışığı kar gibi dağıtır.
    c += vec3(.5, .58, .72) * (uAmbientSky + uSunColor * .12) * x.r * vMark.y * t * .8;
    c += (vGlow.x * vec3(.25, 1.5, .85) * smoothstep(.5, .95, x.g) + vGlow.y * vec3(3., .7, .1) * smoothstep(.3, .55, x.r - x.g)) * (.25 + uGlow * (.8 + .3 * sin(uTime * 1.1 + vGold.x * 90.)));
  #endif
  gl_FragColor = vec4(paintFog(c, vWorld), a);
}`;

interface RingSpec {
  /** Halkanın belirdiği ve bittiği uzaklıklar. */ range: readonly [number, number, number, number];
  tile: number; perSquare: number; segments: number; look: 'stalk' | 'clump' | 'flower' | 'wild';
  /** Atlas sütununun metre eni ve kameradan sapma açısı. */ width: number; turn: number;
}
const RINGS: Record<Quality, readonly RingSpec[]> = {
  ultra: [
    { range: [0, 0, 26, 34], tile: 5, perSquare: 74, segments: 7, look: 'stalk', width: 0.13, turn: 1.6 },
    { range: [24, 34, 95, 120], tile: 13, perSquare: 14, segments: 4, look: 'clump', width: 0.56, turn: 1.1 },
    { range: [90, 120, 380, 480], tile: 43, perSquare: 2.5, segments: 2, look: 'clump', width: 1.05, turn: 0.7 },
    { range: [0, 0, 110, 150], tile: 14, perSquare: 5, segments: 6, look: 'flower', width: 0.2, turn: 0.9 },
    { range: [0, 0, 130, 190], tile: 16, perSquare: 2.4, segments: 4, look: 'wild', width: 1, turn: 0.6 },
  ],
  high: [
    { range: [0, 0, 11, 15], tile: 5, perSquare: 58, segments: 7, look: 'stalk', width: 0.13, turn: 1.6 },
    { range: [10, 15, 42, 54], tile: 13, perSquare: 10, segments: 4, look: 'clump', width: 0.56, turn: 1.1 },
    { range: [40, 54, 165, 215], tile: 43, perSquare: 1.9, segments: 2, look: 'clump', width: 1.05, turn: 0.7 },
    { range: [0, 0, 48, 66], tile: 14, perSquare: 4.4, segments: 6, look: 'flower', width: 0.2, turn: 0.9 },
    { range: [0, 0, 62, 92], tile: 16, perSquare: 2, segments: 4, look: 'wild', width: 1, turn: 0.6 },
  ],
  mid: [
    { range: [0, 0, 8, 12], tile: 5, perSquare: 46, segments: 6, look: 'stalk', width: 0.135, turn: 1.6 },
    { range: [7, 12, 34, 44], tile: 12, perSquare: 6, segments: 3, look: 'clump', width: 0.6, turn: 1.1 },
    { range: [32, 44, 130, 170], tile: 40, perSquare: 1, segments: 2, look: 'clump', width: 1.25, turn: 0.7 },
    { range: [0, 0, 36, 50], tile: 13, perSquare: 3.6, segments: 5, look: 'flower', width: 0.2, turn: 0.9 },
    { range: [0, 0, 48, 70], tile: 16, perSquare: 1.6, segments: 3, look: 'wild', width: 1.05, turn: 0.6 },
  ],
  low: [
    { range: [0, 0, 5, 8], tile: 4, perSquare: 34, segments: 5, look: 'stalk', width: 0.14, turn: 1.6 },
    { range: [4, 8, 24, 32], tile: 10, perSquare: 8, segments: 3, look: 'clump', width: 0.66, turn: 1.1 },
    { range: [22, 32, 80, 110], tile: 30, perSquare: 1.7, segments: 1, look: 'clump', width: 1.5, turn: 0.7 },
    { range: [0, 0, 24, 34], tile: 11, perSquare: 1.5, segments: 4, look: 'flower', width: 0.2, turn: 0.9 },
    { range: [0, 0, 32, 46], tile: 16, perSquare: 1.1, segments: 2, look: 'wild', width: 1.15, turn: 0.6 },
  ],
};
/** Bir güncellemede karolara en çok bu kadar milisaniye harcanır; yarım kalan karo sonraki karede sürer. Kamera sıçrayınca hepsi birden kurulur. */
const BUILD_MS = 0.55;
/** Telefonda ışınlanınca yakından uzağa birkaç karede doldur. */
const JUMP_MS = 8, ULTRA_FILL_MS = 3;
/** Harita karo başına bu aralıkla okunur, saplar arada karıştırır. Uzak halka kaba okur. */
const LATTICE = 0.8, LATTICE_FAR = 1.7, FAR_TILE = 20;
const TALLEST = 1.7;
/** Yol üstündeki ot öbeği: yolun payı bundan çoksa, bu boyda lekelerin en gürü. */
const TUFT = { path: 0.45, size: 0.8, rare: 0.8, height: 0.3, droop: 0.7 } as const;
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

function ribbon(segments: number): BufferGeometry {
  const pos: number[] = [], index: number[] = [];
  for (let i = 0; i <= segments; i++) {
    pos.push(-0.5, i / segments, 0, 0.5, i / segments, 0);
    if (i < segments) { const k = i * 2; index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setIndex(index);
  return g;
}

interface Tile { cx: number; cz: number; mesh: Mesh<InstancedBufferGeometry>; root: Float32Array; look: Uint8Array; slope: Int8Array }

const LAYERS = ['wheat', 'meadow', 'soil', 'road', 'moss', 'flower', 'rock', 'sand', 'snow', 'ash', ...REGION_IDS] as const satisfies readonly LandLayer[];
const FIRST_REGION = LAYERS.length - REGION_IDS.length, INDEX = Object.fromEntries(LAYERS.map((k, i) => [k, i])) as Record<LandLayer, number>;
/** Halka LAYERS'ın yalnız ilk şu kadarını okur: ot buğday, çayır, toprak, yol ve yosuna; yaban hepsine bakar. */
const NEEDS: Record<RingSpec['look'], number> = { stalk: 5, clump: 5, flower: 6, wild: FIRST_REGION };
/** Tek noktanın örtüsü; sırası LAYERS. */
const cover = new Float32Array(LAYERS.length), slope = { x: 0, z: 0, y: 0 };
const at = (k: (typeof LAYERS)[number]): number => cover[INDEX[k]]!;

/** Karonun kaba harita kopyası: pahalı sorgular düğümlerde bir kez yapılır. */
class Lattice {
  private n = 0;
  private step = 1;
  private x = 0;
  private z = 0;
  private values = new Float32Array(0);
  private heights = new Float32Array(0);
  /** Bölge ağırlığı yavaş değişir; karonun dört köşesinden okunur. */ private readonly corners = new Float32Array(REGION_IDS.length * 4);
  private size = 1;

  constructor(private readonly width: number) {}

  load(ctx: GameContext, maps: LandMaps, x: number, z: number, size: number): void {
    const cells = Math.ceil(size / (size > FAR_TILE ? LATTICE_FAR : LATTICE)), n = cells + 1, { width } = this;
    this.n = n; this.size = size; this.step = size / cells; this.x = x; this.z = z;
    for (let c = 0; c < 4; c++) for (let r = 0; r < REGION_IDS.length; r++) this.corners[c * REGION_IDS.length + r] = maps.sample(REGION_IDS[r]!, x + (c % 2) * size, z + (c >> 1) * size);
    if (this.heights.length < n * n) { this.heights = new Float32Array(n * n); this.values = new Float32Array(n * n * width); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const px = x + i * this.step, pz = z + j * this.step, k = j * n + i;
      this.heights[k] = ctx.terrain.heightAt(px, pz);
      for (let c = 0; c < width; c++) this.values[k * width + c] = maps.sample(LAYERS[c]!, px, pz);
    }
  }

  /** `cover` ve `slope`u doldurur. */
  read(x: number, z: number): void {
    const { n, width, values, heights, corners } = this, R = REGION_IDS.length, u = (x - this.x) / this.step, v = (z - this.z) / this.step, i = Math.min(n - 2, Math.floor(u)), j = Math.min(n - 2, Math.floor(v)), f = u - i, g = v - j;
    const k = j * n + i, a = (1 - f) * (1 - g), b = f * (1 - g), c = (1 - f) * g, d = f * g;
    for (let q = 0, p = k * width; q < width; q++, p++) cover[q] = values[p]! * a + values[p + width]! * b + values[p + n * width]! * c + values[p + (n + 1) * width]! * d;
    const s = (x - this.x) / this.size, t = (z - this.z) / this.size;
    for (let q = 0; q < R; q++) cover[FIRST_REGION + q] = (corners[q]! * (1 - s) + corners[R + q]! * s) * (1 - t) + (corners[2 * R + q]! * (1 - s) + corners[3 * R + q]! * s) * t;
    const h00 = heights[k]!, h10 = heights[k + 1]!, h01 = heights[k + n]!, h11 = heights[k + n + 1]!;
    slope.y = h00 * a + h10 * b + h01 * c + h11 * d;
    slope.x = -((h10 - h00) * (1 - g) + (h11 - h01) * g) / this.step; slope.z = -((h01 - h00) * (1 - f) + (h11 - h10) * f) / this.step;
  }
}
const WILD_INDEX = REGION_IDS.indexOf(WILD_REGION as (typeof REGION_IDS)[number]), PLANTS = REGION_IDS.map((id) => FLORA[id]);
/** Bölge sınırında türler harmanlanır: her bitki kendi zarıyla bir bölge seçer. */
const regionOf = (dice: number): number => {
  for (let i = 0; i < REGION_IDS.length; i++) { dice -= cover[FIRST_REGION + i]!; if (dice < 0) return i; }
  return WILD_INDEX;
};

const normal = new Vector3();
const smoothStep = (a: number, b: number, v: number): number => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const slopeByte = (v: number): number => Math.max(-127, Math.min(127, v * 127));

class Ring {
  private readonly tiles: Tile[] = [];
  private readonly across: number;
  private readonly side: number;
  /** Tek çalışma alanı. Her karoda sadece çıkan bitkilerin yeri ayrılır. */
  private readonly scratch: { root: Float32Array; look: Uint8Array; slope: Int8Array };
  readonly material: ShaderMaterial;
  private readonly base: BufferGeometry;
  private readonly lattice: Lattice;
  /** Kurulmakta olan karo; row sıradaki satır. */ private readonly job = { tile: null as Tile | null, cx: 0, cz: 0, row: 0, count: 0, low: 0, high: 0 };

  constructor(private readonly ctx: GameContext, private readonly spec: RingSpec, private readonly maps: LandMaps, atlas: Texture, soft: boolean, reuse?: ShaderMaterial) {
    const [, , , end] = spec.range;
    this.across = Math.ceil((end * 2) / spec.tile) + 1;
    // Merkez karosunun iki yanında eşit yer olmalı.
    if (ctx.quality === 'ultra' && this.across % 2 === 0) this.across++;
    this.side = Math.floor(Math.sqrt(spec.perSquare) * spec.tile);
    const n = this.side ** 2;
    this.scratch = { root: new Float32Array(n * 4), look: new Uint8Array(n * 4), slope: new Int8Array(n * 2) };
    this.base = ribbon(spec.segments);
    this.lattice = new Lattice(NEEDS[spec.look]);
    this.material = reuse ?? new ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, side: DoubleSide, alphaToCoverage: soft,
      defines: { ...(soft ? { SOFT: 1 } : {}), ...(spec.look === 'clump' ? { CLUMP: 1 } : {}), ...(spec.look === 'flower' || spec.look === 'wild' ? { COLOR: 1 } : {}), DRY: TUFT.droop - 0.02, ...(spec.look === 'wild' ? { WILD: 1 } : {}), SPLAY: spec.look === 'clump' ? '.16' : '.42', CORN: spec.look === 'stalk' ? 'step(tile, 4.5)' : spec.look === 'clump' ? 'step(tile, 3.5)' : '0.', WILD_GAIN: spec.look === 'wild' ? '1.75' : '1.12' },
      uniforms: { ...paintUniforms, uRange: { value: new Vector4(...spec.range) }, uAtlas: { value: [spec.width, spec.turn] }, uAtlasMap: { value: atlas } },
    });
    if (reuse) reuse.uniforms.uRange!.value.set(...spec.range);
    for (let i = 0; i < this.across ** 2; i++) this.tiles.push(this.makeTile());
  }

  private makeTile(): Tile {
    const { look, range } = this.spec, n = this.ctx.quality === 'ultra' ? 0 : this.side ** 2, root = new Float32Array(n * 4), looks = new Uint8Array(n * 4), slope = new Int8Array(n * 2);
    const g = new InstancedBufferGeometry();
    g.setAttribute('position', this.base.getAttribute('position')); g.setIndex(this.base.getIndex());
    g.setAttribute('aRoot', new InstancedBufferAttribute(root, 4)); g.setAttribute('aLook', new InstancedBufferAttribute(looks, 4, true)); g.setAttribute('aSlope', new InstancedBufferAttribute(slope, 2, true));
    g.instanceCount = 0; g.boundingSphere = new Sphere();
    const mesh = new Mesh(g, this.material);
    mesh.visible = false; mesh.matrixAutoUpdate = false;
    mesh.name = look === 'stalk' || look === 'clump' ? `ot ${range[3]} m` : look === 'flower' ? 'çiçek' : 'yaban';
    this.ctx.scene.add(mesh);
    return { cx: NaN, cz: NaN, mesh, root, look: looks, slope };
  }

  /** Görünürlüğü yeniler, süre yettikçe en yakın eksik karoyu kurar. */
  update(eye: Vector3, deadline: number): boolean {
    do {
      if (!this.job.tile && !this.next(eye)) return true;
      this.build(deadline);
    } while (performance.now() < deadline);
    return false;
  }

  /** Karoları tarar; kurulacak en yakın karoyu işe koyar. */
  private next(eye: Vector3): boolean {
    const { tile, range } = this.spec, end = range[3], n = this.across, half = Math.floor(n / 2), ix = Math.floor(eye.x / tile), iz = Math.floor(eye.z / tile), { job } = this;
    let nearest = Infinity;
    for (let j = -half; j <= half; j++) for (let i = -half; i <= half; i++) {
      const cx = ix + i, cz = iz + j, t = this.tiles[(((cx % n) + n) % n) + (((cz % n) + n) % n) * n]!;
      const dx = Math.max(0, Math.abs((cx + 0.5) * tile - eye.x) - tile / 2), dz = Math.max(0, Math.abs((cz + 0.5) * tile - eye.z) - tile / 2), flat = dx * dx + dz * dz, ready = t.cx === cx && t.cz === cz;
      t.mesh.visible = ready && flat < end * end && t.mesh.geometry.instanceCount > 0;
      if (ready || flat >= Math.min(end * end, nearest)) continue;
      // Yüksekten uçarken kısa menzilli halka yere yetişmez; kurulmaz.
      const drop = Math.max(0, Math.abs(eye.y - this.ctx.terrain.heightAt((cx + 0.5) * tile, (cz + 0.5) * tile)) - tile * 0.6 - TALLEST);
      if (flat + drop * drop >= end * end) continue;
      nearest = flat; job.tile = t; job.cx = cx; job.cz = cz;
    }
    if (nearest === Infinity) return false;
    job.row = job.count = 0; job.low = Infinity; job.high = -Infinity; job.tile!.cx = NaN;
    this.lattice.load(this.ctx, this.maps, job.cx * tile, job.cz * tile, tile);
    return true;
  }

  private build(deadline: number): void {
    const { tile, look } = this.spec, step = tile / this.side, salt = this.side * 7919, { job } = this, { cx, cz } = job, t = job.tile!;
    const ultra = this.ctx.quality === 'ultra', data = ultra ? this.scratch : t;
    for (; job.row < this.side; job.row++) {
      if (job.row > 0 && performance.now() > deadline) return;
      for (let i = 0; i < this.side; i++) {
        const j = job.row, id = salt + j * this.side + i, r = hash(cx, cz, id), q = hash(cx, cz, id + 500009), s = hash(cx, cz, id + 900001);
        const x = cx * tile + (i + r) * step, z = cz * tile + (j + q) * step;
        this.lattice.read(x, z);
        if (ultra && slope.y < 0) continue;
        const kind = this.pick(x, z, s, hash(cx, cz, id + 1300021), look), n = job.count;
        if (!kind) continue;
        const p = n * 4;
        data.root[p] = x; data.root[p + 1] = slope.y; data.root[p + 2] = z; data.root[p + 3] = s;
        data.look[p] = kind.column * 32; data.look[p + 1] = Math.min(255, kind.height * 159);
        data.look[p + 2] = Math.min(255, kind.width * 127); data.look[p + 3] = kind.droop * 255;
        data.slope[n * 2] = slopeByte(slope.x); data.slope[n * 2 + 1] = slopeByte(slope.z);
        job.low = Math.min(job.low, slope.y); job.high = Math.max(job.high, slope.y); job.count++;
      }
    }
    const g = t.mesh.geometry;
    if (job.count * 4 > t.root.length) {
      const size = Math.min(this.side ** 2, 2 ** Math.ceil(Math.log2(job.count)));
      g.dispose();
      t.root = new Float32Array(size * 4); t.look = new Uint8Array(size * 4); t.slope = new Int8Array(size * 2);
      g.setAttribute('aRoot', new InstancedBufferAttribute(t.root, 4));
      g.setAttribute('aLook', new InstancedBufferAttribute(t.look, 4, true));
      g.setAttribute('aSlope', new InstancedBufferAttribute(t.slope, 2, true));
    }
    if (ultra && job.count) {
      t.root.set(data.root.subarray(0, job.count * 4)); t.look.set(data.look.subarray(0, job.count * 4));
      t.slope.set(data.slope.subarray(0, job.count * 2));
    }
    g.instanceCount = job.count; t.cx = cx; t.cz = cz; job.tile = null;
    if (job.count) { t.mesh.visible = true; g.boundingSphere!.set(normal.set((cx + 0.5) * tile, (job.low + job.high) / 2 + TALLEST / 2, (cz + 0.5) * tile), Math.hypot(tile * 0.71, (job.high - job.low) / 2 + TALLEST)); }
    for (const a of ['aRoot', 'aLook', 'aSlope']) g.getAttribute(a).needsUpdate = true;
  }

  /** Dik kayada ot tutunmaz. */
  private hold(): number { return smoothStep(1.05, 0.6, Math.hypot(slope.x, slope.z)); }

  /** Bu noktada ne biter? height metre (en çok 1,6), width sütun eninin katı (en çok 2). */
  private pick(x: number, z: number, s: number, r: number, look: RingSpec['look']): typeof picked | null {
    const region = regionOf((s * 57.3) % 1);
    if (look === 'wild') return this.pickWild(x, z, s, r, region);
    const wheat = at('wheat'), path = at('soil') + at('road');
    if (look === 'flower') return this.pickFlower(x, z, s, r, wheat, at('meadow'), path, PLANTS[region]!);
    const grass: Grass = PLANTS[region]!.grass, moss = at('moss'), meadow = (at('meadow') + moss * 0.5) * grass.dense, grown = (1 - Math.min(1, path * 1.6)) * this.hold();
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
  private pickWild(x: number, z: number, s: number, r: number, region: number): typeof picked | null {
    const bare = Math.min(1, (at('soil') * 0.6 + at('road')) * 1.8);
    for (const w of PLANTS[region]!.wild) {
      let here = 0;
      for (const layer of w.on) here = Math.max(here, at(layer as (typeof LAYERS)[number]));
      if (here === 0) continue;
      r -= w.chance * here * (1 - bare) * this.hold() * smoothStep(0.4, 0.68, patch(x, z, w.patch, 11 + w.tile));
      if (r >= 0) continue;
      const size = 0.72 + 0.5 * s;
      picked.column = w.tile; picked.height = w.height * size; picked.width = w.width * size; picked.droop = 0.08;
      return picked;
    }
    return null;
  }

  /** Türler lekeler hâlinde biter; yol kenarı en zengin yerdir. */
  private pickFlower(x: number, z: number, s: number, r: number, wheat: number, meadow: number, path: number, { bloom, flowers, grass }: (typeof PLANTS)[number]): typeof picked | null {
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

  dispose(keepMaterial = false): void {
    for (const t of this.tiles) { this.ctx.scene.remove(t.mesh); t.mesh.geometry.dispose(); }
    this.base.dispose(); if (!keepMaterial) this.material.dispose();
  }
}
const picked = { column: 0, height: 0, width: 0, droop: 0 };

export class Field implements System {
  readonly id = 'field';
  private rings: Ring[] = [];
  private atlas!: Texture;
  private flowers!: Texture;
  private wild!: Texture;
  private readonly last = new Vector3(NaN);
  private filling = false;
  private changing = false;
  private quality?: Quality;

  constructor(private readonly ctx: GameContext, private readonly maps: LandMaps) {}

  static range(q: Quality): number { return RINGS[q][2]!.range[3]; }

  async init(): Promise<void> {
    [this.atlas, this.flowers, this.wild] = await Promise.all(['world/doga/basak', 'world/doga/cicek', 'img/doga/yaban'].map((n) => this.ctx.loadTexture(`${n}.webp`, { srgb: false }))) as [Texture, Texture, Texture];
    this.atlas.anisotropy = this.flowers.anisotropy = this.wild.anisotropy = 4;
    this.setQuality(this.ctx.quality);
  }

  setQuality(q: Quality): void {
    this.changing = this.rings.length > 0;
    const reuse = (q === 'ultra' && this.quality === 'high') || (q === 'high' && this.quality === 'ultra');
    this.quality = q;
    this.rings.forEach((r) => r.dispose(reuse));
    this.rings = RINGS[q].map((s, i) => new Ring(this.ctx, s, this.maps, s.look === 'flower' ? this.flowers : s.look === 'wild' ? this.wild : this.atlas, q !== 'low', reuse ? this.rings[i]!.material : undefined));
    this.last.set(NaN, 0, 0);
  }

  update(share = BUILD_MS): void {
    const p = this.ctx.camera.position, first = Number.isNaN(this.last.x);
    if (Math.hypot(p.x - this.last.x, p.z - this.last.z) >= JUMP) this.filling = true;
    const ultra = this.ctx.quality === 'ultra';
    if (first) this.filling = ultra || this.changing;
    const budget = ultra ? ULTRA_FILL_MS : this.changing || this.ctx.quality === 'low' ? JUMP_MS : Infinity;
    const deadline = first && !this.filling ? Infinity : performance.now() + (this.filling ? budget : share);
    let complete = true;
    // Uzak ekin, kameranın dibindeki çiçeğin sırasını bekletmesin.
    for (let i = 0; i < this.rings.length; i++) {
      const now = performance.now(), left = this.rings.length - i;
      const until = ultra ? now + (deadline - now) / left : deadline;
      if (!this.rings[i]!.update(p, until)) complete = false;
    }
    if (complete) this.filling = this.changing = false;
    this.last.copy(p);
  }

  dispose(): void { this.rings.forEach((r) => r.dispose()); this.atlas.dispose(); this.flowers.dispose(); this.wild.dispose(); }
}
