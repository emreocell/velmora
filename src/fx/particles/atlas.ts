/** Tanecik atlası (4x4). R: örtü, GB: yüzey eğimi (ışık için), A: ısı. Ekran kartında bir kez çizilir. */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { NOISE2 } from './glsl';

export const CELL = { smokeA: 0, smokeB: 1, smokeC: 2, dust: 3, spark: 4, ember: 5, straw: 6, bird: 7, leaf: 8, chip: 9, flake: 10, fleck: 11, wisp: 12 } as const;
export const ATLAS_COLS = 4;
export const ATLAS_ROWS = 4;
const CELL_PIXELS = 256, PUFFS = 9;

const FRAG = /* glsl */ `
varying vec2 vUv; uniform int uPuffs;
${NOISE2}
/** Üst üste binen topaklardan kabarık yükseklik; fırça lifi gürültüyle gelir. */
float puff(vec2 p, float seed, float ragged) {
  vec2 w = p + (vec2(fbm2(p * 2.6 + seed), fbm2(p * 2.6 + seed + 40.)) - .5) * ragged;
  float h = 0.;
  for (int i = 0; i < uPuffs; i++) {
    vec2 c = (hash22(vec2(float(i), seed)) - .5) * .95; float r = .24 + .22 * hash21(vec2(seed, float(i)));
    h = max(h, sqrt(max(0., 1. - dot(w - c, w - c) / (r * r))) * (r + .25) + .25 * fbm2(w * 5. + seed + float(i)) * step(length(w - c), r));
  }
  return h * smoothstep(1., .62, length(p)) * (.75 + .5 * fbm2(vec2(p.x * 7. + p.y * 3., p.y * 13.) + seed));
}
float segment(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0., 1.)); }
void main() {
  vec2 g = vUv * vec2(${ATLAS_COLS}., ${ATLAS_ROWS}.), c = floor(g), p = (g - c) * 2. - 1.; float id = c.x + c.y * ${ATLAS_COLS}.;
  float r = length(p); vec4 o = vec4(0., .5, .5, 0.);
  if (id < 3.5) {
    float t0 = puff(p, id * 17.3 + 3., id > 2.5 ? 1.3 : .75);
    vec2 slope = vec2(dFdx(t0), dFdy(t0)) * ${(CELL_PIXELS / 2) * 0.03};
    o = vec4(clamp(t0 * 1.15, 0., 1.), clamp(.5 - slope * 3.2, 0., 1.), t0);
  } else if (id < 4.5) {
    float w = .16 * (1. - .75 * (p.x * .5 + .5)) + .015, d = abs(p.y) / w; // baş sağda, kuyruk solda ince
    o.a = exp(-d * d * 1.5) * smoothstep(-1., .5, p.x) * smoothstep(1., .86, p.x); o.r = o.a;
  } else if (id < 5.5) { o.a = exp(-r * r * 26.) + exp(-r * r * 5.) * .22 * smoothstep(1., .6, r); o.r = min(o.a, 1.); }
  else if (id < 6.5) { float bend = p.y - .22 * (1. - p.x * p.x) + .1; o.r = smoothstep(.075, .03, abs(bend) / (1.05 - p.x * .5)) * smoothstep(.96, .85, abs(p.x)); o.a = .3; }
  else if (id < 7.5) {
    vec2 q = vec2(abs(p.x), p.y);
    float wing = min(segment(q, vec2(0., -.05), vec2(.42, .22)) - .085 * (1.2 - q.x), segment(q, vec2(.42, .22), vec2(.93, .02)) - .075 * (1.08 - q.x));
    o.r = smoothstep(.02, -.01, min(wing, length(p * vec2(1.6, .75) - vec2(0., -.08)) - .14));
  } else if (id < 8.5) { // yaprak: bükük orta damar, iki yüzü ayrı eğimli
    float rib = p.y - .16 * sin(p.x * 2.2), half_ = .40 * pow(max(0., 1. - p.x * p.x), .75) * (1. - .28 * p.x), vein = abs(fract(p.x * 4.5 - abs(rib) * 3.) - .5);
    o.r = smoothstep(0., .035, half_ - abs(rib) + (noise2(p * 9.) - .5) * .05) + smoothstep(.028, .015, abs(rib)) * step(-1., p.x) * step(p.x, -.72); o.r = min(o.r, 1.);
    o.gb = vec2(.5 + .1 * sin(p.x * 3.), .5 + (rib > 0. ? .34 : -.30) + (vein - .25) * .25); o.a = .3;
  } else if (id < 9.5) { // kırık buz pulu: düz yüzlü, sivri
    float d = max(max(dot(p, vec2(.62, .78)) - .42, dot(p, vec2(-.86, .5)) - .38), max(dot(p, vec2(.35, -.93)) - .46, dot(p, vec2(-.6, -.8)) - .55)); d = max(d, dot(p, vec2(.98, -.2)) - .62);
    o.r = smoothstep(.015, -.015, d); float f = step(dot(p, vec2(.3, .95)) + .04, 0.), e = step(dot(p, vec2(.9, -.4)), .12);
    o.gb = mix(mix(vec2(.86, .62), vec2(.42, .9), e), mix(vec2(.62, .14), vec2(.16, .38), e), f); o.a = smoothstep(-.09, -.01, d);
  } else if (id < 10.5) { // kar: birbirine yapışmış birkaç boya lekesi
    float h = 0.; for (int i = 0; i < 5; i++) { float k = float(i); vec2 q = p - .3 * vec2(cos(k * 1.9), sin(k * 2.3)) * step(.5, k); h = max(h, smoothstep(.36, .2, length(q * vec2(1., 1.25)) + (noise2(p * 7. + k) - .5) * .2)); }
    o = vec4(h, .5 + p.x * .35, .5 + p.y * .35, h);
  } else if (id > 11.5 && id < 12.5) { // toz sürtmesi: kuru fırçayla ezilmiş yumuşak leke
    vec2 q = p + (vec2(fbm2(p * 2.2 + 4.), fbm2(p * 2.2 + 21.)) - .5) * vec2(.5, .8); float hair = noise2(vec2(p.x * 2.4 + 5., p.y * 15.)) * .6 + noise2(vec2(p.x * 5., p.y * 31.)) * .4;
    o.r = smoothstep(.92, .1, length(q * vec2(1., 1.45))) * smoothstep(.0, .75, hair + .35 - .5 * length(q)) * smoothstep(1., .8, r); o.gb = vec2(.5 + p.x * .3, .5 + p.y * .4 + (hair - .5) * .35);
  } else { // yanık pul: kıvrık kenar, içi delik
    float a = atan(p.y, p.x), edge = .5 + .2 * noise2(vec2(a * 1.4, 3.)) + .12 * sin(a * 3. + 1.), n = noise2(p * 4.5 + 2.);
    o.r = smoothstep(.02, -.02, r * vec2(1., 1.).x - edge * (.6 + .5 * n)); o.gb = vec2(.5 + (n - .5) * .8, .5 + (noise2(p * 4.5 + 9.) - .5) * .8); o.a = o.r * smoothstep(.16, .02, edge * (.6 + .5 * n) - r);
  }
  gl_FragColor = o;
}`;

