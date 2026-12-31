/** Yakın bulutlar: açılışta üç boyutlu dokuya pişen kütleler, kutularının içinde adım adım boyanır. İndirme yoktur. */
import {
  BackSide, BoxGeometry, InstancedBufferAttribute, InstancedBufferGeometry, type IUniform, LinearFilter, Mesh, RedFormat, RepeatWrapping, RGFormat, type Scene, ShaderMaterial, Vector3, Vector4, WebGL3DRenderTarget, type WebGLRenderer,
} from 'three';
import type { Quality, Rng } from '../contracts';
import { BLOBS, BOX_HEIGHT, CloudField, FLOOR, MAX_CLOUDS, SHAPES } from './cloudField';
import { CLOUD_PAINT } from './cloudGlsl';
import { Pass } from './fullscreen';
import { FOG, NOISE } from './glsl';
import { paintUniforms } from './uniforms';

/** Kütle ve ışık dokularının boyu; biçimler z boyunca art arda durur. */
const BODY = { x: 128, y: 80, z: 128 }, LIGHT = { x: 64, y: 40, z: 64 }, GRAIN = 32;
/** Dokuda saklanan uzaklığın yarı aralığı, birim kutu ölçüsünde. */
const RANGE = 0.3;
/** Güneş bu kadar (radyan) dönünce ışık yeniden pişer; her karede bu kadar dilim. */
const SUN_STEP = 0.012, SUN_JUMP = 0.12, SLICES_PER_FRAME = 32;
const STEPS: Record<Quality, number> = { low: 18, mid: 28, high: 42, ultra: 84 }, LIMIT: Record<Quality, number> = { low: 3, mid: 6, high: MAX_CLOUDS, ultra: MAX_CLOUDS };
/** Adım boyu katsayısı: az adım aynı derinliğe varsın. */
const COARSE: Record<Quality, number> = { low: 1.7, mid: 1.3, high: 1, ultra: 1 };

const WORLEY = /* glsl */`
vec3 hash33(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
/** Karnabahar kabarıklığı: hücre ortasında 0. wrap döşeme aralığı. */
float puff(vec3 p, float wrap){
  vec3 i = floor(p), f = p - i; float m = 1.;
  for (int c = -1; c <= 1; c++) for (int b = -1; b <= 1; b++) for (int a = -1; a <= 1; a++) { vec3 o = vec3(a, b, c), r = o + hash33(mod(i + o + 64. * wrap, wrap)) - f; m = min(m, dot(r, r)); }
  return sqrt(m);
}`;
const BODY_FRAGMENT = /* glsl */`
uniform vec4 uBlobs[${BLOBS}]; uniform float uSlice, uSeed;
${WORLEY}
void main(){
  vec3 p = (vec3(vUv, uSlice) * 2. - 1.) * vec3(1., ${BOX_HEIGHT}, 1.); float d = 9.;
  vec3 q = p + (vec3(puff(p * 2.3 + uSeed, 97.), puff(p * 2.3 + uSeed + 31., 97.), puff(p * 2.3 + uSeed + 57., 97.)) - .5) * .12;
  for (int i = 0; i < ${BLOBS}; i++) { float e = length(q - uBlobs[i].xyz) - uBlobs[i].w, h = max(0., .09 - abs(d - e)) / .09; d = min(d, e) - h * h * .0225; }
  float upper = smoothstep(${FLOOR.toFixed(2)}, ${(FLOOR + 0.3).toFixed(2)}, p.y);
  float big = puff(p * 5. + uSeed, 97.), mids = puff(p * 11. + uSeed * 3., 97.), fine = puff(p * 23. + uSeed * 7., 97.);
  d += (big - .64) * mix(.05, .17, upper) + (mids - .56) * mix(.02, .07, upper) * smoothstep(.75, .3, big) + (fine - .5) * .02;
  // Taban düzdür ama cetvelle çekilmez.
  float under = ${FLOOR.toFixed(2)} + (big - .5) * .045 + (mids - .5) * .03 - p.y, k = max(0., .06 - abs(d - under)) / .06;
  d = max(d, under) + k * k * .015;
  vec3 wall = vec3(1., ${BOX_HEIGHT}, 1.) - abs(p); d = max(d, .05 - min(wall.x, min(wall.y, wall.z)));
  outColor = vec4(clamp(.5 - d / ${(RANGE * 2).toFixed(2)}, 0., 1.), 1. - clamp(big * .68 + mids * .32, 0., 1.), 0., 1.);
}`;
const SHAPE_LOOKUP = /* glsl */`
uniform highp sampler3D uBody;
/** Birim kutudaki yerin dokudaki karşılığı; komşu biçime taşmaz. */
vec3 shapeUv(vec3 p, float shape){ vec3 u = p / vec3(1., ${BOX_HEIGHT}, 1.) * .5 + .5; return vec3(u.xy, (shape + clamp(u.z, .01, .99)) / ${SHAPES}.); }
float bodyAt(vec3 p, float shape){ return (.5 - textureLod(uBody, shapeUv(p, shape), 0.).r) * ${(RANGE * 2).toFixed(2)}; }
`;
const LIGHT_FRAGMENT = /* glsl */`
uniform vec3 uToSun; uniform float uSlice, uShape;
${SHAPE_LOOKUP}
float open(vec3 p, vec3 dir, float reach){
  float thick = 0., was = 0.;
  for (int i = 1; i <= 12; i++) {
    float k = float(i) / 12., t = k * k * reach + .01; vec3 q = p + dir * t;
    if (any(greaterThan(abs(q), vec3(1., ${BOX_HEIGHT}, 1.)))) break;
    thick += smoothstep(.03, -.05, bodyAt(q, uShape)) * (t - was); was = t;
  }
  return thick;
}
void main(){
  vec3 p = (vec3(vUv, uSlice) * 2. - 1.) * vec3(1., ${BOX_HEIGHT}, 1.);
  float sun = open(p, uToSun, 1.1), sky = open(p, normalize(vec3(.2, 1., .1)), .7) * .6 + open(p, normalize(vec3(-.8, .3, .5)), .5) * .4;
  outColor = vec4(exp(-sun * 7.) * .72 + exp(-sun * 1.7) * .28, exp(-sky * 5.), 0., 1.);
}`;
const GRAIN_FRAGMENT = /* glsl */`
uniform float uSlice; ${WORLEY}
void main(){ vec3 p = vec3(vUv, uSlice); outColor = vec4(puff(p * 4., 4.) * .6 + puff(p * 9., 9.) * .4, 0., 0., 1.); }`;

