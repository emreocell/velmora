/** Buz yelkeni: dibi geniş, ucu rüzgâra kıvrılan dev dalga. Şişkin yüzey; bir kenarı ak ışık, öteki kenarı mürekkep. */
import * as THREE from 'three';
import { Lanes, template, type Air, type Part } from '../lanes';
import { NOISE2 } from '../particles/glsl';
import { CRACK, ICE_RAMP } from './leaf-paint';

export interface SailSpec {
  root: THREE.Vector3;
  /** Ucun kıvrıldığı yatay yön, birim */ along: THREE.Vector3;
  high: number; width: number;
  /** Ucun öne taşması, en cinsinden */ hook: number;
  /** Şişkinlik ve izleyene yatıklık, m */ belly: number; lean: number;
  delay: number; grow: number; stay: number; fade: number;
}
export const sailSpec = (o: Partial<SailSpec>): SailSpec => template({ root: new THREE.Vector3(), along: new THREE.Vector3(1, 0, 0), high: 4, width: 2, hook: 1.2, belly: 0.6, lean: 0.5, delay: 0, grow: 0.3, stay: 0.8, fade: 0.6, ...o });

const VERT = /* glsl */ `
attribute vec4 aRoot, aForm, aLife, aLean; // kök+doğum | yön.xz, boy, en | büyü, kal, sön, kanca | şişkin, yatık
uniform float uTime; varying vec4 vRun; varying vec3 vWorld, vNormal; varying vec2 vSize;
vec2 arc(vec2 a, vec2 b, vec2 c, float t) { return mix(mix(a, b, t), mix(b, c, t), t); }
vec3 at(vec2 k, float hook, float open) {
  float W = aForm.w * .5; vec2 tip = vec2(W * 2. * hook, 1.), left = arc(vec2(-W, 0.), vec2(-W * .25 + hook * W * .2, 1.06), tip, k.x), right = arc(vec2(W, 0.), vec2(W * (.35 + hook * .35), .74), tip, k.x), q = mix(left, right, k.y);
  float z = aLean.x * (1. - pow(2. * k.y - 1., 2.)) * sin(k.x * 2.8 + .25) + aLean.y * k.x * k.x; return vec3(q.x, q.y * aForm.z * open, z);
}
void main() {
  float age = uTime - aRoot.w; if (age < 0. || age >= aLife.x + aLife.y + aLife.z) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float g = min(age / aLife.x, 1.), gone = clamp((age - aLife.x - aLife.y) / aLife.z, 0., 1.), open = 1. - pow(1. - g, 3.) + .16 * sin(g * 3.14159), hook = aLife.w * mix(.1, 1., smoothstep(.1, 1.15, age / aLife.x));
  vec2 k = position.xy; vec3 l = at(k, hook, open), du = at(k + vec2(.02, 0.), hook, open) - l, dv = at(k + vec2(0., .04), hook, open) - l, n = normalize(cross(dv, du) + 1e-5), X = vec3(aForm.x, 0., aForm.y), Z = vec3(-aForm.y, 0., aForm.x);
  vec3 p = aRoot.xyz + X * l.x + Z * l.z; p.y += l.y - .12 * aForm.z * gone * gone; vWorld = p; vNormal = X * n.x + vec3(0., n.y, 0.) + Z * n.z; vRun = vec4(k.x, k.y * 2. - 1., gone, fract(dot(aRoot.xz, vec2(1.7, 3.1))) * 40.); vSize = vec2(aForm.w, aForm.z);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;

const FRAG = /* glsl */ `
uniform float uTime, uFlash; uniform vec3 uSun, uSky, uSunDir; varying vec4 vRun; varying vec3 vWorld, vNormal; varying vec2 vSize; ${NOISE2}${ICE_RAMP}${CRACK}
void main() {
  float s = vRun.x, v = vRun.y, gone = vRun.z, seed = vRun.w; vec2 m = vec2((v * .5 + .5) * vSize.x * (1. - s * .8), s * vSize.y), eyeless = m + seed; vec3 n = normalize(vNormal), eye = normalize(cameraPosition - vWorld); if (dot(n, eye) < 0.) n = -n;
  float comb = noise2(vec2(v * 6. + seed, s * vSize.y * .45)), hair = noise2(vec2(v * 26. + comb * 5. + seed, s * vSize.y * .8)), slab = noise2(eyeless * .55), lee = 1. - v, wind = 1. + v; // v -1 rüzgâr yanı, +1 kuytu
  float torn = (hair - .5) * .35 + (comb - .5) * .3, f = min(lee, wind) + torn * .22 * smoothstep(.0, .4, s); vec2 q = mat2(.82, .57, -.57, .82) * eyeless * vec2(.8, .34); float split = crack(q), fine = crack(q * 2.7 + 7.), grit = noise2(eyeless * 7.);
  f -= smoothstep(0., .4, gone * 1.5 - hash21(floor(eyeless * 1.6 + (slab - .5) * 2.))) * 2.; float edge = max(fwidth(f), .012), a = smoothstep(.015, .015 + edge * 1.5, f); if (a < .02) discard;
  float dash = noise2(vec2(v * 58. + comb * 9. + seed, s * vSize.y * 1.7)); dash = mix(.5, dash, smoothstep(1.4, .5, fwidth(v) * 58.));
  float bright = smoothstep(.34 + .5 * s, .02, wind + torn * 1.7 + (dash - .5) * .22), ink = smoothstep(.10 + .34 * s * hair + .16 * (dash - .5), .04, lee) * smoothstep(.2, .5, s + (comb - .5) * .3), line = (smoothstep(.030, .006, split) + .35 * smoothstep(.045, .01, fine) * smoothstep(.4, .7, slab)) * (.35 + .9 * grit) * smoothstep(1.05, .5, s), foot = exp(-s * 5.5), node = smoothstep(.16, .0, split) * smoothstep(.55, .85, slab);
  float fres = pow(1. - max(dot(n, eye), 0.), 3.), flank = smoothstep(.75, .1, lee) * (1. - bright); float t = .30 + .34 * (comb - .35) + .24 * (hair - .5) + .22 * (dash - .5) + .12 * slab - .10 * flank + .66 * bright + .5 * line + .5 * foot * (.4 + dash) + .12 * fres + .26 * node; t = mix(t, .04, ink);
  float day = clamp(dot(uSky, vec3(.33)) * 1.2, .5, 1.), through = pow(max(dot(-eye, uSunDir), 0.), 2.), glint = pow(max(dot(reflect(-eye, n), uSunDir), 0.), 18.);
  float warm = bright * smoothstep(.1, .65, s) * (.35 + .65 * through); vec3 c = iceRamp(t) * mix(vec3(day), vec3(day) * vec3(1.05, .80, .78), warm) + iceRamp(.95) * uFlash * (.12 + line + bright * .5) + uSun * (bright * (.22 + .5 * through) * smoothstep(.05, .5, s) + glint * .2 + through * .1 * comb) * (1. - ink) * vec3(1.1, .72, .62);
  a *= mix(.40 + .16 * slab + .1 * comb, .96, clamp(bright + ink + line * .7 + foot * .7 + fres * .4, 0., 1.)) * smoothstep(.0, .05, s - .05 * hair) * smoothstep(.5, 3., distance(vWorld, cameraPosition)); gl_FragColor = vec4(c * a, a);
  #include <colorspace_fragment>
}`;

const LONG = 22;
const ACROSS = 10;
const sheet = (): THREE.BufferGeometry => {
  const pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= LONG; i++) for (let j = 0; j <= ACROSS; j++) { pos.push(i / LONG, j / ACROSS, 0); if (i < LONG && j < ACROSS) { const o = i * (ACROSS + 1) + j, q = o + ACROSS + 1; idx.push(o, q, o + 1, q, q + 1, o + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
};
const enum L { root, form, life, lean }
const ORDER = 12;

export class Sails implements Part {
  readonly object: THREE.Mesh;
  /** Çınlama ışığı */
  flash = 0;
  private time = 0;
  private readonly lanes: Lanes;
  private readonly material: THREE.ShaderMaterial;

  constructor(capacity: number) {
    this.lanes = new Lanes(sheet(), ['aRoot', 'aForm', 'aLife', 'aLean'], capacity);
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, uFlash: { value: 0 }, uSun: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) } },
    });
    this.object = new THREE.Mesh(this.lanes.geometry, this.material); this.object.frustumCulled = false; this.object.renderOrder = ORDER;
  }
  add(s: SailSpec): void {
    this.lanes.span.add(this.time + s.delay, s.grow + s.stay + s.fade);
    const l = this.lanes, i = l.next(); l.put(L.root, i, s.root.x, s.root.y, s.root.z, this.time + s.delay); l.put(L.form, i, s.along.x, s.along.z, s.high, s.width);
    l.put(L.life, i, s.grow, s.stay, s.fade, s.hook); l.put(L.lean, i, s.belly, s.lean, 0, 0);
  }
  light(a: Air): void { const u = this.material.uniforms; u.uSun!.value.copy(a.sun); u.uSky!.value.copy(a.sky); u.uSunDir!.value.copy(a.sunDir); }
  update(dt: number): void { this.time += dt; this.object.visible = this.lanes.span.active(this.time); this.material.uniforms.uTime!.value = this.time; this.material.uniforms.uFlash!.value = this.flash; this.lanes.flush(); }
  clear(): void { this.time = this.flash = 0; this.lanes.clear(); }
  dispose(): void { this.object.removeFromParent(); this.lanes.geometry.dispose(); this.material.dispose(); }
}
