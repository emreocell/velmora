/** Ağaçlar: yakında dal ucu kartları, uzakta açılışta iki yönden pişirilen tek kart. İkisi benekli geçişle yer değiştirir.
 *  Uzak kartlar yalnız atlas boyu değişince yenilenir; bu yüzden hızlı uçuşta da ufukta boşluk olmaz. */
import {
  Color, DoubleSide, GLSL3, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, type Material, Matrix4, Mesh, type MeshLambertMaterial, Object3D, OrthographicCamera, type PerspectiveCamera,
  PlaneGeometry, Quaternion, Scene, ShaderMaterial, Texture, Vector3, WebGLRenderTarget,
} from 'three';
import type { GameContext, Quality, System } from '../../contracts';
import { cutaway, openable } from '../../render/cutaway';
import { FOG, LIGHT, NOISE, SHADOW, WIND } from '../../render/glsl';
import { paintMaterial } from '../../render/paintMaterial';
import { paintUniforms } from '../../render/uniforms';
import { Buckets, RESORT, ViewGate } from './nearby';
import { SIGHTLINE, sightline } from './sightline';
import { restoreTree, type Forest } from './forest';
import { growTree, SHAPES, type TreeGeometry, type TreeKind } from './treeShape';

export type { TreeKind } from './treeShape';
/** y verilmezse araziden okunur. */
export interface TreePlace { kind: TreeKind; x: number; z: number; scale: number; turn: number; y?: number }

/** leaf: dal ucu resmine çarpan; rust: 0..1 kuru yaprak payı, frost: 0..1 kırağı. */
interface Look { leaf: string; bark: string; rust?: number; frost?: number; moss?: number; snow?: number; ember?: number }
const BARK = '#d8c8b8';
const LOOKS: Record<TreeKind, Look> = {
  oak: { leaf: '#f2ffe4', bark: BARK }, oakTall: { leaf: '#e2f7da', bark: BARK }, oakLean: { leaf: '#fff8dc', bark: BARK }, poplar: { leaf: '#f4ffe6', bark: '#d3c4b6' },
  fruit: { leaf: '#ecffe0', bark: BARK }, almond: { leaf: '#ffffff', bark: '#b09a94', rust: 0 }, cypress: { leaf: '#c9e6d8', bark: BARK, rust: 0.2 }, cypressSlim: { leaf: '#d2ecd6', bark: BARK, rust: 0.2 },
  bush: { leaf: '#ffffe6', bark: BARK }, lilac: { leaf: '#ffffff', bark: BARK, rust: 0 }, elder: { leaf: '#f0ffe0', bark: '#c4b0a2', moss: 0.7 }, ivystone: { leaf: '#e4f4da', bark: '#ffffff', moss: 0.8, rust: 0.4 },
  pine: { leaf: '#dff2d8', bark: '#dcb8a2', rust: 0.2, moss: 0 }, pineLean: { leaf: '#e6f6da', bark: '#dcb8a2', rust: 0.2, moss: 0 },
  olive: { leaf: '#eef6ea', bark: '#c2b8ac', rust: 0.1 }, bougainvillea: { leaf: '#ffffff', bark: BARK, rust: 0 },
  windbent: { leaf: '#dcebd6', bark: '#cfc0b0', rust: 0.4 }, windlow: { leaf: '#e6ecd2', bark: '#cfc0b0', rust: 0.5 }, heath: { leaf: '#e8dfe0', bark: BARK, rust: 0.4 },
  giant: { leaf: '#b4d8a8', bark: '#a39684', moss: 1, rust: 0.1 }, mossoak: { leaf: '#a9d0a4', bark: '#93887a', moss: 1, rust: 0.05 }, hazel: { leaf: '#b4d8aa', bark: '#93887a', moss: 0.7, rust: 0.05 },
  spruce: { leaf: '#d2dbf0', bark: '#8f8088', moss: 0, snow: 0.8, rust: 0 }, spruceSlim: { leaf: '#d2dbf0', bark: '#8f8088', moss: 0, snow: 0.8, rust: 0 },
  frostbush: { leaf: '#ffffff', bark: BARK, rust: 0, frost: 0.8 },
  burnt: { leaf: '#6a5a60', bark: '#5c4c54', moss: 0, ember: 0.7, rust: 0 }, burntFork: { leaf: '#6a5a60', bark: '#52444c', moss: 0, ember: 1, rust: 0 }, cinderbush: { leaf: '#d99a78', bark: BARK, rust: 0 },
};
/** Yerleşim bu kadar milisaniyede bir ana iş parçacığını bırakır. */
const SLICE_MS = 24;
const NEAR: Record<Quality, number> = { low: 16, mid: 50, high: 80, ultra: 230 };
/** Yakın geometri bu kadar metrede uzak karta döner. Kenar yumuşatması olmayan düşük kalitede benek göze batar, geçiş kısadır. */
const FADE: Record<Quality, number> = { low: 2.5, mid: 10, high: 14, ultra: 40 };
/** Uzak kart atlası: her tür iki yönden (ön ve yan), arka ve öteki yan ayna ile. */
const TILE: Record<Quality, number> = { low: 256, mid: 256, high: 256, ultra: 512 };
const COLUMNS = 8, ROWS = 8;
const BAKE_AWAY = 40;
/** Uzak kartta yaprak kenarına karışan zemin tonu. */
const CLEAR = '#3c4f2c';
/** Bu boydan büyük ağaç ölçüsünde daha uzağa kadar gerçek geometriyle çizilir. */
const COMMON_FRAME = 13;
/** Bir türden aynı anda gerçek geometriyle çizilen en çok ağaç. */
const NEAR_MOST: Record<Quality, number> = { low: 700, mid: 700, high: 700, ultra: 4000 };
/** Bundan ince gövdenin gölgesi yaprağınkinde kaybolur. */
const SHADE_TRUNK = 0.1;
const reach = (frame: number): number => Math.max(1, frame / COMMON_FRAME);

