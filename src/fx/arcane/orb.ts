/** Havada dönen güneş: lekeli ak çekirdek, çevresinde sarmal fırça telleri. Kameraya döner; içi üç boyutlu küre gibi boyanır. */
import * as THREE from 'three';
import type { Part } from '../lanes';
import { NOISE2 } from '../particles/glsl';
import { FIRE_RAMP } from './leaf-paint';

const VERT = /* glsl */ `
uniform float uSize; varying vec2 vP;
void main() { vP = position.xy; vec4 v = modelViewMatrix * vec4(0., 0., 0., 1.); v.xy += position.xy * uSize; gl_Position = projectionMatrix * v; }`;

/** Çekirdek yarıçapı karenin üçte biri; ötesi sarmal. */
const FRAG = /* glsl */ `
uniform float uTime, uPower; varying vec2 vP; ${NOISE2}${FIRE_RAMP}
void main() {
  float r = length(vP), a = atan(vP.y, vP.x), core = .30, t = 0., cover = 0.; if (r > 1.) discard;
  float z = sqrt(max(core * core - r * r, 0.)) / core; vec3 n = vec3(vP / core, z); float spin = uTime * 2.4; vec2 q = vec2(atan(n.x, n.z + .001) * 1.6 + spin, n.y * 2.6 + n.x * .8);
  float cell = noise2(q * 2.3) * .6 + noise2(q * 5.1 + 3.) * .4, ball = smoothstep(core, core - .025, r); t = .3 + .85 * smoothstep(.3, .62, cell) * (.55 + .45 * z); cover = ball;
  float wind = a * 2. + log(r + .02) * 5.2 + uTime * 5.5, w2 = a * 3. - .7 + log(r + .02) * 7.4 + uTime * 7.; // iki sarmal, ayrı hız
  float lap = sin(wind) * .5 + .5, lap2 = sin(w2) * .5 + .5, hair = noise2(vec2(r * 34. + sin(a) * 1.5, cos(a * 1. + 1.) * 2. + uTime * 1.4)), out_ = smoothstep(1., core, r);
  float s = smoothstep(.62, .95, lap + (hair - .5) * .5) * smoothstep(1., .6, r + (noise2(vec2(cos(a), sin(a)) * 3. + uTime * 2.) - .5) * .4), s2 = smoothstep(.75, .98, lap2 + (hair - .5) * .5) * smoothstep(.85, .4, r); s = max(s, s2) * step(core - .02, r);
  float halo = pow(out_, 3.) * .5; t = mix(max(s * (.24 + .6 * out_ * hair + .3 * hair), halo * .7), t, ball); cover = max(max(cover, s * smoothstep(.0, .35, s)), halo * .7);
  gl_FragColor = vec4(fireRamp(min(t, 1.15)) * cover, cover * .8) * uPower;
  #include <colorspace_fragment>
}`;

export class Orb implements Part {
  readonly object: THREE.Mesh;
  /** Dış yarıçap m; parlaklık 0..1 */
  size = 0; power = 0;
  private readonly material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, premultipliedAlpha: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uSize: { value: 1 }, uPower: { value: 0 } } });

  constructor() { this.object = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material); this.object.frustumCulled = false; this.object.renderOrder = 17; this.object.visible = false; }
  update(dt: number): void { const u = this.material.uniforms; u.uTime!.value += dt; u.uSize!.value = this.size; u.uPower!.value = this.power; this.object.visible = this.power > 0.004 && this.size > 0; }
  clear(): void { this.size = this.power = 0; this.material.uniforms.uTime!.value = 0; this.object.visible = false; }
  dispose(): void { this.object.removeFromParent(); this.object.geometry.dispose(); this.material.dispose(); }
}
