/** Gök gözünün içi: badem biçimli açıklıkta dönen gökada; x -1..1 uçtan uca, y kapaklar arası. */
import * as THREE from 'three';
import type { Part } from '../lanes';
import { NOISE2 } from '../particles/glsl';

const FRAG = /* glsl */ `
uniform float uTime, uOpen, uFade, uHeat, uSeed; varying vec2 vP;
${NOISE2}
float ring(float a, float k, float y) { return noise2(vec2(cos(a), sin(a)) * k * .5 + vec2(y, uSeed + y * .3)); }
void main() {
  float lid = uOpen * .5 * (1. - vP.x * vP.x), inside = smoothstep(.0, .035, lid - abs(vP.y)); if (inside < .004) discard;
  vec2 p = vP * vec2(2.05, 2.05); float r = length(p), ang = atan(p.y, p.x), arm = ang * 2. + log(r + .05) * 4.6 - uTime * 1.1;
  float a1 = .5 + .5 * cos(arm + (ring(ang + uTime * .3, 9., r * 7.) - .5) * 2.4), hair = ring(ang + log(r + .05) * 2.3 - uTime * .55, 60., r * 9.), clump = ring(ang + log(r + .05) * 2.3 - uTime * .55, 16., r * 5.);
  float iris = smoothstep(1.02, .9, r + (hair - .5) * .1), arms = smoothstep(.25, .95, a1 * .7 + clump * .5) * iris; vec3 c = mix(vec3(.012, .016, .085), vec3(.05, .05, .24), smoothstep(1.5, .3, r));
  c = mix(c, mix(vec3(.03, .045, .34), vec3(.20, .07, .42), clump), arms * .9 * smoothstep(1.05, .2, r)); c = mix(c, vec3(1.15, .74, .42), smoothstep(.6, .85, hair * .6 + a1 * .45) * iris * smoothstep(.95, .25, r) * .85);
  c += vec3(1.2, .72, .2) * exp(-r * 4.6) * (1. + uHeat) + vec3(2.4, 2.0, 1.4) * exp(-r * 13.) * (1. + uHeat * 1.4);
  float bound = smoothstep(.045, .0, abs(r - .93 + (clump - .5) * .07)) * smoothstep(.3, .55, hair + clump * .3); c = mix(c, vec3(1.5, .95, .32), bound);
  vec2 cell = floor(p * 26.); float star = step(.86, hash21(cell + uSeed)) * smoothstep(.2, .0, length(fract(p * 26.) - .5)); c += star * vec3(1., 1., 1.3) * (.6 + .4 * sin(uTime * 7. + cell.x * 3.));
  float a = inside * uFade; gl_FragColor = vec4(c * a, a);
  #include <colorspace_fragment>
}`;
const ORDER = 11;

export class Galaxy implements Part {
  readonly object: THREE.Mesh;
  /** Kapak aralığı 0..1, örtü, göbeğin ısısı */
  open = 0; fade = 1; heat = 0;
  private readonly material: THREE.ShaderMaterial;
  /** Kare; ölçek gözün yarı boyudur. */
  constructor() {
    this.material = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: FRAG, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: { value: 0 }, uOpen: { value: 0 }, uFade: { value: 1 }, uHeat: { value: 0 }, uSeed: { value: 0 } } });
    this.object = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material); this.object.frustumCulled = false; this.object.renderOrder = ORDER; this.object.visible = false;
  }
  seed(n: number): void { this.material.uniforms.uSeed!.value = (n * 2.71) % 31; }
  update(dt: number): void { const u = this.material.uniforms; this.object.visible = this.open > 0.01 && this.fade > 0.004; u.uTime!.value += dt; u.uOpen!.value = this.open; u.uFade!.value = this.fade; u.uHeat!.value = this.heat; }
  clear(): void { this.open = this.heat = 0; this.fade = 1; this.material.uniforms.uTime!.value = 0; this.object.visible = false; }
  dispose(): void { this.object.removeFromParent(); this.object.geometry.dispose(); this.material.dispose(); }
}