/** Tacın kendi gölgesi yarı saydamdır, dağın ve bulutunki değil. */
const CROWN_SHADE = /* glsl */`float crownShade(vec3 p, float dist){ return landShade(p + vec3(0, 1.5, 0)) * mix(.42, 1., sunShadowVertex(p, dist)); }`;
const LEAF_VERTEX = /* glsl */`
attribute vec2 aCorner; attribute vec3 aWay; attribute vec4 aLeaf;
varying vec2 vUv2; varying vec3 vN; varying vec3 vWorld; varying vec4 vInfo; varying float vFar; varying vec2 vRoot;
uniform float uReach; uniform vec3 uEye;
${NOISE}${WIND}${LIGHT}${SHADOW}${CROWN_SHADE}${SIGHTLINE}
void main(){
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
    m = modelMatrix * instanceMatrix;
  #endif
  vec3 root = m[3].xyz; float scale = length(m[1].xyz), seed = aLeaf.w * 6.283;
  vec3 at = (m * vec4(position, 1.)).xyz, n = normalize(mat3(m) * normal);
  float g = gust(root.xz + at.xz * .3), power = uWind.z, high = max(0., at.y - root.y);
  at.xz += uWind.xy * (g * .05 + sin(uTime * 1.1 + root.x) * .012) * power * high * (.4 + .06 * high);
  at += vec3(sin(uTime * 2.3 + seed), sin(uTime * 2.9 + seed * 2.), sin(uTime * 2.6 + seed * 3.)) * (.018 + .05 * g) * power;
  // Dal ucu büyüdüğü yöne uzanır, yüzü kameraya döner; bakışa dik düşen uzar, bakışa bakan yukarı kalkar.
  vec3 v = normalize(cameraPosition - at), way = normalize(mat3(m) * aWay);
  way = normalize(way - v * dot(way, v) * .84 + vec3(0, .2, 0));
  vec3 right = normalize(cross(way, v)); float turn = sin(uTime * 1.9 + seed) * .06 * power * (.4 + g);
  way = way * cos(turn) + right * sin(turn); right = normalize(cross(way, v));
  float size = aLeaf.x * scale, tile = aLeaf.y;
  #ifndef FLAT
    // Her küme kendi sırasında küçülür; gölgesi yerinde kalır.
    size *= smoothstep(aLeaf.w * .5, aLeaf.w * .5 + .5, unveiled(at));
  #endif
  vec3 pos = at + (right * aCorner.x * .5 + way * (aCorner.y * .5 + .42) + v * .16) * size;
  vFar = distance(uEye, root) / uReach; vRoot = root.xz;
  vUv2 = (vec2(mod(tile, 4.), 3. - floor(tile / 4.)) + aCorner * .5 + .5) * .25;
  vN = normalize(n + right * aCorner.x * .34 + way * aCorner.y * .2); vWorld = pos;
  #ifdef FLAT
    vInfo = vec4(1., aLeaf.z, 0., aLeaf.w);
  #else
    vInfo = vec4(crownShade(at + n * .55 * scale, distance(cameraPosition, at)), aLeaf.z, g * power, aLeaf.w);
  #endif
  gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.);
}`;

