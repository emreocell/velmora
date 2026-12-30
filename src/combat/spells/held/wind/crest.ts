/** Yerden kalkıp ucu kıvrılan dev hava duvarı. Sütun sütun yürür: halka olur, yol boyunca açılan yarık olur. Yüzü güz yaprağı ya da yatmış başak boyasıdır. */
import * as THREE from 'three';
import type { Air, Part } from '../../../../fx/lanes';
import { NOISE2 } from '../../../../fx/particles/glsl';

const ROWS = 22;
/** Duvarın kökü bu kadar toprağın altında başlar, m */
const SUNK = 0.25;

const VERT = /* glsl */ `
attribute vec4 aRoot, aLand, aTurn; // kök xz, gidiş yönü xz | yolun başında, ortasında, sonunda yer; boy | gecikme, sütunun yolu (m), kıvrımın yönü, yana savruluş
uniform float uTime, uFar, uRise, uStay, uFall, uCurl, uSpeed; varying vec4 vRun; varying vec3 vOut, vEye; varying float vAge, vAway;
void main() {
  float age = uTime - aTurn.x, life = uRise + uStay + uFall, v = position.y; vAge = age;
  if (age <= 0. || age >= life || aLand.w < .01) { gl_Position = vec4(2., 2., 2., 1.); vRun = vec4(0.); vOut = vEye = vec3(0.); vAway = 0.; return; }
  float up = age / uRise, rise = up < 1. ? 1. - pow(1. - up, 3.) : 1., gone = smoothstep(uRise + uStay, life, age), go = 1. - exp(-age * uSpeed), high = aLand.w * rise * (1. - .45 * gone);
  float bend = uCurl * (.55 + .45 * smoothstep(0., uRise + uStay, age)) + gone * .7, a = 1.75, x = 0., y = 0.;
  for (int i = 0; i < 8; i++) { float k = (float(i) + .5) / 8. * v; a = 1.75 - bend * k * k * 3.1; x += cos(a) * v / 8.; y += sin(a) * v / 8.; }
  vec2 way = aRoot.zw, side = vec2(-way.y, way.x); float reach = go * uFar, land = go < .5 ? mix(aLand.x, aLand.y, go * 2.) : mix(aLand.y, aLand.z, go * 2. - 1.);
  vec2 flat_ = aRoot.xy + way * (reach + x * high * 1.25 * aTurn.z) + side * aTurn.w * high * v * v; float shiver = (sin(aTurn.y * 1.7 + uTime * 9.) + sin(aTurn.y * .63 - uTime * 5.)) * .035 * v * high;
  vec3 p = vec3(flat_.x + way.x * shiver, land - ${SUNK} + y * high * 1.25, flat_.y + way.y * shiver);
  vec3 face = vec3(way.x * sin(a), -cos(a) * aTurn.z, way.y * sin(a)); vOut = normalize(face + vec3(0., .15, 0.));
  vRun = vec4(aTurn.y, v, aLand.w * 1.25, gone); vec3 eye = cameraPosition - p; vAway = length(eye); vEye = eye / vAway; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
const HEAD = /* glsl */ `
uniform float uTime, uSeed, uFade; uniform vec3 uSun, uSky, uSunDir; varying vec4 vRun; varying vec3 vOut, vEye; varying float vAge, vAway;
${NOISE2}
vec3 lift(vec3 c, float least) { vec3 n = normalize(vOut) * (dot(vOut, vEye) < 0. ? -1. : 1.); float lit = dot(n, uSunDir) * .5 + .5; vec3 air = uSky * .75 + uSun * lit * .6; float lum = dot(air, vec3(.3, .6, .1)); return c * mix(air / max(lum, .02), vec3(1.), .55) * clamp(lum * (.7 + .5 * lit), least, 1.1); }`;
/** Üst üste yatan yaprak katları; her kat kendi hızıyla tepeye akar */
const LEAVES = /* glsl */ `
vec4 foliage(vec2 p, float n) {
  vec2 cell = floor(p), f = fract(p) - .5; vec2 h = hash22(cell + n * 17.3 + uSeed); float keep = hash21(cell * 1.7 + n * 5.1), s = h.x * 6.283 + uTime * (h.y - .5) * 3., c = cos(s), e = sin(s); f -= (h - .5) * .3; f = mat2(c, e, -e, c) * f;
  float x = f.x / .47, w = .27 * (1. - x * x) * (.75 + .35 * x) * (1. - .16 * abs(sin(x * 9.))), d = abs(f.y), on = smoothstep(w, w - .045, d) * step(abs(x), 1.); // dişli kenarlı yaprak
  vec3 c0 = mix(vec3(.40, .035, .05), vec3(.86, .15, .035), smoothstep(.0, .35, keep)); c0 = mix(c0, vec3(1.12, .43, .05), smoothstep(.4, .62, keep)); c0 = mix(c0, vec3(1.22, .82, .2), smoothstep(.72, .9, keep));
  c0 = mix(c0, mix(vec3(.10, .34, .06), vec3(.62, .95, .22), keep), smoothstep(.05, -.1, vAge - .1 - .16 * h.y)); // dolumun yeşili kalkarken güze döner
  c0 *= .72 + .5 * smoothstep(-w, w, f.y) + .22 * (noise2(f * 22. + h * 9.) - .5); c0 = mix(c0, c0 * 1.5 + .06, smoothstep(.028, .0, d) * .6); return vec4(c0 * on, on);
}
void main() {
  float v = vRun.y, gone = vRun.w, high = vRun.z, m = v * high, run = vRun.x; vec4 sum = vec4(0.);
  float lean = run + m * .9, wave = noise2(vec2(lean * .42 + uSeed, m * .22 - uTime * .9)), hair = noise2(vec2(lean * 1.3, m * .45 - uTime * 2.)), fine = noise2(vec2(lean * 8., m * .8 - uTime * 3.4)), tip = (noise2(vec2(run * 1.7 + uSeed, uTime * .8)) - .35) * .5 * smoothstep(.35, .8, v); // eğik akan boya, kopuk tepe
  for (int i = 0; i < 4; i++) { float n = float(i), k = i == 0 ? 1.25 : 1.6 + n * .55; vec4 l = foliage(vec2(lean * k + n * 3.7, m * k - uTime * (3.2 + n * 1.1)), n); float shy = smoothstep(.2, .34, noise2(vec2(lean * .6 + n * 4., m * .7 - uTime * 1.6)) + (i == 0 ? -.2 : .14) - max(0., v + tip - .5) * (.3 + .2 * n) - gone * 1.3); l *= shy; l.rgb *= .6 + .17 * (3. - n); sum += l * (1. - sum.a); }
  float under = smoothstep(.18, .5, hair * .6 + fine * .5 - gone * 1.3 - smoothstep(.58, .98, v + tip) * .62) * .95; // yaprakların altındaki savrulan boya
  vec3 wash = mix(vec3(.17, .03, .13), vec3(.72, .14, .05), smoothstep(.25, .75, hair * .7 + v * .5)); wash = mix(wash, vec3(1.15, .6, .15), smoothstep(.55, .8, fine * .6 + v * .4)); sum += vec4(wash, 1.) * under * (1. - sum.a);
  float form = .5 + .75 * smoothstep(.2, .75, wave * .7 + v * .55); vec3 c = lift(sum.rgb, .62) * mix(vec3(.62, .5, .85), vec3(1.), smoothstep(.0, .5, v)) * form; c += vec3(1.1, .6, .18) * smoothstep(.6, 1., v) * .35 * sum.a; float a = sum.a * uFade * smoothstep(1.6, 4., vAway) * smoothstep(0., .1, v);
  gl_FragColor = vec4(c * smoothstep(1.6, 4., vAway) * smoothstep(0., .1, v) * uFade, a);
  #include <colorspace_fragment>
}`;
/** Yatmış başak ve ak hava: boya aşağıdan tepeye çekilmiş uzun kıllar */
const GRAIN = /* glsl */ `
void main() {
  float v = vRun.y, gone = vRun.w, m = v * vRun.z, run = vRun.x + m * .9, flow = m * .35 - uTime * 2.4; // kıllar geriye yatık
  float broad = noise2(vec2(run * .32 + uSeed, flow * .5)), hair = noise2(vec2(run * 2.3 + uSeed, flow * .55)), fine = noise2(vec2(run * 8.5, flow * .9 + uSeed)), thin = noise2(vec2(run * 23., flow * 1.4)), close = smoothstep(46., 14., vAway); fine = mix(.5, fine, clamp(close + .35, 0., 1.)); thin = mix(.5, thin, close);
  float load = broad * .75 + hair * .55 + fine * .35 + thin * .2 - .42; vec3 c = mix(vec3(.36, .18, .09), vec3(.92, .55, .13), smoothstep(.1, .38, load)); c = mix(c, vec3(1.16, .87, .36), smoothstep(.4, .58, load)); // toprak, başak, güneş
  float air = smoothstep(.48, .92, v + (hair - .5) * .8); c = mix(c, mix(vec3(.50, .58, .86), vec3(1.16, 1.12, 1.), smoothstep(.2, .55, load + v * .15)), air); // yukarıda ak hava, gölgesi leylak
  float roll = noise2(vec2(run * .16 + uSeed, m * .2 - uTime * .7)), form = .55 + .65 * smoothstep(.2, .75, roll * .6 + v * .6); c *= mix(vec3(.66, .52, .82), vec3(1.), smoothstep(0., .45, v)) * form; // dip serin ve derin
  float cover = smoothstep(.02, .22, hair * .55 + fine * .4 + thin * .2 + .04 - smoothstep(.5, 1., v) * .72 - gone * 1.15), a = cover * uFade * smoothstep(1.8, 4.2, vAway) * smoothstep(0., .08, v) * .97; c = lift(c, .74) + vec3(1.2, .85, .35) * exp(-vAge * 9.) * .3;
  gl_FragColor = vec4(c * a, a);
  #include <colorspace_fragment>
}`;

export type CrestFace = 'leaves' | 'grain';
/** Bir sütun: nereden kalkar, nereye gider. */
export interface Column { x: number; z: number; ox: number; oz: number; /** Boy, m */ tall: number; delay: number; /** Duvar boyunca ölçü, m */ run: number; /** 1 dışa, -1 içe kıvrılır */ curl: number; /** Ucun yana savruluşu, boya oran */ sweep: number }

export class Crest implements Part {
  readonly object: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** Doğuş, duruş, dağılış, sn; `far` sütunun gittiği yol, m; `curl` 0 dik, 1 tam kıvrık */
  rise = 0.25; stay = 0.3; fall = 0.6; far = 4; curl = 1; speed = 4; fade = 1;
  private readonly attrs: THREE.BufferAttribute[];
  private readonly one: Column = { x: 0, z: 0, ox: 0, oz: 0, tall: 0, delay: 0, run: 0, curl: 1, sweep: 0 };

  constructor(face: CrestFace, private readonly columns: number) {
    const g = new THREE.BufferGeometry(), pos: number[] = [], idx: number[] = [], n = (columns + 1) * (ROWS + 1);
    for (let c = 0; c <= columns; c++) for (let r = 0; r <= ROWS; r++) { pos.push(c, r / ROWS, 0); if (c < columns && r < ROWS) { const o = c * (ROWS + 1) + r; idx.push(o, o + 1, o + ROWS + 1, o + ROWS + 1, o + 1, o + ROWS + 2); } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); this.attrs = ['aRoot', 'aLand', 'aTurn'].map((name) => { const a = new THREE.BufferAttribute(new Float32Array(n * 4), 4); g.setAttribute(name, a); return a; });
    const u = (value: unknown): THREE.IUniform => ({ value });
    this.object = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: HEAD + (face === 'leaves' ? LEAVES : GRAIN), transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: u(0), uSeed: u(0), uFade: u(1), uFar: u(1), uRise: u(1), uStay: u(0), uFall: u(1), uCurl: u(1), uSpeed: u(4), uSun: u(new THREE.Color()), uSky: u(new THREE.Color()), uSunDir: u(new THREE.Vector3(0, 1, 0)) } }));
    this.object.frustumCulled = false; this.object.renderOrder = 12; this.object.visible = false;
  }
  /** Sütunları yazar; `ground` her sütunun yolunu araziye oturtur. */
  lay(ground: (x: number, z: number) => number, seed: number, form: (share: number, out: Column) => void): void {
    const [root, land, turn] = this.attrs as [THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute], { one } = this;
    for (let c = 0; c <= this.columns; c++) {
      form(c / this.columns, one); const y = [0, 0.5, 1].map((k) => ground(one.x + one.ox * this.far * k, one.z + one.oz * this.far * k)) as [number, number, number];
      for (let r = 0; r <= ROWS; r++) { const i = c * (ROWS + 1) + r; root.setXYZW(i, one.x, one.z, one.ox, one.oz); land.setXYZW(i, ...y, one.tall); turn.setXYZW(i, one.delay, one.run, one.curl, one.sweep); }
    }
    for (const a of this.attrs) a.needsUpdate = true; const u = this.object.material.uniforms; u.uSeed!.value = (seed * 3.17) % 29; u.uTime!.value = 0; this.object.visible = true;
  }
  light(a: Air): void { const u = this.object.material.uniforms; u.uSun!.value.copy(a.sun); u.uSky!.value.copy(a.sky); u.uSunDir!.value.copy(a.sunDir); }
  update(dt: number): void { const u = this.object.material.uniforms; u.uTime!.value += dt; u.uFar!.value = this.far; u.uRise!.value = this.rise; u.uStay!.value = this.stay; u.uFall!.value = this.fall; u.uCurl!.value = this.curl; u.uSpeed!.value = this.speed; u.uFade!.value = this.fade; }
  clear(): void { this.object.visible = false; this.fade = 1; }
  dispose(): void { this.object.removeFromParent(); this.object.geometry.dispose(); this.object.material.dispose(); }
}