const VERTEX = /* glsl */`
attribute vec4 aAt; attribute vec4 aLook; uniform vec4 uMilk; uniform int uNearest; varying vec3 vWorld; flat varying vec4 vAt; flat varying vec4 vLook;
void main(){
  vAt = aAt; vLook = aLook; vWorld = aAt.xyz + position * aAt.w; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
  // Bulutun içindeyken ötekiler sütün ardında kalır; sönünce hiç çizilmezler.
  if (gl_InstanceID < uNearest) { vLook.y *= smoothstep(.92, .6, uMilk.w); if (vLook.y <= 0.) gl_Position = vec4(2., 2., 2., 1.); }
}`;
const FRAGMENT = /* glsl */`
varying vec3 vWorld; flat varying vec4 vAt; flat varying vec4 vLook;
uniform highp sampler3D uLit, uGrain; uniform int uSteps, uCheap; uniform float uCoarse; uniform vec3 uSunDir; uniform vec4 uFlash, uMilk; uniform float uTime; uniform mat4 projectionMatrix; uniform sampler2D uBrush;
${NOISE}${FOG}${CLOUD_PAINT}${SHAPE_LOOKUP}
/** Kameranın dibindeki duman seyrelir: gövde her zaman görünür. */
const float INSIDE_COARSE = .9, NEAR_CLEAR = 7., NEAR_FULL = 46.;
/** Son bakılan yerin dokusu: x kütle, y kıvrım; pürüz; pürüzsüz uzaklık. */
vec2 mass; float grain, skin;
float crust(vec3 p, float shape, vec3 drift){
  mass = textureLod(uBody, shapeUv(p, shape), 0.).rg; skin = (.5 - mass.r) * ${(RANGE * 2).toFixed(2)}; grain = .42;
  if (skin > .15) return skin;
  vec3 w = p * vAt.w / 46. + drift; float wide = textureLod(uGrain, w * .31 + 3., 0.).r, fine = uCheap > 1 ? wide : textureLod(uGrain, w, 0.).r;
  grain = fine * .5 + wide * .5; return skin + (fine - .42) * .036 + (wide - .42) * .06;
}
void main(){
  vec3 rd = normalize(vWorld - cameraPosition), ro = (cameraPosition - vAt.xyz) / vAt.w, inv = 1. / (rd + sign(rd) * 1e-6);
  vec3 a = (-vec3(1., ${BOX_HEIGHT}, 1.) - ro) * inv, b = (vec3(1., ${BOX_HEIGHT}, 1.) - ro) * inv, lo = min(a, b), hi = max(a, b);
  float t = max(max(lo.x, max(lo.y, lo.z)), NEAR_CLEAR / vAt.w), end = min(hi.x, min(hi.y, hi.z)), shape = vLook.x;
  float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  float left = 1., first = -1., erode = (1. - vLook.y) * .1; vec3 sum = vec3(0), drift = vec3(uTime * .012, uTime * -.02, uTime * .008);
  float toSun = max(0., dot(rd, uSunDisc)), back = pow(toSun, 7.); bool touched = false; float coarse = uCoarse * (1. + INSIDE_COARSE * uMilk.w), was = -1., before = 1.;
  for (int i = 0; i < uSteps; i++) {
    if (t > end || left < .05) break;
    vec3 p = ro + rd * t; float stride = clamp(t * .01, .018, .03) * coarse, d = crust(p, shape, drift) + erode;
    if (d > .008) { was = t; before = d; t += max(d * .8, stride * .55); continue; }
    if (!touched) {
      // İlk değme noktası iki adımın arasında aranır; yoksa yüzey basamak basamak görünür.
      touched = true; float a = was, b = t, da = before - .008, db = d - .008;
      if (a > 0.) for (int k = 0; k < 4; k++) { float m = mix(a, b, clamp(da / max(da - db, 1e-5), .12, .88)), dm = crust(ro + rd * m, shape, drift) + erode - .008; if (dm > 0.) { a = m; da = dm; } else { b = m; db = dm; } }
      t = b + dither * .003; p = ro + rd * t; d = crust(p, shape, drift) + erode;
    }
    float dense = smoothstep(.008, -.026, d) * smoothstep(NEAR_CLEAR, NEAR_FULL, t * vAt.w);
    float veil = 1. - exp(-dense * stride * vAt.w * .2);
    if (veil > .002) {
      vec2 light = textureLod(uLit, shapeUv(p, shape), 0.).rg;
      float face = clamp(.5 + (bodyAt(p + uSunDir * .05, shape) - skin) * 11., 0., 1.), crease = mass.g;
      float stroke = uCheap > 1 ? 0. : textureLod(uBrush, p.xy * 2.1 + p.z * 1.3, 1.).r - .5;
      float lit = light.r * (.2 + .8 * face) + (crease - .5) * .3 + stroke * .2 + (.42 - grain) * .8;
      sum += left * veil * cloudPaint(lit, clamp(light.g * (.6 + .8 * crease) + (crease - .45) * .7 + (.42 - grain) * .7, 0., 1.), back * light.r * (1. - dense * .7) * .5, rd);
      if (first < 0. && left < .93) first = t;
      left *= 1. - veil;
    }
    t += stride;
  }
  float cover = 1. - left; if (cover < .012) discard;
  vec3 c = cloudMood(sum / cover) + uFlash.rgb * uFlash.a * .5, at = cameraPosition + rd * (first < 0. ? t : first) * vAt.w;
  if (uMilk.w > 0.) {
    float lump = textureLod(uGrain, cameraPosition / 260. + rd * .3 + drift * .5, 0.).r * .65 + textureLod(uGrain, cameraPosition / 90. + rd * .75, 0.).r * .35;
    vec3 milk = mix(uMilk.rgb * vec3(.62, .57, .8), uMilk.rgb, smoothstep(0., 1., .5 + rd.y * .5 + toSun * toSun * .4 + (.42 - lump) * 2.4)); c = mix(c, milk, uMilk.w * .85);
  }
  vec4 clip = projectionMatrix * viewMatrix * vec4(at, 1.);
  gl_FragDepth = clip.z / clip.w * .5 + .5;
  gl_FragColor = vec4(mix(paintFog(c, at), c, uMilk.w * .8), min(1., cover * 1.04) * mix(1., sealGap(rd), smoothstep(80., 420., distance(at, cameraPosition))) * smoothstep(0., .5, vLook.y));
}`;