const LEAF_PARS = /* glsl */`
varying vec2 vUv2; varying vec3 vN; varying vec3 vWorld; varying vec4 vInfo; varying float vFar; varying vec2 vRoot;
uniform sampler2D uLeaves; uniform vec3 uTone; uniform vec2 uFade; uniform float uRust, uFrost;
${NOISE}
vec3 leafColor(vec4 x, float seed){
  vec3 c = x.rgb * uTone * (.78 + .5 * seed);
  c = mix(c, vec3(.62, .7, .9) * (.55 + 3. * x.g), uFrost * smoothstep(.1, .6, seed + x.g));
  return mix(c, c * vec3(1.42, .98, .5), smoothstep(.62, .95, seed) * uRust * .6);
}
float sharp(float a){
  a *= 1. + smoothstep(12., 80., vFar) * .4;
  #ifdef SOFT
    return clamp((a - .45) / max(fwidth(a), .001) + .5, 0., 1.);
  #else
    return step(.45, a);
  #endif
}
`;

/** Işık bölümü yakın yaprak ile uzak kartta aynıdır. */
const LEAF_LIGHT = /* glsl */`
/** Komşu ağaçlar aynı tonda durmasın: kökün yerinden gelen sıcak ya da serin kayma. */
vec3 treeTint(vec2 root){ float k = hash12(floor(root * 3.)); return mix(vec3(1.16, 1.02, .74), vec3(.8, .95, 1.02), smoothstep(.1, .9, k)) * (.86 + .26 * fract(k * 7.3)); }
/** 0..1: çiçek yaprağı mı? */
float petalOf(vec3 c){ return smoothstep(.015, .09, (c.b - c.g * .72) / (c.r + c.g + c.b + .01)); }
vec3 leafLight(vec3 albedo, vec3 n, float tone, float ao, float shade, vec3 world){
  vec3 v = normalize(cameraPosition - world);
  albedo *= mix(1., .7, uWet) * (.78 + .52 * ao);
  float open = smoothstep(.15, .75, ao), lit = paintRamp(dot(n, uSunDir) * .82 + .24, (tone - .5) * .7) * shade * mix(.3, 1., open);
  // Gölgede kalan yaprak sarıyı bırakır, serin yeşile döner.
  float petal = petalOf(albedo);
  albedo = mix(luma(albedo) * vec3(.78, 1.14, .74), albedo, max(.5 + .5 * lit, petal));
  float through = pow(max(0., dot(-v, uSunDir) * .5 + .5), 3.) * shade * open * 1.5;
  vec3 c = paintLight(albedo, n, v, lit, ao, .75 * open, through);
  // Taç yaprağı sıcak ışıkta da kendi pembesini, morunu korur.
  c = mix(c, albedo * luma(c) / max(luma(albedo), .02), petal * .7);
  c += albedo * uSunColor * vec3(.8, 1., .35) * (.03 + .07 * tone) * (1. - lit);
  return paintFog(c + flashLight(albedo, n, world) * open, world);
}`;

const LEAF_FRAGMENT = /* glsl */`
${LIGHT}${FOG}${LEAF_PARS}${LEAF_LIGHT}
void main(){
  vec4 x = texture2D(uLeaves, vUv2); float a = sharp(x.a);
  if (a < .02 || hash12(gl_FragCoord.xy) > smoothstep(uFade.y, uFade.x, vFar)) discard;
  vec3 tint = mix(treeTint(vRoot), vec3(1), petalOf(x.rgb));
  vec3 c = leafLight(leafColor(x, vInfo.w) * tint * (1. + vInfo.z * .16), normalize(vN), clamp(luma(x.rgb) * 1.7, 0., 1.), vInfo.y, vInfo.x, vWorld);
  gl_FragColor = vec4(c, a);
}`;

const LEAF_DEPTH = /* glsl */`
${LEAF_PARS}
void main(){ if (texture2D(uLeaves, vUv2).a < .5 || hash12(gl_FragCoord.xy) > smoothstep(uFade.y, uFade.x, vFar)) discard; gl_FragColor = vec4(1.); }`;

