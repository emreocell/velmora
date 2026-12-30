/** Gökten inen ışık: tek parlak göbek değil, akan yüzlerce tel; hep kameraya döner, iki ucu dağılır. */
import * as THREE from 'three';
import { stripGeometry, type Part } from '../lanes';
import { NOISE2 } from '../particles/glsl';

const VERT = /* glsl */ `
uniform vec3 uTop, uFoot; uniform vec2 uWide; varying vec2 vP; varying float vNear;
void main() {
  vec3 p = mix(uTop, uFoot, position.x), way = normalize(uFoot - uTop), eye = cameraPosition - p; vec3 side = cross(way, eye); side /= max(length(side), .001);
  p += side * position.y * mix(uWide.x, uWide.y, position.x); vP = position.xy; vNear = smoothstep(2., 7., length(eye)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
const FRAG = /* glsl */ `
uniform vec2 uWide; uniform float uTime, uPower, uReach, uCore, uSeed; uniform vec3 uTint, uHot; varying vec2 vP; varying float vNear;
${NOISE2}
void main() {
  float s = vP.x, v = vP.y, m = v * mix(uWide.x, uWide.y, s), off = abs(v);
  float fine = noise2(vec2(v * 90. + uSeed, s * 3. - uTime * 2.6)), mid = noise2(vec2(v * 34. - uSeed, s * 2. - uTime * 1.7)), broad = noise2(vec2(v * 11. + uSeed * 2., s * 1.2 - uTime * .8));
  float spread = 1. - smoothstep(.15, 1., off + (broad - .5) * .5), wires = smoothstep(.50, .80, fine * .55 + mid * .5) * spread + smoothstep(.56, .78, mid) * spread * .6;
  float beads = smoothstep(.93, 1., noise2(vec2(v * 60. + uSeed, s * 60. - uTime * 34.))) * spread; // teller boyunca düşen kıvılcım
  float heart = exp(-pow(m / max(uCore * (.7 + .6 * broad), .01), 2.)), veil = exp(-off * off * 5.) * (.35 + .5 * broad);
  float top = smoothstep(0., .04, s), foot = smoothstep(uReach, uReach - .08 - .16 * mid, s), a = (wires * .8 + heart + veil * .32) * top * foot * uPower * vNear;
  vec3 c = mix(uTint, uHot, clamp(heart * 1.3 + wires * .35, 0., 1.)); c += uHot * beads * 1.4; float solid = clamp(a, 0., 1.);
  gl_FragColor = vec4(c * solid, solid * (.25 + .6 * clamp(heart + wires * .4, 0., 1.)));
  #include <colorspace_fragment>
}`;
const ORDER = 15;

export class LightFall implements Part {
  readonly object: THREE.Mesh;
  /** Güç, ucun indiği yer 0..1.2, göbeğin yarıçapı (m) */
  power = 0; reach = 1.2; core = 0.6;
  private readonly material: THREE.ShaderMaterial;
  constructor(tint: THREE.ColorRepresentation, hot: THREE.ColorRepresentation, heat = 1.4) {
    const u = (value: unknown): THREE.IUniform => ({ value });
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTop: u(new THREE.Vector3(0, 10, 0)), uFoot: u(new THREE.Vector3()), uWide: u(new THREE.Vector2(2, 4)), uTime: u(0), uPower: u(0), uReach: u(1.2), uCore: u(0.6), uSeed: u(0), uTint: u(new THREE.Color(tint)), uHot: u(new THREE.Color(hot).multiplyScalar(heat)) },
    });
    this.object = new THREE.Mesh(stripGeometry(12), this.material); this.object.frustumCulled = false; this.object.renderOrder = ORDER; this.object.visible = false;
  }
  /** Tepe ve dip; yarı genişlikler m */
  place(top: THREE.Vector3, foot: THREE.Vector3, wideTop: number, wideFoot: number, seed: number): void { const u = this.material.uniforms; u.uTop!.value.copy(top); u.uFoot!.value.copy(foot); u.uWide!.value.set(wideTop, wideFoot); u.uSeed!.value = (seed * 5.3) % 37; }
  update(dt: number): void { const u = this.material.uniforms; this.object.visible = this.power > 0.004; u.uTime!.value += dt; u.uPower!.value = this.power; u.uReach!.value = this.reach; u.uCore!.value = this.core; }
  clear(): void { this.power = 0; this.reach = 1.2; this.material.uniforms.uTime!.value = 0; this.object.visible = false; }
  dispose(): void { this.object.removeFromParent(); this.object.geometry.dispose(); this.material.dispose(); }
}
