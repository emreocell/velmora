/** Hedefin üstünde asılı girdap: iç içe kırık fırça halkaları, aralarında mor bulut, ortasında altın göz. Gerçek yerdedir; altından bakınca elips görünür. */
import * as THREE from 'three';
import type { Part } from '../lanes';
import { SKY_PAINT } from './night';

const VERT = /* glsl */ `
uniform float uRadius; varying vec2 vQ; varying float vAway;
void main() { vQ = position.xz; vec4 w = modelMatrix * vec4(position.x * uRadius, position.y, position.z * uRadius, 1.); vAway = distance(w.xyz, cameraPosition); gl_Position = projectionMatrix * viewMatrix * w; }`;
const FRAG = /* glsl */ `
uniform float uGrow, uFade, uTime, uHeat, uSeed, uEye; varying vec2 vQ; varying float vAway;
${SKY_PAINT}
void main() {
  float r = length(vQ); if (r > 1.) discard; vec2 turn = vQ / max(r, 1e-3);
  float s = 1.5 * log(r + .12) - uTime * (.16 + .14 / (r + .22)), k = cos(s), e = sin(s); vec2 st = mat2(k, -e, e, k) * turn;
  float hair = noise2(st * 2.6 + vec2(r * 88., r * 53.) + uSeed), broad = noise2(st * 1.5 + vec2(r * 13., -r * 8.) + uSeed), puff = billow(st * (1.2 + r * 3.2) + vec2(r * 2.4, uSeed)), lee = billow(st * (1.2 + (r + .035) * 3.2) + vec2((r + .035) * 2.4, uSeed));
  float light = clamp((lee - puff) * 1.3 + .42 + (hair - .5) * .5 + (broad - .5) * .35, 0., 1.), warm = exp(-r * 4.2);
  vec3 c = mix(vec3(.018, .008, .05), vec3(.17, .075, .42), smoothstep(.2, .6, light)); c = mix(c, mix(vec3(.4, .25, .74), vec3(1.05, .46, .12), smoothstep(.12, .6, warm)), smoothstep(.55, .9, light) * (.55 + warm));
  float body = smoothstep(.28, .5, puff + broad * .4);
  for (int i = 0; i < 6; i++) { // her halka eni değişen, yer yer kopan bir vuruş
    float f = float(i), at = .145 + .105 * f + .012 * f * f, sway = noise2(st * 1.1 + f * 9.1 + uSeed) - .5, wide = (.013 + .0075 * f) * (.4 + 1.3 * noise2(st * 1.7 + f * 5.3));
    float d = (r - at - sway * .05) / wide + (hair - .5) * 2.1 + (broad - .5) * 1.1, gap = smoothstep(.36, .56, noise2(st * 2.3 + f * 3.7 + uSeed) + (hair - .5) * .6), paint = smoothstep(1., .7, abs(d)) * gap, core = smoothstep(.4, .1, abs(d + .2)) * gap * smoothstep(.35, .7, noise2(st * 3.1 - f)), ink = smoothstep(.7, 1.1, abs(d)) * smoothstep(2.6, 1.5, abs(d)) * gap;
    float gold = clamp(1.2 - f * .27 + (hair - .5) * 1.4, 0., 1.);
    vec3 rim = mix(vec3(.3, .14, .72), vec3(1., .4, .06), gold), hot = mix(vec3(.85, .62, 1.3), vec3(1.7, 1.15, .45), gold);
    c = mix(c, vec3(.02, .01, .035), ink * .9); c = mix(c, mix(rim, hot, core), paint); body = max(body, max(paint, ink * .8));
  }
  float eye = smoothstep(uEye * 1.3, uEye * .55, r + (hair - .5) * .05 + (puff - .5) * .06); c = mix(c, mix(vec3(1.4, .62, .12), vec3(1.9, 1.5, .8), smoothstep(uEye * .9, uEye * .2, r + (hair - .5) * .04)) * (.75 + .5 * light), eye); body = max(body, eye);
  c *= 1. + uHeat * (.25 + 1.1 * warm);
  float ragged = fbm2(st * 2.4 + r * 3.), open = smoothstep(0., .08, uGrow * 1.25 - r - ragged * .22), rim_ = smoothstep(1., .7, r + (broad - .5) * .3 + (hair - .5) * .12), a = body * open * rim_ * uFade * smoothstep(2., 7., vAway);
  a *= smoothstep(0., .25, uFade * 1.4 - (1. - light) * .5 - r * .15); if (a < .004) discard; gl_FragColor = vec4(c * a, a);
  #include <colorspace_fragment>
}`;
const ORDER = 9;
const RINGS = 24;
const SPOKES = 64;
/** Gözün boyu yarıçapa oranla */
const EYE = 0.12;

export class Maelstrom implements Part {
  readonly object: THREE.Mesh;
  /** 0..1 yayılma, örtü, ısı; göz açıklığı 0..1 */
  grow = 0; fade = 1; heat = 0; eye = 0;
  private readonly material: THREE.ShaderMaterial;
  /** `lift`: ortasının kenardan ne kadar yukarı çekildiği, m */
  constructor(readonly radius: number, lift: number) {
    const u = (value: number): THREE.IUniform => ({ value }), g = new THREE.RingGeometry(0.001, 1, SPOKES, RINGS).rotateX(-Math.PI / 2), pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i++) pos.setY(i, lift * Math.exp(-Math.hypot(pos.getX(i), pos.getZ(i)) * 5));
    this.material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uRadius: u(radius), uGrow: u(0), uFade: u(1), uTime: u(0), uHeat: u(0), uSeed: u(0), uEye: u(0) } });
    this.object = new THREE.Mesh(g, this.material); this.object.frustumCulled = false; this.object.renderOrder = ORDER; this.object.visible = false;
  }
  place(at: THREE.Vector3, seed: number): void { this.object.position.copy(at); this.material.uniforms.uSeed!.value = (seed * 2.71) % 19; }
  update(dt: number): void { const u = this.material.uniforms; this.object.visible = this.grow > 0.001 && this.fade > 0.003; u.uTime!.value += dt; u.uGrow!.value = this.grow; u.uFade!.value = this.fade; u.uHeat!.value = this.heat; u.uEye!.value = this.eye * EYE; }
  clear(): void { this.grow = this.heat = this.eye = 0; this.fade = 1; this.material.uniforms.uTime!.value = 0; this.object.visible = false; }
  dispose(): void { this.object.removeFromParent(); this.object.geometry.dispose(); this.material.dispose(); }
}