// Aynı derinlik ve örtme sınamasıyla renk ve normal bir kerede yazılır.
const OUTPUTS = /* glsl */`layout(location=0) out vec4 atlasColor; layout(location=1) out vec4 atlasNormal;`;
const LEAF_BAKE = /* glsl */`
${OUTPUTS}
${LEAF_PARS}
void main(){
  vec4 x = texture2D(uLeaves, vUv2); if (x.a < .45) discard;
  atlasColor = vec4(sqrt(leafColor(x, vInfo.w)), 1.);
  atlasNormal = vec4(normalize(vN) * .5 + .5, vInfo.y);
}`;
const WOOD_BAKE = { vertex: /* glsl */`attribute vec3 color; varying vec3 vN, vTone; varying vec2 vUv2; void main(){ vTone = color; vUv2 = uv; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.); }`,
  fragment: /* glsl */`${OUTPUTS}
varying vec3 vN, vTone; varying vec2 vUv2; uniform sampler2D uGrain; uniform vec3 uBark, uCoat; void main(){ atlasColor = vec4(sqrt(mix(mix(uBark * vTone * texture2D(uGrain, vUv2).rgb, vec3(.13, .16, .035), smoothstep(.2, .8, vN.y) * uCoat.x), vec3(.82, .87, .98), smoothstep(.2, .6, vN.y) * uCoat.y)), 1.); atlasNormal = vec4(normalize(vN) * .5 + .5, .5); }` };

const FAR_VERTEX = /* glsl */`
attribute vec4 aRoot; attribute vec3 aCard;
varying vec4 vUv2; varying vec3 vWorld; varying vec3 vRight; varying vec3 vBack; varying vec4 vInfo; varying vec3 vMirror; varying vec3 vTintAt;
uniform vec3 uEye; uniform vec2 uFade;
${NOISE}${WIND}${LIGHT}${SHADOW}${CROWN_SHADE}
vec2 cell(float slot, vec2 q){ return (vec2(mod(slot, ${COLUMNS}.), floor(slot / ${COLUMNS}.)) + q) / vec2(${COLUMNS}., ${ROWS}.); }
void main(){
  vec3 root = aRoot.xyz; float size = aCard.y * aRoot.w, near = max(1., aCard.y / ${COMMON_FRAME.toFixed(1)}), dist = distance(uEye, root) / near;
  // Küçük çalı uzakta bir pikselin altına inince hiç çizilmez.
  if (dist < uFade.x || dist * near > size * 420.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  // Kökten kartın en uzak köşesine (eğim ve rüzgâr dahil) güvenli pay.
  // Gölge kamerası da aynı sınamayı kullanır.
  vec4 clip = projectionMatrix * (viewMatrix * vec4(root, 1.));
  vec2 scale = vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
  vec2 margin = size * 1.7 * (scale + abs(projectionMatrix[2][3]));
  if (any(greaterThan(abs(clip.xy), clip.ww + margin))) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec3 right = normalize(vec3(viewMatrix[0][0], 0., viewMatrix[2][0])), back = vec3(-right.z, 0., right.x);
  vec3 up = normalize(mix(vec3(0, 1, 0), vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), .35));
  vec3 at = root + right * position.x * size + up * (position.y + .5) * size; at.y -= .015 * size;
  if (position.y > 0.) at.xz += uWind.xy * gust(root.xz) * uWind.z * (position.y + .5) * size * .02;
  // Bakış yönüne en yakın iki resim; aradaki açıda benekle karışırlar.
  float turn = (atan(back.x, back.z) - aCard.z) / 1.5707963 + 8., view = floor(turn), f = fract(turn); vec2 k = mod(vec2(view, view + 1.), 4.), flip = 1. - 2. * step(1.5, k);
  vUv2 = vec4(cell(aCard.x + mod(k.x, 2.), vec2(position.x * flip.x + .5, uv.y)), cell(aCard.x + mod(k.y, 2.), vec2(position.x * flip.y + .5, uv.y)));
  vMirror = vec3(flip, smoothstep(.36, .64, f)); vTintAt = vec3(root.xz, dist);
  vRight = right; vBack = back; vWorld = at;
  #ifdef FLAT
    vInfo = vec4(1., dist, 0., 0.);
  #else
    vInfo = vec4(crownShade(root + uSunDir * size * .55 + vec3(0, size * .5, 0), distance(uEye, root)), dist, 0., uv.y);
  #endif
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
}`;
const FAR_PARS = /* glsl */`
varying vec4 vUv2; varying vec3 vWorld; varying vec3 vRight; varying vec3 vBack; varying vec4 vInfo; varying vec3 vMirror; varying vec3 vTintAt;
uniform sampler2D uColor, uNormal; uniform vec2 uFade;
`;
const FAR_FRAGMENT = /* glsl */`
${FAR_PARS}${LIGHT}${FOG}${NOISE}${LEAF_LIGHT}
void main(){
  float dither = hash12(gl_FragCoord.xy); bool second = fract(dither * 7.13 + .37) < vMirror.z; vec2 at = second ? vUv2.zw : vUv2.xy; float mirror = second ? vMirror.y : vMirror.x;
  // Üstte kesilir: komşu karonun gövdesi küçük mip'te tepeye sızmasın.
  vec2 dx = dFdx(vUv2.xy), dy = dFdy(vUv2.xy);
  vec4 x = textureGrad(uColor, at, dx, dy); float a = x.a * 1.25 * step(vInfo.w, .975);
  #ifdef SOFT
    a = clamp((a - .45) / max(fwidth(x.a), .08) + .5, 0., 1.);
  #else
    a = step(.45, a);
  #endif
  if (a < .02 || dither <= smoothstep(uFade.y, uFade.x, vInfo.y)) discard;
  vec4 y = textureGrad(uNormal, at, dx, dy); vec3 m = y.xyz * 2. - 1., n = normalize(vRight * m.x * mirror + vec3(0, m.y, 0) + vBack * m.z);
  vec3 albedo = x.rgb * x.rgb / max(x.a * x.a, .2); albedo *= mix(treeTint(vTintAt.xy), vec3(1), petalOf(albedo));
  gl_FragColor = vec4(leafLight(albedo, n, .5 + (luma(albedo) - .12) * 1.6, y.a, vInfo.x, vWorld), a);
}`;
const FAR_DEPTH = /* glsl */`${FAR_PARS}${NOISE}void main(){ if (texture2D(uColor, vUv2.xy).a < .5 || hash12(gl_FragCoord.xy) <= smoothstep(uFade.y, uFade.x, vInfo.y)) discard; gl_FragColor = vec4(1.); }`;

