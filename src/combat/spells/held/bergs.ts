/** Yerden kabaran buzul blokları: dikine oluklu duvar, çıkıntılı kar şapkası, koyu mavi dip. Kalkar, durur, dışa yatıp çöker. */
import * as THREE from 'three';
import { Lanes, template, type Air, type Part } from '../../../fx/lanes';
import { CRACK, ICE_RAMP } from '../../../fx/arcane/leaf-paint';
import { NOISE2 } from '../../../fx/particles/glsl';

export interface BergSpec {
  root: THREE.Vector3;
  /** Yatacağı ve çökeceği yön, yatay birim */ out: THREE.Vector3;
  high: number; width: number; depth: number;
  /** Boyunun payı olarak dışa kaçış */ lean: number;
  /** 0 düz sırt, 1 sivri doruk */ peak: number;
  delay: number; grow: number; stay: number; fade: number;
}
export const bergSpec = (o: Partial<BergSpec>): BergSpec => template({ root: new THREE.Vector3(), out: new THREE.Vector3(1, 0, 0), high: 5, width: 3, depth: 2, lean: 0.2, peak: 0.4, delay: 0, grow: 0.3, stay: 1.5, fade: 0.8, ...o });

const VERT = /* glsl */ `
attribute vec4 aRoot, aOut, aForm, aLife; // kök+doğum | yön.xz, yatıklık, sivrilik | boy, en, derinlik, tohum | büyü, kal, sön
uniform float uTime; varying vec4 vRun; varying vec4 vForm; varying vec3 vWorld, vNormal;
${NOISE2}
vec3 body(float u, float h, float seed) {
  float a = u * 6.28318, c = cos(a), s = sin(a), crown = smoothstep(mix(.84, .6, aOut.w), 1., h), flute = noise2(vec2(c, s) * 2.6 + seed) * .6 + noise2(vec2(c, s) * 6. + seed * 2.) * .4, tooth = noise2(vec2(c, s) * 3.7 + seed * 5.);
  float shrink = mix(1., .16, aOut.w * h) * (1. - crown * crown * .97) * (1.08 - .2 * smoothstep(0., .35, h) + .2 * smoothstep(.5, .74, h)), r = (.74 + .5 * flute) * shrink;
  float x = sign(c) * pow(abs(c), .58) * r * aForm.y * .5, z = sign(s) * pow(abs(s), .58) * r * aForm.z * .5, skyline = .56 + .4 * noise2(vec2(c * 1.4 + seed * 3., s + seed)) + .38 * smoothstep(.3, .75, tooth);
  float y = h * aForm.x * mix(1., skyline, smoothstep(.3, .9, h) * (1. - crown * .6) * (1. - aOut.w * .5)), jut = (tooth - .5) * smoothstep(.4, .8, h) * .5; return vec3(x * (1. + jut), y, z * (1. + jut) + aOut.z * aForm.x * h * h);
}
void main() {
  float age = uTime - aRoot.w; if (age < 0. || age >= aLife.x + aLife.y + aLife.z) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float g = min(age / aLife.x, 1.), gone = clamp((age - aLife.x - aLife.y) / aLife.z, 0., 1.), seed = aForm.w, u = position.x, h = position.y, open = 1. - pow(1. - g, 3.) + .13 * sin(g * 3.14159) * g;
  vec3 p = body(u, h, seed), du = body(u + .015, h, seed) - body(u - .015, h, seed), dh = body(u, min(h + .02, .995), seed) - body(u, h - .02, seed), n = normalize(cross(dh, du) + vec3(0., 1e-5, 0.));
  float fall = gone * gone * 1.05; mat2 tip = mat2(cos(fall), sin(fall), -sin(fall), cos(fall)); p.zy = tip * p.zy; n.zy = tip * n.zy; p.y -= (1. - open) * aForm.x * 1.05 + gone * gone * aForm.x * .5;
  mat3 turn = mat3(vec3(-aOut.y, 0., aOut.x), vec3(0., 1., 0.), vec3(aOut.x, 0., aOut.y)); vec3 w = aRoot.xyz + turn * p;
  vNormal = turn * n; vWorld = w; vRun = vec4(u, h, gone, seed); vForm = vec4(aForm.x, aForm.y, abs(sin(u * 12.56636)), 1. - g); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
}`;
const FRAG = /* glsl */ `
uniform float uFlash; uniform vec3 uSun, uSky, uSunDir; varying vec4 vRun, vForm; varying vec3 vWorld, vNormal; ${NOISE2}${ICE_RAMP}${CRACK}
void main() {
  float a = smoothstep(1.4, 3.6, distance(vWorld, cameraPosition)); if (a < .01) discard;
  float u = vRun.x, h = vRun.y, gone = vRun.z, seed = vRun.w, y = h * vForm.x, ring = u * (vForm.y * 3.); vec3 n = normalize(vNormal), eye = normalize(cameraPosition - vWorld); if (dot(n, eye) < 0.) n = -n; float near = dot(n, eye), rim = pow(1. - near, 2.6);
  float loop = min(u, 1. - u); vec2 wall = vec2(mix(ring, vForm.y * 3. * loop, .0), y); float bend = noise2(vec2(y * .5 + seed, 3.)) - .5;
  float flute = noise2(vec2(ring * 1.1 + bend * 1.4 + seed, y * .16)), streak = noise2(vec2(ring * 3.4 + bend * 3. + seed * 2., y * .34)), hair = noise2(vec2(ring * 12. + flute * 4., y * .8)), strata = noise2(vec2(seed * 2. + ring * .16, y * 1.5 + flute * 1.2));
  hair = mix(.5, hair, smoothstep(1.2, .3, fwidth(ring) * 12.)); float seam = smoothstep(.42, .7, strata), line = seam > .01 ? smoothstep(.085, .01, crack(vec2(ring * .5 + seed, y * .38) + bend * .3)) * seam : 0., chisel = smoothstep(.86, 1., vForm.z + (hair - .5) * .2) * smoothstep(.3, .6, streak);
  float snow = smoothstep(.34, .62, n.y + (hair - .5) * .5 + (streak - .5) * .35) * smoothstep(.45, .62, h), foot = exp(-y * .9) * (.35 + .65 * streak);
  float ember = 0.; if (gone > .001) { float hole = noise2(vec2(ring * .8 + seed, y * .9)) * .7 + hair * .3, eaten = gone * 1.7 - hole * .9 - .25 * (1. - h); if (eaten > .1) discard; ember = smoothstep(-.14, .08, eaten); }
  float sunny = max(dot(n, uSunDir), 0.), t = .12 + .36 * flute * flute + .24 * (streak - .4) + .16 * (hair - .5) + .14 * (strata - .5) + .22 * h + .36 * rim + .42 * line + .3 * chisel + .5 * foot + .2 * sunny + .3 * vForm.w + .55 * ember;
  float day = clamp(dot(uSky, vec3(.33)) * 1.25, .6, 1.); vec3 c = iceRamp(clamp(t, .05, 1.06)) * day; c = mix(c, c * vec3(1.25, .74, 1.12) + vec3(.09, .02, .13), smoothstep(.45, .8, strata) * (1. - foot) * .6);
  c = mix(c, mix(vec3(.50, .60, .96), vec3(1.28, 1.16, 1.12), clamp(.3 + sunny * 1.1 + .4 * (hair - .5), 0., 1.)) * day, snow);
  float glint = pow(max(dot(reflect(-eye, n), uSunDir), 0.), 12.), through = pow(max(dot(-eye, uSunDir), 0.), 2.); c += uSun * vec3(1.1, .7, .55) * (glint * .3 * hair + through * .2 * streak + .16 * sunny * sunny) + iceRamp(.95) * uFlash * (.08 + .5 * line + .3 * rim);
  gl_FragColor = vec4(c * a, a);
  #include <colorspace_fragment>
}`;

