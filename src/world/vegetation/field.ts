/** Buğday, çayır otu, kır çiçekleri ve bölge yer bitkileri. Kamera çevresinde halka halka karolar; her halka bir ayrıntı düzeyi. */
import { BufferAttribute, BufferGeometry, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Sphere, type Texture, Vector3, Vector4 } from 'three';
import type { GameContext, Quality, System } from '../../contracts';
import { FOG, LIGHT, NOISE, SHADOW, WIND } from '../../render/glsl';
import { paintUniforms } from '../../render/uniforms';
import { Hands } from './hands';
import type { LandMaps } from './land';
import { JUMP } from './nearby';
import { type Bed, type Crop, type Look, makeSeeds, type Seeds, Sower, TUFT } from './sow';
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
  tile: number; perSquare: number; segments: number; look: Look;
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
const JUMP_MS = 8;
/** Ultra'da ekim işçilerdedir; ana döngü yalnız haritayı okur ve biten karoyu asar. Yürürken ve ışınlanınca kare başına. */
const ULTRA_MS = 2, ULTRA_FILL_MS = 5;
/** Ultra açılışta perde arkasında dolar: bir dilim ve en uzun bekleyiş. */
const OPEN_SLICE_MS = 12, OPEN_MS = 6000;
const TALLEST = 1.7;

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

/** ox, oz: işçiye verilen yer; `order` sıfırsa beklenen ekin yok. */
interface Tile extends Seeds { cx: number; cz: number; ox: number; oz: number; order: number; mesh: Mesh<InstancedBufferGeometry> }

const normal = new Vector3();
const makePaint = (spec: RingSpec, atlas: Texture, soft: boolean): ShaderMaterial => new ShaderMaterial({
  vertexShader: VERTEX, fragmentShader: FRAGMENT, side: DoubleSide, alphaToCoverage: soft,
  defines: { ...(soft ? { SOFT: 1 } : {}), ...(spec.look === 'clump' ? { CLUMP: 1 } : {}), ...(spec.look === 'flower' || spec.look === 'wild' ? { COLOR: 1 } : {}), DRY: TUFT.droop - 0.02, ...(spec.look === 'wild' ? { WILD: 1 } : {}), SPLAY: spec.look === 'clump' ? '.16' : '.42', CORN: spec.look === 'stalk' ? 'step(tile, 4.5)' : spec.look === 'clump' ? 'step(tile, 3.5)' : '0.', WILD_GAIN: spec.look === 'wild' ? '1.75' : '1.12' },
  uniforms: { ...paintUniforms, uRange: { value: new Vector4(...spec.range) }, uAtlas: { value: [spec.width, spec.turn] }, uAtlasMap: { value: atlas } },
});

class Ring {
  private readonly tiles: Tile[] = [];
  private readonly across: number;
  private readonly bed: Bed;
  private readonly sower: Sower;
  /** Ultra'nın tek çalışma alanı. Her karoda sadece çıkan bitkilerin yeri ayrılır. */ private readonly scratch: Seeds | null;
  private readonly base: BufferGeometry;
  private readonly group = new Group();
  /** Sıradaki ya da ana döngüde ekilen karo. */ private readonly job = { tile: null as Tile | null, cx: 0, cz: 0 };
  /** İşçiden dönen, asılmayı bekleyen karolar. */ private readonly ripe: { tile: Tile; crop: Crop }[] = [];
  private orders = 0;
  private ordered = 0;

  constructor(private readonly ctx: GameContext, private readonly spec: RingSpec, private readonly maps: LandMaps, private readonly material: ShaderMaterial, private readonly hands: Hands | null) {
    const [, , , end] = spec.range, ultra = ctx.quality === 'ultra', side = Math.floor(Math.sqrt(spec.perSquare) * spec.tile);
    this.across = Math.ceil((end * 2) / spec.tile) + 1;
    // Merkez karosunun iki yanında eşit yer olmalı.
    if (ultra && this.across % 2 === 0) this.across++;
    this.bed = { look: spec.look, tile: spec.tile, side, dry: ultra };
    this.sower = new Sower(this.bed);
    this.scratch = ultra ? makeSeeds(side ** 2) : null;
    this.base = ribbon(spec.segments);
    ctx.scene.add(this.group);
    for (let i = 0; i < this.across ** 2; i++) this.tiles.push(this.makeTile(ultra ? 0 : side ** 2));
  }

  set shown(on: boolean) { this.group.visible = on; }

