/** Kuzey ışığı: yere inmeyen, dalgalı, dikine tel tel perde. Alt kenarı yeşil yanar, yukarıda mora döner ve erir. */
import * as THREE from 'three';
import type { Part } from '../lanes';
import { NOISE2 } from '../particles/glsl';

const COLUMNS = 72;
const FOLDS = 2;
const VERT = /* glsl */ `
uniform float uTime, uRadius, uHigh, uFrom, uSweep; varying vec3 vK; ${NOISE2}
void main() {
  float s = position.x, fold = position.z, a = uFrom + uSweep * s, wave = noise2(vec2(s * 5. + fold * 7., uTime * .25)) - .5, r = uRadius * (1. + fold * .16) + wave * 3.2 + .7 * sin(s * 19. + fold * 2. + uTime * .5);
  float low = uHigh * (.20 + .16 * fold + .22 * (noise2(vec2(s * 4. + fold * 3., uTime * .2 + 5.)) - .3)), tall = uHigh * (.55 + .5 * noise2(vec2(s * 7. + fold, uTime * .3 + 9.)));
  vK = vec3(s, position.y, fold); vec3 p = vec3(cos(a) * r, low + tall * position.y, sin(a) * r); gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(p, 1.);
}`;
const FRAG = /* glsl */ `
uniform float uTime, uPower; varying vec3 vK; ${NOISE2}
void main() {
  float s = vK.x, h = vK.y, f = vK.z * 11.; float ray = noise2(vec2(s * 60. + f, h * .6 + uTime * .3)), fine = noise2(vec2(s * 190. + f, h * 1.1)), patchy = noise2(vec2(s * 9. + f, uTime * .25)); fine = mix(.5, fine, smoothstep(1.2, .4, fwidth(s) * 190.));
  float hem = smoothstep(0., .07 + .1 * ray, h) * exp(-h * (2.1 + 1.6 * ray)), body = (.25 + .9 * ray * ray + .5 * (fine - .5)) * smoothstep(.25, .6, patchy + .15) * smoothstep(0., .1, s) * smoothstep(1., .9, s);
  vec3 c = mix(vec3(.05, 1.0, .42), vec3(.10, .55, .95), smoothstep(.08, .42, h)); c = mix(c, vec3(.62, .16, .95), smoothstep(.3, .75, h + (ray - .5) * .3)); c = mix(c, vec3(1.05, .22, .72), smoothstep(.62, .8, patchy) * .7);
  float a = hem * body * uPower; gl_FragColor = vec4(c * a * 1.5, a * .45);
  #include <colorspace_fragment>
}`;

const curtain = (): THREE.BufferGeometry => {
  const pos: number[] = [], idx: number[] = [];
  for (let f = FOLDS - 1; f >= 0; f--) for (let i = 0; i <= COLUMNS; i++) { const o = pos.length / 3; pos.push(i / COLUMNS, 0, f, i / COLUMNS, 1, f); if (i < COLUMNS) idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
};
const ORDER = 10;

export class Aurora implements Part {
  readonly object: THREE.Mesh;
  power = 0;
  private readonly material: THREE.ShaderMaterial;

  constructor() {
    this.material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: { value: 0 }, uPower: { value: 0 }, uRadius: { value: 10 }, uHigh: { value: 10 }, uFrom: { value: 0 }, uSweep: { value: 3 } } });
    this.object = new THREE.Mesh(curtain(), this.material); this.object.frustumCulled = false; this.object.renderOrder = ORDER; this.object.visible = false;
  }
  /** Göbeğin çevresinde `middle` açısını ortalayan yay. */
  place(hub: THREE.Vector3, middle: number, sweep: number, radius: number, high: number): void { const u = this.material.uniforms; this.object.position.copy(hub); u.uFrom!.value = middle - sweep / 2; u.uSweep!.value = sweep; u.uRadius!.value = radius; u.uHigh!.value = high; }
  update(dt: number): void { this.object.visible = this.power > 0.002; this.material.uniforms.uTime!.value += dt; this.material.uniforms.uPower!.value = this.power; }
  clear(): void { this.power = 0; this.material.uniforms.uTime!.value = 0; this.object.visible = false; }
  dispose(): void { this.object.removeFromParent(); this.object.geometry.dispose(); this.material.dispose(); }
}
