/** Buz sütunu: iğne uçlu, yarı saydam, dikine çizik prizma. Dipte ışır, gövdesinde pembe ve mor yansır, tepeden çatlayarak dağılır. */
import * as THREE from 'three';
import { Lanes, template, type Air, type Part } from '../lanes';
import { NOISE2 } from '../particles/glsl';
import { CRACK, ICE_RAMP } from './leaf-paint';

export interface SpireSpec {
  root: THREE.Vector3;
  /** Yatıklık, birim boyda yatay kayma */ lean: THREE.Vector3;
  high: number; width: number;
  /** İğnenin başladığı pay */ needle: number;
  /** Gövdedeki renkli yansıma, 0..1 */ hue: number;
  delay: number; grow: number; stay: number; fade: number;
}
export const spireSpec = (o: Partial<SpireSpec>): SpireSpec => template({ root: new THREE.Vector3(), lean: new THREE.Vector3(), high: 8, width: 0.7, needle: 0.55, hue: 0.6, delay: 0, grow: 0.35, stay: 2, fade: 0.7, ...o });

const SIDES = 6;
const VERT = /* glsl */ `
attribute vec4 aRoot, aForm, aLife, aTilt; // kök+doğum | boy, en, iğne, renk | büyü, kal, sön, tohum | yatıklık.xz
uniform float uTime; varying vec4 vRun; varying vec3 vWorld, vNormal; varying vec4 vForm;
void main() {
  float age = uTime - aRoot.w; if (age < 0. || age >= aLife.x + aLife.y + aLife.z) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float g = min(age / aLife.x, 1.), gone = clamp((age - aLife.x - aLife.y) / aLife.z, 0., 1.), open = 1. - pow(1. - g, 3.) + .1 * sin(g * 3.14159), h = position.y, face = position.z, seed = aLife.w;
  float turn = (face + position.x * .5 + .5) * ${(Math.PI * 2 / SIDES).toFixed(5)} + seed, middle = (face + .5) * ${(Math.PI * 2 / SIDES).toFixed(5)} + seed, uneven = .72 + .5 * fract(sin((mod(face + position.x * .5 + .5, ${SIDES}.) + 1.) * 12.9 + seed) * 43.7);
  float body = mix(1.12, .86, smoothstep(0., aForm.z, h)) * (1. - max(0., (h - aForm.z) / (1. - aForm.z))), r = aForm.y * .5 * uneven * max(body, 0.);
  vec3 p = aRoot.xyz + vec3(cos(turn) * r, h * aForm.x * open, sin(turn) * r); p.xz += aTilt.xy * h * aForm.x * open; p.y -= gone * gone * aForm.x * .12;
  vNormal = normalize(mix(vec3(cos(turn), .12, sin(turn)), vec3(cos(middle), .12, sin(middle)), .6)); vWorld = p; vRun = vec4(position.x, h, gone, seed + face * 3.7); vForm = vec4(aForm.x * open, aForm.y, aForm.w, 1. - g);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;

const FRAG = /* glsl */ `
uniform float uFlash; uniform vec3 uSun, uSky, uSunDir; varying vec4 vRun, vForm; varying vec3 vWorld, vNormal; ${NOISE2}${ICE_RAMP}${CRACK}
void main() {
  float u = vRun.x, h = vRun.y, gone = vRun.z, seed = vRun.w, y = h * vForm.x; vec3 n = normalize(vNormal), eye = normalize(cameraPosition - vWorld); float near = max(dot(n, eye), 0.);
  float band = noise2(vec2(u * 1.6 + seed, y * .16)), streak = noise2(vec2(u * 2.6 + seed * 2., y * .3)), hair = noise2(vec2(u * 11. + band * 3. + seed, y * .55)), slab = noise2(vec2(seed + u * .6, y * .7)); hair = mix(.5, hair, smoothstep(1., .3, fwidth(u) * 19.));
  float split = crack(vec2(u * .5 + seed, y * .42)), line = smoothstep(.07, .01, split) * smoothstep(.45, .7, slab), rim = smoothstep(.72, .98, abs(u) + (hair - .5) * .3) * smoothstep(.25, .6, streak + .25), foot = exp(-y * .55) * (.35 + .65 * streak), tip = smoothstep(.55, 1., h);
  float hole = noise2(vec2(u * 1.7 + seed, y * 1.3)) * .7 + hair * .3, eaten = gone * 1.9 - (1. - h) * .8 - hole * .5; if (eaten > .12) discard; float ember = smoothstep(-.12, .1, eaten) * step(.001, gone);
  float t = .16 + .34 * near * near + .34 * (streak - .3) + .13 * (hair - .5) + .22 * (band - .5) + .6 * rim + .35 * line + .7 * foot + .22 * tip + .3 * vForm.w + .7 * ember - .2 * smoothstep(.55, .3, band) * (1. - rim);
  float day = clamp(dot(uSky, vec3(.33)) * 1.25, .6, 1.); vec3 c = iceRamp(clamp(t, .1, 1.08)) * day;
  float glaze = smoothstep(.42, .72, band) * (1. - foot) * vForm.z; c = mix(c, c * vec3(1.35, .62, 1.12) + vec3(.22, .03, .26), glaze * .75 * (1. - .6 * tip)); c = mix(c, c * vec3(.6, 1.2, 1.05), smoothstep(.45, .25, band) * vForm.z * .5);
  float glint = pow(max(dot(reflect(-eye, n), uSunDir), 0.), 14.), through = pow(max(dot(-eye, uSunDir), 0.), 2.);
  c += uSun * (glint * .35 * hair + through * .22 * streak) * vec3(1.1, .7, .62) + iceRamp(.95) * uFlash * (.12 + .5 * rim + line * .5);
  float a = mix(.36 + .3 * streak + .2 * (1. - near), .97, clamp(rim + foot + line * .6 + tip * .5 + ember, 0., 1.)) * smoothstep(.6, 3., distance(vWorld, cameraPosition)) * smoothstep(.12, 0., eaten); gl_FragColor = vec4(c * a, a);
  #include <colorspace_fragment>
}`;

const ROWS = [0, 0.06, 0.2, 0.42, 0.6, 0.78, 0.9, 1];
/** x yüzdeki yer -1..1, y boy, z yüz sırası */
const prism = (): THREE.BufferGeometry => {
  const pos: number[] = [], idx: number[] = [];
  for (let f = 0; f < SIDES; f++) ROWS.forEach((h, i) => { const o = pos.length / 3; pos.push(-1, h, f, 1, h, f); if (i < ROWS.length - 1) idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
};
const enum L { root, form, life, tilt }
const ORDER = 12;

export class Spires implements Part {
  readonly object: THREE.Mesh;
  /** Çınlama ışığı */
  flash = 0;
  private time = 0;
  private readonly lanes: Lanes;
  private readonly material: THREE.ShaderMaterial;

  constructor(capacity: number) {
    this.lanes = new Lanes(prism(), ['aRoot', 'aForm', 'aLife', 'aTilt'], capacity);
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, premultipliedAlpha: true, depthWrite: false,
      uniforms: { uTime: { value: 0 }, uFlash: { value: 0 }, uSun: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) } },
    });
    this.object = new THREE.Mesh(this.lanes.geometry, this.material); this.object.frustumCulled = false; this.object.renderOrder = ORDER;
  }
  add(s: SpireSpec): void {
    this.lanes.span.add(this.time + s.delay, s.grow + s.stay + s.fade);
    const l = this.lanes, i = l.next(); l.put(L.root, i, s.root.x, s.root.y, s.root.z, this.time + s.delay); l.put(L.form, i, s.high, s.width, s.needle, s.hue);
    l.put(L.life, i, s.grow, s.stay, s.fade, Math.abs(s.root.x * 7.3 + s.root.z * 3.1) % 17); l.put(L.tilt, i, s.lean.x, s.lean.z, 0, 0);
  }
  light(a: Air): void { const u = this.material.uniforms; u.uSun!.value.copy(a.sun); u.uSky!.value.copy(a.sky); u.uSunDir!.value.copy(a.sunDir); }
  update(dt: number): void { this.time += dt; this.object.visible = this.lanes.span.active(this.time); this.material.uniforms.uTime!.value = this.time; this.material.uniforms.uFlash!.value = this.flash; this.lanes.flush(); }
  clear(): void { this.time = this.flash = 0; this.lanes.clear(); }
  dispose(): void { this.object.removeFromParent(); this.lanes.geometry.dispose(); this.material.dispose(); }
}
