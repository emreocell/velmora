/** Düşen bedenin ardında yukarı açılan ışık demeti: ak uç, altın ışınlar, kızıl alev yırtıkları ve aralarında mürekkep. İki çizim çağrısı. */
import * as THREE from 'three';
import type { Part } from '../../fx/lanes';
import { NOISE2 } from '../../fx/particles/glsl';
import type { Act } from '../act';
import { TAU } from '../kit';
import { HEAT, dye, toneOf, toneUniforms } from './palette';

/** position: x çevre payı, y uçtan yukarı pay, z kat (0 dış, 1 iç) */
const VERT = /* glsl */ `
uniform vec3 uAxis, uSide, uFront; uniform float uLong, uWide, uTime, uSeed, uBack; varying vec4 vRay;
${NOISE2}
void main() {
  float a = position.x * ${TAU.toFixed(5)}, s = position.y, inner = position.z; vec2 way = vec2(cos(a), sin(a));
  float limb = noise2(way * 1.9 + uSeed + inner * 5.), flap = noise2(way * 2.3 + vec2(uSeed, s * 2. - uTime * 5.)) - .5;
  float r = uWide * mix(1., .5, inner) * (pow(s, .82) * (.7 + .6 * limb) + flap * .3 * s) + .03, turn = a + s * .5;
  vec3 out3 = uSide * cos(turn) + uFront * sin(turn), p = modelMatrix[3].xyz + uAxis * (s * uLong * (.62 + .62 * limb)) + out3 * r;
  vec4 v = viewMatrix * vec4(p, 1.); v.xyz *= 1. + (uBack * smoothstep(0., .12, s) + r) / max(length(v.xyz), 1.); // gözün önünden geçen duvar bile bedenin ardına düşer
  vRay = vec4(way, s, inner); gl_Position = projectionMatrix * v;
}`;
const FRAG = /* glsl */ `
uniform float uPower, uTime, uSeed; varying vec4 vRay;
${NOISE2}${HEAT}
void main() {
  vec2 way = normalize(vRay.xy); float s = vRay.z, inner = vRay.w, seed = uSeed + inner * 11.;
  float bow = s * (noise2(way * 1.6 + seed) - .5) * 2.4; way = mat2(cos(bow), -sin(bow), sin(bow), cos(bow)) * way; // ışınlar cetvelle değil bilekle çekilir
  float broad = noise2(way * 3.1 + seed), ray = noise2(way * 8. + seed * 1.7 + s * .7), thin = noise2(way * 27. - seed + s * 1.3), run = noise2(vec2(ray * 6. + broad * 5., s * 2.6 - uTime * 7.));
  float bristle = broad * .38 + ray * .38 + thin * .24, tail = smoothstep(.08, 1., s);
  float cover = smoothstep(.27 + .36 * tail, .32 + .37 * tail, bristle + (run - .5) * .26 + .1) * smoothstep(1., .9, s + (thin - .5) * .16);
  float hot = exp(-s * 6.) * .8 + (bristle - .5) * 2.6 + .2 - s * .42 + inner * .2 + (run - .5) * .5;
  vec3 c = heat(clamp(hot, 0., 1.)) * (1. + exp(-s * 7.) * .35);
  float ink = smoothstep(.5, .42, broad + (thin - .5) * .5) * smoothstep(.2, .42, s) * (1. - inner);
  c = mix(c, uInk, ink * .92); cover *= mix(.94, 1., ink);
  gl_FragColor = vec4(c * cover * uPower, clamp(cover * min(uPower, 1.), 0., 1.));
  #include <colorspace_fragment>
}`;

const AROUND = 144;
const ALONG = 28;
const shells = (): THREE.BufferGeometry => {
  const at: number[] = [], index: number[] = [];
  for (let k = 0; k < 2; k++) for (let j = 0; j <= ALONG; j++) for (let i = 0; i <= AROUND; i++) {
    at.push(i / AROUND, (j / ALONG) ** 1.3, k); if (i === AROUND || j === ALONG) continue; const n = k * (ALONG + 1) * (AROUND + 1) + j * (AROUND + 1) + i, up = n + AROUND + 1; index.push(n, up, n + 1, n + 1, up, up + 1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(index); return g;
};

/** Beden derinliğinin arkasına itme, m */
const BACK = 1.5;
const DYING = 16;

export class Cone implements Part {
  readonly object: THREE.Mesh;
  readonly material: THREE.ShaderMaterial;
  private power = 0;
  private fresh = false;

  constructor() {
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: false, // önce arka duvar, sonra ön: kıvrımlar üçgen üçgen görünmez
      uniforms: { uAxis: { value: new THREE.Vector3(0, 1, 0) }, uSide: { value: new THREE.Vector3(1, 0, 0) }, uFront: { value: new THREE.Vector3(0, 0, 1) }, uLong: { value: 1 }, uWide: { value: 1 }, uBack: { value: BACK }, uPower: { value: 0 }, uSeed: { value: 0 }, uTime: { value: 0 }, ...toneUniforms() },
    });
    this.object = new THREE.Mesh(shells(), this.material); this.object.frustumCulled = false; this.object.renderOrder = 16; this.object.visible = false;
  }
  seed(seed: number): void { this.material.uniforms.uSeed!.value = seed % 47; }
  /** `tip` ak uç; `up` düşüşün tersi, birim; `long` boy ve `wide` ağız yarıçapı, m */
  show(tip: THREE.Vector3, up: THREE.Vector3, long: number, wide: number, power: number): void {
    const u = this.material.uniforms, side = u.uSide!.value as THREE.Vector3; this.object.position.copy(tip); (u.uAxis!.value as THREE.Vector3).copy(up); side.set(1, 0, 0).addScaledVector(up, -up.x).normalize(); (u.uFront!.value as THREE.Vector3).crossVectors(side, up); u.uLong!.value = long; u.uWide!.value = wide; this.power = power; this.fresh = true;
  }
  update(dt: number): void { if (!this.fresh) this.power *= Math.exp(-dt * DYING); this.fresh = false; const u = this.material.uniforms; u.uPower!.value = this.power; u.uTime!.value += dt; this.object.visible = this.power > 0.01; }
  clear(): void { this.power = 0; this.fresh = this.object.visible = false; this.material.uniforms.uTime!.value = 0; }
  dispose(): void { this.object.removeFromParent(); this.object.geometry.dispose(); this.material.dispose(); }
}
export const cone = (a: Act): Cone => { const c = a.take('cone', () => new Cone()); dye(c.material.uniforms, toneOf(a)); c.seed(a.cast.seed); return c; };