  private makeTile(n: number): Tile {
    const { look, range } = this.spec, seeds = makeSeeds(n);
    const g = new InstancedBufferGeometry();
    g.setAttribute('position', this.base.getAttribute('position')); g.setIndex(this.base.getIndex());
    g.setAttribute('aRoot', new InstancedBufferAttribute(seeds.root, 4)); g.setAttribute('aLook', new InstancedBufferAttribute(seeds.look, 4, true)); g.setAttribute('aSlope', new InstancedBufferAttribute(seeds.slope, 2, true));
    g.instanceCount = 0; g.boundingSphere = new Sphere();
    const mesh = new Mesh(g, this.material);
    mesh.visible = false; mesh.matrixAutoUpdate = false;
    mesh.name = look === 'stalk' || look === 'clump' ? `ot ${range[3]} m` : look === 'flower' ? 'çiçek' : 'yaban';
    this.group.add(mesh);
    return { ...seeds, cx: NaN, cz: NaN, ox: NaN, oz: NaN, order: 0, mesh };
  }

  /** Görünürlüğü yeniler, süre yettikçe en yakın eksik karoyu kurar. Eksik kalmadıysa true. */
  update(eye: Vector3, deadline: number): boolean {
    const { job, ripe, hands } = this;
    if (!hands?.open) {
      do {
        if (!job.tile) { if (!this.next(eye)) return true; this.begin(); }
        if (this.sower.sow(deadline)) { this.hang(job.tile!, job.cx, job.cz, this.sower, this.scratch); job.tile = null; }
      } while (performance.now() < deadline);
      return false;
    }
    while (ripe.length) {
      const { tile, crop } = ripe.shift()!;
      tile.order = 0; this.ordered--;
      this.hang(tile, tile.ox, tile.oz, crop, crop);
      if (performance.now() >= deadline) break;
    }
    do {
      if (!this.next(eye)) return !this.ordered;
      if (!hands.free) break;
      this.order(hands);
    } while (performance.now() < deadline);
    job.tile = null;
    return false;
  }

  /** Karoları tarar; kurulacak en yakın karoyu işe koyar. */
  private next(eye: Vector3): boolean {
    const { tile, range } = this.spec, { terrain } = this.ctx, end = range[3], n = this.across, half = Math.floor(n / 2), ix = Math.floor(eye.x / tile), iz = Math.floor(eye.z / tile), { job } = this;
    let nearest = Infinity;
    for (let j = -half; j <= half; j++) for (let i = -half; i <= half; i++) {
      const cx = ix + i, cz = iz + j, t = this.tiles[(((cx % n) + n) % n) + (((cz % n) + n) % n) * n]!;
      const dx = Math.max(0, Math.abs((cx + 0.5) * tile - eye.x) - tile / 2), dz = Math.max(0, Math.abs((cz + 0.5) * tile - eye.z) - tile / 2), flat = dx * dx + dz * dz, ready = t.cx === cx && t.cz === cz;
      t.mesh.visible = ready && flat < end * end && t.mesh.geometry.instanceCount > 0;
      if (ready || flat >= Math.min(end * end, nearest) || (t.order && t.ox === cx && t.oz === cz)) continue;
      // Yüksekten uçarken kısa menzilli halka yere yetişmez; kurulmaz.
      const drop = Math.max(0, Math.abs(eye.y - terrain.heightAt((cx + 0.5) * tile, (cz + 0.5) * tile)) - tile * 0.6 - TALLEST);
      if (flat + drop * drop >= end * end) continue;
      nearest = flat; job.tile = t; job.cx = cx; job.cz = cz;
    }
    return nearest < Infinity;
  }

  private begin(): void {
    const { tile: t, cx, cz } = this.job, { tile } = this.spec;
    t!.cx = NaN;
    this.sower.lattice.load(this.ctx.terrain, this.maps, cx * tile, cz * tile, tile);
    this.sower.start(cx, cz, this.scratch ?? t!);
  }

  private order(hands: Hands): void {
    const { cx, cz } = this.job, t = this.job.tile!, { tile } = this.spec, { lattice } = this.sower, order = ++this.orders;
    if (!t.order) this.ordered++;
    t.cx = NaN; t.ox = cx; t.oz = cz; t.order = order; this.job.tile = null;
    lattice.load(this.ctx.terrain, this.maps, cx * tile, cz * tile, tile);
    hands.send({ bed: this.bed, cx, cz, sheet: lattice.copy() }, (crop) => {
      // Kamera uzaklaştı, karo başka yere verildi.
      if (t.order !== order) return;
      if (crop) this.ripe.push({ tile: t, crop }); else { t.order = 0; this.ordered--; }
    });
  }