/** Gövdenin kesiti insan gövdesinden bu kat geniştir. */
const WOOD_SPREAD = 2.6;
/** Gövde, yaprakla aynı desende söner; yoksa dallar uzak kartın önünde kalır. */
function barkMaterial(look: Look, map: Texture | null, shared: { fade: { value: number[] }; eye: { value: Vector3 } }, near: number, stone: boolean): MeshLambertMaterial {
  const m = paintMaterial({ color: look.bark, map, vertexColors: true, brush: stone ? 1.7 : 0.9, brushScale: stone ? 0.8 : 0.5, grain: stone ? 'across' : 'along', moss: look.moss ?? 0.35, snow: look.snow ?? 0, ember: look.ember ?? 0, rim: 0.7 }), paint = m.onBeforeCompile;
  m.onBeforeCompile = (shader, renderer) => {
    paint.call(m, shader, renderer);
    Object.assign(shader.uniforms, { uFade: shared.fade, uEye: shared.eye, uReach: { value: near } });
    shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying float vFar; uniform vec3 uEye; uniform float uReach;\nvoid main() {\n  vFar = distance(uEye, instanceMatrix[3].xyz) / uReach;');
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'varying float vFar; uniform vec2 uFade;\nvoid main() {\n  if (hash12(gl_FragCoord.xy) > smoothstep(uFade.y, uFade.x, vFar)) discard;');
  };
  m.customProgramCacheKey = () => `paint-bark-${stone}`;
  return openable(m, false, WOOD_SPREAD);
}

/** Bir türün geometrisi ve o türden bütün ağaçların yerleri: x, y, z, ölçek, dönüş. */
interface Species { kind: TreeKind; slot: number; shape: TreeGeometry; near: number; places: Float32Array; buckets: Buckets; leaves: InstancedMesh; wood: InstancedMesh | null }
const STRIDE = 5;

const matrix = new Matrix4(), rotation = new Quaternion(), position = new Vector3(), scaling = new Vector3(), UP = new Vector3(0, 1, 0);

