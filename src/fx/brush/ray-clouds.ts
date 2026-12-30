/** Ufuktaki bir noktadan dışa yarılan bulutlar: dik duran geniş bir perde, kümeler kenarda büyür, ortası açıktır. */
import * as THREE from 'three';
import type { Air, Part } from '../lanes';
import { NOISE2 } from '../particles/glsl';

const VERT = /* glsl */ `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const FRAG = /* glsl */ `
uniform float uGrow, uFade, uSeed, uTime; uniform vec3 uSun, uSky; uniform vec2 uLit; varying vec2 vP;
${NOISE2}
void main() {
  float r = length(vP), turn = atan(vP.y, vP.x); if (r > 1. || vP.y < -.12) discard;
  vec2 dir = vP / max(r, 1e-4); float out_ = log(r + .03) * 2.2 - uGrow * 1.1 - uTime * .05; // noktadan dışa akar
  float arm = fbm2(dir * 4.6 + uSeed), lump = fbm2(vec2(turn * 5. + uSeed, out_ * 1.6)), puff = fbm2(vP * 9. - dir * uTime * .12 + uSeed * 2.), hair = noise2(vec2(turn * 46. + uSeed, out_ * 1.3));
  float body = arm * .85 + lump * .5 + (puff - .5) * .75 + (hair - .5) * .3, cover = smoothstep(.72, .86, body) * smoothstep(.07, .3, r) * smoothstep(1., .7, r);
  float front = smoothstep(uGrow * 1.25, uGrow * 1.25 - .35, r + (lump - .5) * .3), a = cover * front * uFade * smoothstep(.02, .16, vP.y + (lump - .5) * .12); if (a < .004) discard;
  vec2 toSun = uLit * .035; float relief = puff - fbm2((vP + toSun) * 9. - dir * uTime * .12 + uSeed * 2.), swell = arm * .6 - fbm2(normalize(vP + toSun * 3.) * 4.6 + uSeed) * .6;
  float lit = clamp(.5 + relief * 2.4 + swell * 1.6 - (body - .95) * .35, 0., 1.); // güneşe bakan yan ak, öteki mor
  vec3 paint = mix(vec3(.4, .36, .6), vec3(.88, .66, .68), smoothstep(.2, .46, lit)); paint = mix(paint, vec3(1.14, 1.04, .9), smoothstep(.46, .66, lit + (hair - .5) * .25));
  vec3 air = uSky * .6 + uSun * .5; float lum = dot(air, vec3(.3, .6, .1)); air = mix(air / max(lum, .02), vec3(1.), .55) * clamp(lum, .3, 1.);
  gl_FragColor = vec4(paint * air * a, a);
  #include <colorspace_fragment>
}`;
const ORDER = 10;

export class RayClouds implements Part {
  readonly object: THREE.Mesh;
  grow = 0; fade = 1;
  private time = 0;
  private readonly side = new THREE.Vector3();
  private readonly u = { uGrow: { value: 0 }, uFade: { value: 1 }, uSeed: { value: 0 }, uTime: { value: 0 }, uSun: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uLit: { value: new THREE.Vector2(0, 1) } };
  constructor(radius: number) {
    this.object = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide }));
    this.object.renderOrder = ORDER; this.object.frustumCulled = false; this.object.scale.setScalar(radius); this.object.visible = false;
  }
  /** Noktanın yeri ve perdenin baktığı yön (kahramana doğru). */
  open(at: THREE.Vector3, toward: THREE.Vector3, seed: number): void { this.object.position.copy(at); this.object.lookAt(at.x + toward.x, at.y, at.z + toward.z); this.u.uSeed.value = (seed % 97) * 0.37; }
  light(a: Air): void { this.u.uSun.value.copy(a.sun); this.u.uSky.value.copy(a.sky); this.side.set(1, 0, 0).applyQuaternion(this.object.quaternion); this.u.uLit.value.set(this.side.dot(a.sunDir), Math.max(0.25, a.sunDir.y)).normalize(); }
  update(dt: number): void { this.time += dt; this.u.uTime.value = this.time; this.u.uGrow.value = this.grow; this.u.uFade.value = this.fade; this.object.visible = this.grow > 0 && this.fade > 0.003; }
  clear(): void { this.grow = this.time = 0; this.fade = 1; this.object.visible = false; }
  dispose(): void { this.object.removeFromParent(); this.object.geometry.dispose(); (this.object.material as THREE.Material).dispose(); }
}