const AROUND = 28;
const ROWS = [0, 0.1, 0.22, 0.36, 0.5, 0.62, 0.72, 0.8, 0.87, 0.93, 0.97, 1];
const shell = (): THREE.BufferGeometry => {
  const pos: number[] = [], idx: number[] = [];
  ROWS.forEach((h, i) => { for (let j = 0; j <= AROUND; j++) { pos.push(j / AROUND, h, 0); if (j < AROUND && i < ROWS.length - 1) { const o = i * (AROUND + 1) + j, q = o + AROUND + 1; idx.push(o, q, o + 1, o + 1, q, q + 1); } } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
};
const enum L { root, out, form, life }
const ORDER = 9;

export class Bergs implements Part {
  readonly object: THREE.Mesh;
  /** Çınlama ışığı */
  flash = 0;
  private time = 0;
  private readonly lanes: Lanes;
  private readonly material: THREE.ShaderMaterial;

  constructor(capacity: number) {
    this.lanes = new Lanes(shell(), ['aRoot', 'aOut', 'aForm', 'aLife'], capacity);
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, premultipliedAlpha: true, depthWrite: true, side: THREE.BackSide /* dönüş matrisi aynalar */,
      uniforms: { uTime: { value: 0 }, uFlash: { value: 0 }, uSun: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) } },
    });
    this.object = new THREE.Mesh(this.lanes.geometry, this.material); this.object.frustumCulled = false; this.object.renderOrder = ORDER;
  }
  add(s: BergSpec): void {
    const l = this.lanes, i = l.next(); l.put(L.root, i, s.root.x, s.root.y, s.root.z, this.time + s.delay); l.put(L.out, i, s.out.x, s.out.z, s.lean, s.peak);
    l.put(L.form, i, s.high, s.width, s.depth, Math.abs(s.root.x * 7.3 + s.root.z * 3.1) % 17); l.put(L.life, i, s.grow, s.stay, s.fade, 0);
  }
  light(a: Air): void { const u = this.material.uniforms; u.uSun!.value.copy(a.sun); u.uSky!.value.copy(a.sky); u.uSunDir!.value.copy(a.sunDir); }
  update(dt: number): void { this.time += dt; this.material.uniforms.uTime!.value = this.time; this.material.uniforms.uFlash!.value = this.flash; this.lanes.flush(); }
  clear(): void { this.time = this.flash = 0; this.lanes.clear(); }
  dispose(): void { this.object.removeFromParent(); this.lanes.geometry.dispose(); this.material.dispose(); }
}