export class Trees implements System {
  readonly id = 'trees';
  private species: Species[] = [];
  private far!: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly fade = { value: [NEAR.high - FADE.high, NEAR.high] };
  private readonly eye = { value: new Vector3() };
  private atlas: WebGLRenderTarget;
  private pending?: { atlas: WebGLRenderTarget; spent: Material[]; next: number };
  private makeAtlas(tile: number): WebGLRenderTarget {
    return new WebGLRenderTarget(tile * COLUMNS, tile * ROWS, { count: 2, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, depthBuffer: true });
  }
  private leaves!: Texture;
  private grain!: Texture;
  private quality: Quality;
  private readonly gate = new ViewGate();

  constructor(private readonly ctx: GameContext, private readonly places: readonly TreePlace[], private readonly forest?: Forest) { this.quality = ctx.quality; this.atlas = this.makeAtlas(TILE[ctx.quality]); }

  static samples(): MeshLambertMaterial[] {
    const shared = { fade: { value: [0, 1] }, eye: { value: new Vector3() } };
    return [false, true].map((stone) => barkMaterial(LOOKS.oak, stone ? null : new Texture(), shared, 1, stone));
  }

  static textures(ctx: GameContext): Promise<[Texture, Texture]> {
    return Promise.all([ctx.loadTexture('world/doga/dal.webp'), ctx.loadTexture('world/doga/kabuk.webp', { repeat: true })]);
  }

  async init(): Promise<void> {
    [this.leaves, this.grain] = await Trees.textures(this.ctx);
    if (this.quality === 'ultra') await new Promise((done) => setTimeout(done));
    this.leaves.anisotropy = this.grain.anisotropy = 4;
    const byKind = new Map<TreeKind, TreePlace[]>();
    for (const p of this.places) { const list = byKind.get(p.kind); if (list) list.push(p); else byKind.set(p.kind, [p]); }
    let slot = 0, rested = performance.now(); const spent: Material[] = [];
    for (const [kind, list] of byKind) {
      const s = this.makeSpecies(kind, list, slot, this.forest);
      if (this.quality === 'ultra' && !slot) await new Promise((done) => setTimeout(done));
      this.species.push(s); this.bake(s, spent, this.species.length === byKind.size); slot += 2;
      // Ana iş parçacığı arada nefes alır.
      if (performance.now() - rested > SLICE_MS) { await new Promise((done) => { setTimeout(done, 0); }); rested = performance.now(); }
    }
    // Türler aynı programı paylaşır; malzeme erken atılırsa her türde baştan derlenir.
    for (const m of spent) m.dispose();
    this.ctx.renderer.setRenderTarget(null);
    this.far = this.makeFar();
    this.setQuality(this.quality);
  }

  private leafMaterial(kind: TreeKind, near: number, fragment: string, defines: Record<string, number> = {}): ShaderMaterial {
    const look = LOOKS[kind];
    return new ShaderMaterial({
      vertexShader: LEAF_VERTEX, fragmentShader: fragment, side: DoubleSide, defines,
      uniforms: {
        ...paintUniforms, uLeaves: { value: this.leaves }, uTone: { value: new Color(look.leaf) },
        uFade: this.fade, uEye: this.eye, uSight: sightline, uCutEye: cutaway.eye, uReach: { value: near }, uRust: { value: look.rust ?? 1 }, uFrost: { value: look.frost ?? 0 },
      },
    });
  }