  /** Biten karoyu sahneye asar. `seeds` karonun kendi belleği değilse oradan kopyalanır. */
  private hang(t: Tile, cx: number, cz: number, { count, low, high }: Pick<Crop, 'count' | 'low' | 'high'>, seeds: Seeds | null): void {
    const { tile } = this.spec, g = t.mesh.geometry;
    if (count * 4 > t.root.length) {
      g.dispose();
      Object.assign(t, makeSeeds(Math.min(this.bed.side ** 2, 2 ** Math.ceil(Math.log2(count)))));
      g.setAttribute('aRoot', new InstancedBufferAttribute(t.root, 4));
      g.setAttribute('aLook', new InstancedBufferAttribute(t.look, 4, true));
      g.setAttribute('aSlope', new InstancedBufferAttribute(t.slope, 2, true));
    }
    if (seeds && count) { t.root.set(seeds.root.subarray(0, count * 4)); t.look.set(seeds.look.subarray(0, count * 4)); t.slope.set(seeds.slope.subarray(0, count * 2)); }
    g.instanceCount = count; t.cx = cx; t.cz = cz;
    if (count) { t.mesh.visible = true; g.boundingSphere!.set(normal.set((cx + 0.5) * tile, (low + high) / 2 + TALLEST / 2, (cz + 0.5) * tile), Math.hypot(tile * 0.71, (high - low) / 2 + TALLEST)); }
    for (const a of ['aRoot', 'aLook', 'aSlope']) g.getAttribute(a).needsUpdate = true;
  }

  dispose(): void {
    this.group.removeFromParent(); this.ripe.length = 0;
    for (const t of this.tiles) { t.order = 0; t.mesh.geometry.dispose(); }
    this.base.dispose();
  }
}

export class Field implements System {
  readonly id = 'field';
  private rings: Ring[] = [];
  /** Yeni tarla dolana dek ekranda kalan eski tarla. */ private old: Ring[] = [];
  /** Boyalar alan yaşadıkça durur: kaliteye dönünce yeniden derlenmez. */ private readonly paints = new Map<Quality, ShaderMaterial[]>();
  private hands: Hands | null = null;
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
    if (this.ctx.quality !== 'ultra') return;
    const end = performance.now() + OPEN_MS;
    // İşçinin yanıtı ancak zamanlayıcıyla araya girebilir.
    do { this.update(ULTRA_MS, OPEN_SLICE_MS); await new Promise((done) => setTimeout(done)); } while (this.filling && this.rings.length && performance.now() < end);
  }

  setQuality(q: Quality): void {
    const { ctx, maps } = this, held = this.rings.length > 0 && (q === 'ultra' || this.quality === 'ultra' || this.old.length > 0);
    this.changing = this.rings.length > 0;
    if (held && !this.old.length) this.old = this.rings; else this.rings.forEach((r) => r.dispose());
    this.hands?.dispose(); this.hands = q === 'ultra' && typeof Worker !== 'undefined' ? new Hands() : null;
    this.quality = q;
    let paints = this.paints.get(q);
    if (!paints) this.paints.set(q, paints = RINGS[q].map((s) => makePaint(s, s.look === 'flower' ? this.flowers : s.look === 'wild' ? this.wild : this.atlas, q !== 'low')));
    this.rings = RINGS[q].map((s, i) => new Ring(ctx, s, maps, paints[i]!, this.hands));
    this.filling = q === 'ultra' || this.changing;
    if (held) for (const r of this.rings) r.shown = false;
    this.last.set(NaN, 0, 0);
  }

  /** Işınlanmadan sonra bütün halkalar doldu. */ get grown(): boolean { return !this.filling; }
  update(share = BUILD_MS, fill = ULTRA_FILL_MS): void {
    const p = this.ctx.camera.position, first = Number.isNaN(this.last.x);
    if (Math.hypot(p.x - this.last.x, p.z - this.last.z) >= JUMP) this.filling = true;
    const ultra = this.ctx.quality === 'ultra';
    const budget = ultra ? fill : this.changing || this.ctx.quality === 'low' ? JUMP_MS : Infinity;
    const deadline = first && !this.filling ? Infinity : performance.now() + (this.filling ? budget : ultra && share === BUILD_MS ? ULTRA_MS : share);
    let complete = true;
    // Uzak ekin, kameranın dibindeki çiçeğin sırasını bekletmesin.
    for (let i = 0; i < this.rings.length; i++) {
      const now = performance.now(), left = this.rings.length - i;
      const until = ultra ? now + (deadline - now) / left : deadline;
      if (!this.rings[i]!.update(p, until)) complete = false;
    }
    if (complete) {
      this.filling = this.changing = false;
      if (this.old.length) { for (const r of this.rings) r.shown = true; for (const r of this.old) r.dispose(); this.old = []; }
    }
    this.last.copy(p);
  }

  dispose(): void { this.hands?.dispose(); for (const r of [...this.rings, ...this.old]) r.dispose(); this.rings = this.old = []; for (const m of [...this.paints.values()].flat()) m.dispose(); this.atlas.dispose(); this.flowers.dispose(); this.wild.dispose(); }
}