const volume = (size: { x: number; y: number; z: number }, format: typeof RGFormat | typeof RedFormat = RGFormat): WebGL3DRenderTarget => {
  const t = new WebGL3DRenderTarget(size.x, size.y, size.z, { format, depthBuffer: false });
  t.texture.minFilter = t.texture.magFilter = LinearFilter; t.texture.generateMipmaps = false;
  return t;
};

export class CloudVolume {
  readonly field: CloudField;
  private readonly body = volume({ ...BODY, z: BODY.z * SHAPES });
  private readonly light = volume({ ...LIGHT, z: LIGHT.z * SHAPES });
  private readonly grain = volume({ x: GRAIN, y: GRAIN, z: GRAIN }, RedFormat);
  private readonly bakeLight: Pass<{ uToSun: { value: Vector3 }; uSlice: { value: number }; uShape: { value: number }; uBody: IUniform }>;
  private readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly sun = new Vector3();
  /** Işığı pişecek sıradaki dilim; sona varınca durur. */ private slice = LIGHT.z * SHAPES;
  private limit = MAX_CLOUDS;
  /** Bulut içinin süt rengi; w kameranın içeride olma payı. */ readonly milk = { value: new Vector4() };

  constructor(private readonly renderer: WebGLRenderer, private readonly scene: Scene, rng: Rng, look: Record<string, IUniform>, quality: Quality) {
    this.field = new CloudField(rng);
    this.bakeLight = new Pass('bulut ışığı', { uToSun: { value: this.sun }, uSlice: { value: 0 }, uShape: { value: 0 }, uBody: { value: this.body.texture } }, LIGHT_FRAGMENT);
    const g = new InstancedBufferGeometry().copy(new BoxGeometry(2, BOX_HEIGHT * 2, 2) as unknown as InstancedBufferGeometry);
    g.setAttribute('aAt', new InstancedBufferAttribute(this.field.at, 4)); g.setAttribute('aLook', new InstancedBufferAttribute(this.field.look, 4));
    this.mesh = new Mesh(g, new ShaderMaterial({
      uniforms: { ...paintUniforms, ...look, uBody: { value: this.body.texture }, uLit: { value: this.light.texture }, uGrain: { value: this.grain.texture }, uSteps: { value: 0 }, uCoarse: { value: 1 }, uNearest: { value: 0 }, uMilk: this.milk },
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: BackSide,
    }));
    this.mesh.name = 'bulut hacmi'; this.mesh.frustumCulled = false; this.mesh.renderOrder = -890;
    scene.add(this.mesh);
    this.setQuality(quality); this.bake(rng);
  }

