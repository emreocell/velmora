/** Buzdan taş işçiliği: sivri kemer, içinde altı kollu kar tanesi olan gül pencere, altında sarkan uçlar. Üst üste kabuklar ona kalınlık verir. */
import * as THREE from 'three';
import { Lanes, template, type Air, type Part } from '../lanes';
import { NOISE2 } from '../particles/glsl';
import { ICE_RAMP } from './leaf-paint';

export interface TracerySpec {
  /** Kemerde üzengi hattının ortası, tek kar tanesinde göbek */ root: THREE.Vector3;
  /** Açıklığın yatay yönü, birim */ along: THREE.Vector3;
  /** Kemerde yarım açıklık, tanede yarıçap, m */ half: number;
  /** Yalnız kar tanesi */ flake: boolean;
  /** Kendi düzleminde dönüş, rad/sn */ spin: number;
  delay: number; grow: number; stay: number; fade: number; glow: number;
}
export const tracerySpec = (o: Partial<TracerySpec>): TracerySpec => template({ root: new THREE.Vector3(), along: new THREE.Vector3(1, 0, 0), half: 3, flake: false, spin: 0, delay: 0, grow: 0.5, stay: 2, fade: 0.7, glow: 1, ...o });

const SHELLS = 3;
const VERT = /* glsl */ `
attribute vec4 aRoot, aForm, aLife, aLook; // kök+doğum | yön.xz, yarım, tane mi | büyü, kal, sön, tohum | ışık, dönüş
uniform float uTime; varying vec2 vP; varying vec4 vRun; varying vec3 vWorld, vLook;
void main() {
  float age = uTime - aRoot.w; if (age < 0. || age >= aLife.x + aLife.y + aLife.z) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float g = min(age / aLife.x, 1.), gone = clamp((age - aLife.x - aLife.y) / aLife.z, 0., 1.), shell = position.z; vec2 k = mix(vec2(position.x * 1.12, position.y * 1.42 + .55), position.xy * 1.05, aForm.w);
  vec3 X = vec3(aForm.x, 0., aForm.y), Z = vec3(-aForm.y, 0., aForm.x), p = aRoot.xyz + X * k.x * aForm.z + vec3(0., k.y * aForm.z, 0.) + Z * (shell - 1.) * .11 * min(aForm.z, 2.4); p.y -= gone * gone * 1.4;
  vP = k; vRun = vec4(g, gone, aLife.w, shell); vWorld = p; vLook = vec3(aForm.w, aLook.x, aLook.y * age); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;

const FRAG = /* glsl */ `
uniform float uFlash; uniform vec3 uSun, uSky; varying vec2 vP; varying vec4 vRun; varying vec3 vWorld, vLook; ${NOISE2}${ICE_RAMP}
float blade(vec2 p, vec2 a, vec2 d, float l, float w) { vec2 q = p - a; float k = clamp(dot(q, d) / l, 0., 1.); return length(q - d * k * l) - w * (1. - k) * (.45 + 1.5 * smoothstep(0., .4, k)); } // sivrilen dal
float flake(vec2 p) {
  float s = atan(p.y, p.x), sector = 1.0471976; s = abs(mod(s + sector * .5, sector) - sector * .5); vec2 q = length(p) * vec2(cos(s), sin(s)), d = vec2(.56, .83); float f = blade(q, vec2(.0), vec2(1., 0.), .98, .046);
  f = min(f, blade(q, vec2(.20, 0.), d, .20, .046)); f = min(f, blade(q, vec2(.42, 0.), d, .36, .062)); f = min(f, blade(q, vec2(.66, 0.), d, .21, .046)); f = min(f, abs(q.x * .97 + q.y * .24 - .17) - .012); return f;
}
float arch(vec2 p, float w) { p.x = abs(p.x); return p.y < 0. ? 9. : abs(length(p + vec2(w, 0.)) - 2. * w); }
void main() {
  vec2 p = vP; float g = vRun.x, gone = vRun.y, seed = vRun.z, shell = vRun.w, d, halo; float grit = noise2(p * 9. + seed), hair = noise2(p * vec2(31., 13.) + seed); vec2 wob = p + (vec2(noise2(p * 6. + seed), noise2(p * 6. + seed + 9.)) - .5) * .02;
  if (vLook.x > .5) { float c = cos(vLook.z), s = sin(vLook.z); d = flake(mat2(c, -s, s, c) * wob); halo = length(p); }
  else {
    vec2 c = vec2(0., .892); float ax = abs(wob.x), r = length(wob - c), s = atan(wob.x, wob.y - c.y); d = arch(wob, 1.) - .062; d = min(d, arch(wob, .87) - .016); d = min(d, abs(r - .64) - .032); d = min(d, abs(r - .555) - .010);
    float lace = abs(mod(s + .1309, .2618) - .1309) * r; d = min(d, max(abs(length(vec2(lace, r - .57)) - .062) - .008, r - .6)); // iç dantel
    d = min(d, flake((wob - c) / .56) * .56); vec2 low = vec2(ax - .5, wob.y + .42); d = min(d, arch(low, .5) - .030); d = min(d, max(arch(low, .42) - .009, -low.y - 1.)); // sarkan ikiz kemer
    d = min(d, max(ax - .055 * smoothstep(-.98, -.36, wob.y), max(wob.y + .36, -wob.y - 1.))); d = min(d, max(abs(ax - .5) - .03 * smoothstep(.18, .44, wob.y), max(wob.y - .44, .18 - wob.y))); // iğne uçlar
    vec2 tre = vec2(ax - .62, wob.y - 1.0); d = min(d, max(abs(length(tre) - .10) - .014, -9.)); tre = vec2(ax - .74, wob.y - .16); d = min(d, max(abs(length(tre) - .13) - .014, -9.)); d = min(d, max(abs(length(vec2(ax, wob.y - 1.66)) - .06) - .010, -9.));
    float rose = max(r - .64, 0.); halo = 1.0 - .55 * exp(-rose * 5.) + smoothstep(.0, 1., r / .64) * .2; if (length(vec2(ax + 1., max(wob.y, 0.))) > 2.08) halo = 2.;
  }
  float reach = (vLook.x > .5 ? length(p) : length(p - vec2(sign(p.x), -.4)) * .52) + (grit - .5) * .12; float laid = smoothstep(reach - .02, reach + .1, g * 1.35); // iki ayaktan örülür
  float eaten = gone * 1.5 - noise2(floor(p * 7. + grit) + seed) * .9 - grit * .3; laid *= smoothstep(.05, -.02, eaten);
  float thin = max(fwidth(d), .004), a = smoothstep(thin, -thin * .6, d + (hair - .5) * .012) * laid, core = smoothstep(.004, -.03, d), glow = exp(-max(d, 0.) * 26.) * .26 + smoothstep(.95, .0, halo) * .13;
  bool back = shell < 1.5; if (back) glow = 0.; if (a + glow * laid < .02) discard;
  float day = clamp(dot(uSky, vec3(.33)) * 1.25, .6, 1.), wet = smoothstep(.9, 1., g) * (1. - g) * 10., t = back ? .3 + .3 * grit + .12 * shell : .40 + .52 * core + .35 * (hair - .5) + .4 * (grit - .5) + .3 * smoothstep(1., 0., halo) + wet;
  vec3 c = iceRamp(t) * day + (back ? vec3(0.) : iceRamp(1.) * uFlash * .5 + uSun * .10 * vec3(1., .5, .7) * grit); c = mix(c, c * vec3(1.2, .72, 1.15), smoothstep(.55, .75, noise2(p * 1.4 + seed)) * .5);
  float cover = a * (back ? .62 : .94); vec3 air = vec3(.16, .40, 1.05) * glow * laid * vLook.y * (1. + uFlash * 1.5) * (1. - gone); float close = smoothstep(.5, 2.5, distance(vWorld, cameraPosition));
  gl_FragColor = vec4(c * cover + air * (1. - cover), cover + glow * laid * .35 * (1. - cover)) * close;
  #include <colorspace_fragment>
}`;

const sheets = (): THREE.BufferGeometry => {
  const pos: number[] = [], idx: number[] = [];
  for (let i = 0; i < SHELLS; i++) { const o = i * 4; pos.push(-1, -1, i, 1, -1, i, -1, 1, i, 1, 1, i); idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
};
const enum L { root, form, life, look }
const ORDER = 11;

export class Tracery implements Part {
  readonly object: THREE.Mesh;
  /** Çınlama ışığı */
  flash = 0;
  private time = 0;
  private readonly lanes: Lanes;
  private readonly material: THREE.ShaderMaterial;

  constructor(capacity: number) {
    this.lanes = new Lanes(sheets(), ['aRoot', 'aForm', 'aLife', 'aLook'], capacity);
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, uFlash: { value: 0 }, uSun: { value: new THREE.Color() }, uSky: { value: new THREE.Color() } },
    });
    this.object = new THREE.Mesh(this.lanes.geometry, this.material); this.object.frustumCulled = false; this.object.renderOrder = ORDER;
  }
  add(s: TracerySpec): void {
    const l = this.lanes, i = l.next(); l.put(L.root, i, s.root.x, s.root.y, s.root.z, this.time + s.delay); l.put(L.form, i, s.along.x, s.along.z, s.half, s.flake ? 1 : 0);
    l.put(L.life, i, s.grow, s.stay, s.fade, Math.abs(s.root.x * 5.1 + s.root.z * 2.3) % 19); l.put(L.look, i, s.glow, s.spin, 0, 0);
  }
  light(a: Air): void { const u = this.material.uniforms; u.uSun!.value.copy(a.sun); u.uSky!.value.copy(a.sky); }
  update(dt: number): void { this.time += dt; this.material.uniforms.uTime!.value = this.time; this.material.uniforms.uFlash!.value = this.flash; this.lanes.flush(); }
  clear(): void { this.time = this.flash = 0; this.lanes.clear(); }
  dispose(): void { this.object.removeFromParent(); this.lanes.geometry.dispose(); this.material.dispose(); }
}