/** Çizici başına tek atlas: bütün tanecikler paylaşır, son kullanan bırakınca gider. */
const baked = new WeakMap<THREE.WebGLRenderer, { target: THREE.WebGLRenderTarget; users: number }>();

const makeAtlas = (): { target: THREE.WebGLRenderTarget; material: THREE.ShaderMaterial } => ({
  target: new THREE.WebGLRenderTarget(ATLAS_COLS * CELL_PIXELS, ATLAS_ROWS * CELL_PIXELS, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }),
  material: new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: FRAG, uniforms: { uPuffs: { value: PUFFS } }, depthTest: false }),
});
const paintAtlas = (renderer: THREE.WebGLRenderer, { target, material }: ReturnType<typeof makeAtlas>): { target: THREE.WebGLRenderTarget; users: number } => {
  const quad = new FullScreenQuad(material), previous = renderer.getRenderTarget();
  renderer.setRenderTarget(target); quad.render(renderer); renderer.setRenderTarget(previous); quad.dispose(); material.dispose();
  const entry = { target, users: 0 }; baked.set(renderer, entry);
  return entry;
};

export const takeAtlas = (renderer: THREE.WebGLRenderer): THREE.Texture => {
  const entry = baked.get(renderer) ?? paintAtlas(renderer, makeAtlas()); entry.users++;
  return entry.target.texture;
};
export const dropAtlas = (renderer: THREE.WebGLRenderer): void => {
  const entry = baked.get(renderer);
  if (entry && --entry.users <= 0) { entry.target.dispose(); baked.delete(renderer); }
};

/** Yükleme ekranında: atlasın uzun derlemesi arkada yürür, ana iş parçacığı durmaz. */
export const prepareAtlas = async (renderer: THREE.WebGLRenderer): Promise<void> => {
  if (baked.has(renderer)) return;
  const atlas = makeAtlas(), sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), atlas.material), previous = renderer.getRenderTarget();
  // FullScreenQuad'ın üçgeninde normal yok. Fazladan öznitelik ayrı program derletir.
  sheet.geometry.deleteAttribute('normal');
  renderer.setRenderTarget(atlas.target);
  const ready = renderer.compileAsync(sheet, new THREE.Camera());
  renderer.setRenderTarget(previous);
  await ready;
  sheet.geometry.dispose();
  if (baked.has(renderer)) { atlas.target.dispose(); atlas.material.dispose(); } else paintAtlas(renderer, atlas);
};