  setQuality(q: Quality): void { this.limit = LIMIT[q]; const u = this.mesh.material.uniforms; u.uSteps!.value = STEPS[q]; u.uCoarse!.value = COARSE[q]; }

  private bake(rng: Rng): void {
    const blobs = Array.from({ length: BLOBS }, () => new Vector4()), body = new Pass('bulut gövdesi', { uBlobs: { value: blobs }, uSlice: { value: 0 }, uSeed: { value: 0 } }, BODY_FRAGMENT);
    for (let s = 0; s < SHAPES; s++) {
      blobs.forEach((v, b) => v.fromArray(this.field.shapes, (s * BLOBS + b) * 4)); body.uniforms.uSeed.value = rng.range(3, 40);
      for (let z = 0; z < BODY.z; z++) { body.uniforms.uSlice.value = (z + 0.5) / BODY.z; body.draw(this.renderer, this.body, s * BODY.z + z); }
    }
    const grain = new Pass('bulut dokusu', { uSlice: { value: 0 } }, GRAIN_FRAGMENT), tile = this.grain.texture;
    tile.wrapS = tile.wrapT = tile.wrapR = RepeatWrapping;
    for (let z = 0; z < GRAIN; z++) { grain.uniforms.uSlice.value = (z + 0.5) / GRAIN; grain.draw(this.renderer, this.grain, z); }
    this.renderer.setRenderTarget(null); body.dispose(); grain.dispose();
  }

  update(eye: Vector3, sun: Vector3, shift: Vector3, amount: number, heightAt: (x: number, z: number) => number): void {
    const { field, mesh } = this;
    field.update(eye.x, eye.z, shift.x, shift.y, amount, this.limit, heightAt);
    mesh.visible = field.count > 0; mesh.geometry.instanceCount = field.count; mesh.material.uniforms.uNearest!.value = field.count - 1;
    mesh.geometry.getAttribute('aAt').needsUpdate = mesh.geometry.getAttribute('aLook').needsUpdate = true;
    this.relight(sun);
  }

  /** Güneş yürüdükçe ışığı dilim dilim, sıçrayınca bütünüyle yeniler. */
  private relight(sun: Vector3): void {
    const all = LIGHT.z * SHAPES, turned = this.sun.distanceTo(sun), u = this.bakeLight.uniforms;
    if (this.slice >= all) { if (turned < SUN_STEP) return; this.sun.copy(sun); this.slice = 0; }
    const stop = turned > SUN_JUMP ? all : Math.min(all, this.slice + SLICES_PER_FRAME);
    if (turned > SUN_JUMP) { this.sun.copy(sun); this.slice = 0; }
    for (; this.slice < stop; this.slice++) {
      u.uShape.value = Math.floor(this.slice / LIGHT.z); u.uSlice.value = ((this.slice % LIGHT.z) + 0.5) / LIGHT.z;
      this.bakeLight.draw(this.renderer, this.light, this.slice);
    }
    this.renderer.setRenderTarget(null);
  }

  dispose(): void {
    this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.bakeLight.dispose();
    for (const t of [this.body, this.light, this.grain]) t.dispose();
  }
}