  private makeSpecies(kind: TreeKind, list: readonly TreePlace[], slot: number, forest?: Forest): Species {
    const shape = forest ? restoreTree(forest[kind]) : growTree(kind, this.ctx.rng.fork(`agac-${kind}`)), near = reach(shape.frame), places = new Float32Array(list.length * STRIDE), buckets = new Buckets();
    list.forEach((p, i) => {
      places.set([p.x, (p.y ?? this.ctx.terrain.heightAt(p.x, p.z)) - 0.05, p.z, p.scale, p.turn], i * STRIDE);
      buckets.add(p.x, p.z, i, near);
    });
    const most = Math.min(list.length, NEAR_MOST[this.quality]), stone = SHAPES[kind].form === 'stone', shared = { fade: this.fade, eye: this.eye };
    const leaves = new InstancedMesh(shape.leaves, this.leafMaterial(kind, near, LEAF_FRAGMENT), most);
    leaves.customDepthMaterial = this.leafMaterial(kind, near, LEAF_DEPTH, { FLAT: 1 });
    const wood = shape.wood ? new InstancedMesh(shape.wood, barkMaterial(LOOKS[kind], stone ? null : this.grain, shared, near, stone), most) : null;
    leaves.name = 'yaprak'; if (wood) wood.name = 'gövde';
    for (const m of [leaves, wood]) if (m) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; this.ctx.scene.add(m); }
    if (wood) wood.castShadow = SHAPES[kind].trunk > SHADE_TRUNK;
    return { kind, slot, shape, near, places, buckets, leaves, wood };
  }

  /** Türü iki yönden iki dokuya çizer; uzak kart bunları ışıklandırır. */
  private bake(s: Species, spent: Material[], last: boolean, atlas = this.atlas): void {
    const { renderer } = this.ctx, look = LOOKS[s.kind], { frame } = s.shape, scene = new Scene(), pivot = new Object3D(), camera = new OrthographicCamera(-frame / 2, frame / 2, frame, 0, 0.1, frame * BAKE_AWAY * 2);
    // Kartlar kameranın yerine döner; uzaktan bakılınca hepsi aynı yöne bakar.
    camera.position.set(0, 0, frame * BAKE_AWAY); camera.updateMatrixWorld(); scene.add(pivot);
    const clear = new Color(CLEAR), old = renderer.getClearColor(new Color()), oldAlpha = renderer.getClearAlpha(), eye = this.eye.value.clone();
    this.eye.value.set(0, 0, 0);
    const leaf = this.leafMaterial(s.kind, s.near, LEAF_BAKE, { FLAT: 1 });
    leaf.glslVersion = GLSL3;
    const wood = new ShaderMaterial({ glslVersion: GLSL3, vertexShader: WOOD_BAKE.vertex, fragmentShader: WOOD_BAKE.fragment, uniforms: { uBark: { value: new Color(look.bark) }, uGrain: { value: this.grain }, uCoat: { value: [look.moss ?? 0.35, look.snow ?? 0, 0] } } });
    pivot.add(new Mesh(s.shape.leaves, leaf));
    if (s.shape.wood) pivot.add(new Mesh(s.shape.wood, wood));
    pivot.children.forEach((c) => { c.frustumCulled = false; });
    const auto = renderer.autoClear, gl = renderer.getContext() as WebGL2RenderingContext;
    renderer.autoClear = false;
    renderer.setClearColor(new Color(Math.sqrt(clear.r), Math.sqrt(clear.g), Math.sqrt(clear.b)), 0);
    for (let view = 0; view < 2; view++) {
      const tile = TILE[this.quality], slot = s.slot + view, x = (slot % COLUMNS) * tile, y = Math.floor(slot / COLUMNS) * tile;
      pivot.rotation.y = -view * Math.PI * 0.5; pivot.updateMatrixWorld(true);
      atlas.viewport.set(x, y, tile, tile); atlas.scissor.set(x, y, tile, tile); atlas.scissorTest = true;
      renderer.setRenderTarget(atlas);
      for (const t of atlas.textures) t.generateMipmaps = last && view === 1;
      renderer.clear();
      // Ön çarpımlı alfada iki saydam arka plan da sıfırdır.
      if (!renderer.getContextAttributes().premultipliedAlpha) gl.clearBufferfv(gl.COLOR, 1, [0.5, 0.7, 0.8, 0]);
      renderer.render(scene, camera);
    }
    renderer.autoClear = auto;
    spent.push(leaf, wood);
    this.eye.value.copy(eye);
    renderer.setClearColor(old, oldAlpha);
  }

  private makeFar(): Mesh<InstancedBufferGeometry, ShaderMaterial> {
    const g = new InstancedBufferGeometry().copy(new PlaneGeometry(1, 1) as unknown as InstancedBufferGeometry), n = this.places.length, root = new Float32Array(Math.max(1, n) * 4), card = new Float32Array(Math.max(1, n) * 3);
    let k = 0;
    for (const s of this.species) for (let i = 0; i < s.places.length; i += STRIDE, k++) { root.set(s.places.subarray(i, i + 4), k * 4); card.set([s.slot, s.shape.frame, s.places[i + 4]!], k * 3); }
    g.setAttribute('aRoot', new InstancedBufferAttribute(root, 4)); g.setAttribute('aCard', new InstancedBufferAttribute(card, 3)); g.instanceCount = n;
    const uniforms = { ...paintUniforms, uColor: { value: this.atlas.textures[0]! }, uNormal: { value: this.atlas.textures[1]! }, uFade: this.fade, uEye: this.eye };
    const mesh = new Mesh(g, new ShaderMaterial({ vertexShader: FAR_VERTEX, fragmentShader: FAR_FRAGMENT, uniforms, side: DoubleSide }));
    mesh.customDepthMaterial = new ShaderMaterial({ vertexShader: FAR_VERTEX, fragmentShader: FAR_DEPTH, uniforms, side: DoubleSide, defines: { FLAT: 1 } });
    mesh.frustumCulled = false; mesh.castShadow = true; mesh.name = 'uzak ağaç';
    this.ctx.scene.add(mesh);
    return mesh;
  }

  setQuality(q: Quality): void {
    const resize = TILE[q] !== TILE[this.quality];
    this.quality = q;
    if (resize) {
      this.cancelAtlas();
      if (this.atlas.width !== TILE[q] * COLUMNS && this.species.length) {
        this.pending = { atlas: this.makeAtlas(TILE[q]), spent: [], next: 0 };
      }
      for (const s of this.species) {
        const count = Math.min(s.places.length / STRIDE, NEAR_MOST[q]);
        for (const m of [s.leaves, s.wood]) if (m && m.instanceMatrix.count !== count) {
          m.dispose();
          m.instanceMatrix = new InstancedBufferAttribute(new Float32Array(count * 16), 16);
          m.count = 0;
        }
      }
    }
    this.fade.value = [NEAR[q] - FADE[q], NEAR[q]];
    for (const m of [...this.species.map((s) => s.leaves.material as ShaderMaterial), this.far.material]) {
      m.alphaToCoverage = q !== 'low';
      if (q === 'low') delete m.defines.SOFT; else m.defines.SOFT = 1;
      m.needsUpdate = true;
    }
    this.gate.reset();
  }

  private cancelAtlas(): void {
    if (!this.pending) return;
    this.pending.atlas.dispose();
    this.pending.spent.forEach((m) => m.dispose());
    this.pending = undefined;
  }

  /** Yeni atlas tamamlanana kadar uzakta eski kartlar çizilir. */
  private advanceAtlas(): void {
    const job = this.pending!;
    const species = this.species[job.next++]!;
    this.bake(species, job.spent, job.next === this.species.length, job.atlas);
    this.ctx.renderer.setRenderTarget(null);
    if (job.next < this.species.length) return;
    this.atlas.dispose();
    this.atlas = job.atlas;
    const u = this.far.material.uniforms;
    u.uColor!.value = this.atlas.textures[0]!; u.uNormal!.value = this.atlas.textures[1]!;
    job.spent.forEach((m) => m.dispose());
    this.pending = undefined;
  }

  /** Yakın listeyi yenilediyse true. */
  update(): boolean {
    if (this.pending) this.advanceAtlas();
    const camera = this.ctx.camera as PerspectiveCamera, cam = camera.position;
    this.eye.value.copy(cam);
    if (!this.gate.moved(camera)) return false;
    for (const s of this.species) {
      const range = NEAR[this.quality] * s.near + RESORT, size = s.shape.frame, most = s.leaves.instanceMatrix.count;
      let n = 0;
      s.buckets.each(cam.x, cam.z, NEAR[this.quality], (i) => {
        const k = i * STRIDE, x = s.places[k]!, y = s.places[k + 1]!, z = s.places[k + 2]!, scale = s.places[k + 3]!, dx = x - cam.x, dz = z - cam.z;
        if (n >= most || Math.hypot(dx, y - cam.y, dz) > range || !this.gate.sees(dx, y + size * scale * 0.5 - cam.y, dz, size * scale * 0.75)) return;
        matrix.compose(position.set(x, y, z), rotation.setFromAxisAngle(UP, s.places[k + 4]!), scaling.setScalar(scale));
        s.leaves.setMatrixAt(n, matrix); s.wood?.setMatrixAt(n, matrix); n++;
      });
      for (const m of [s.leaves, s.wood]) if (m) { m.count = n; m.visible = n > 0; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true; }
    }
    return true;
  }

  dispose(): void {
    this.cancelAtlas();
    for (const s of this.species) for (const m of [s.leaves, s.wood]) if (m) {
      this.ctx.scene.remove(m); m.geometry.dispose(); m.customDepthMaterial?.dispose(); (m.material as Material).dispose(); m.dispose();
    }
    this.ctx.scene.remove(this.far); this.far.geometry.dispose(); this.far.material.dispose(); this.far.customDepthMaterial!.dispose();
    this.leaves.dispose(); this.grain.dispose(); this.atlas.dispose();
  }
}
