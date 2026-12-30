/** Göğün yarığı: iki nokta arasında açılan, kameraya dönük geniş şerit. İçinden bakış yönüne bağlı bir gece görünür, kenarları ak-altın alevle yanar. */
import * as THREE from 'three';
import type { Part } from '../lanes';
import { SKY_PAINT } from './night';

const VERT = /* glsl */ `
uniform vec3 uFoot, uTip; uniform float uWide; varying vec2 vQ; varying vec3 vWorld;
void main() {
  vec3 p = mix(uFoot, uTip, position.x), eye = cameraPosition - p, side = cross(normalize(uTip - uFoot), eye); p += normalize(side) * position.y * uWide * SPILL; vQ = vec2(position.x * length(uTip - uFoot) / uWide, position.y * SPILL); vWorld = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
/** Alevlerin yarığın yarı enine göre taştığı pay */
const SPILL = '1.9';
const FRAG = /* glsl */ `
uniform float uOpen, uReach, uFade, uHeat, uTime, uSeed, uLong; varying vec2 vQ; varying vec3 vWorld;
${SKY_PAINT}
void main() {
  float s = vQ.x, along = s / uLong, v = vQ.y, up = sign(v), jag = fbm2(vec2(s * 1.1, v * .8 + uSeed)); if (along + (jag - .5) * .06 > uReach) discard;
  float body = smoothstep(.02, .5, along) * (.82 + .3 * noise2(vec2(s * .6 + uSeed, up * 3.))) * uOpen, fray = noise2(vec2(s * 1.6 - abs(v) * 2.2, v * 3.4 + uSeed)) - .5, hair = noise2(vec2(s * 3.2 - abs(v) * 6., v * 17.)) - .5;
  float swell = smoothstep(.02, .3, along), d = abs(v) - body + fray * .3 * (.1 + uOpen) * swell + hair * .09 * swell, girth = (.035 + .025 * uOpen) * (.35 + .65 * swell) * (.35 + 1.3 * noise2(vec2(s * .9 - uTime * .7, up * 5. + uSeed))), taper = smoothstep(0., .06, along) * smoothstep(1., .82, along + (jag - .5) * .1);
  float tongue = noise2(vec2(s * 1.5 - abs(v) * 2.4 - uTime * 2.6, v * 5. + uSeed)) * .62 + noise2(vec2(s * 3.4 - abs(v) * 5. - uTime * 4.2, v * 12.)) * .38, lick = tongue - .34 - max(d, 0.) * (1.5 - .75 * uOpen), flame = smoothstep(0., .09, lick) * step(0., d);
  vec3 ray = normalize(vWorld - cameraPosition); vec2 p = ray.xz / (1. + max(ray.y, -.35)) + vec2(uSeed, -uSeed) * .37;
  float veil = fbm2(p * 3. + 2.), spine = exp(-pow((v * .9 + (veil - .5) * 1.1) * 2.1, 2.)); // gökada, yarığın ortasınca akar
  vec3 c = mix(vec3(.006, .010, .055), vec3(.022, .03, .19), smoothstep(.3, .7, veil)); c *= .55; c += spine * (vec3(.03, .012, .09) * veil + vec3(.5, .2, .34) * pow(fbm2(p * 9. + 4.), 4.) * 1.6 + vec3(.03, .06, .18) * pow(veil, 3.));
  c += stars(p, 46., .72, uTime) * 2.2 + stars(p + 4.3, 96., .66, uTime) * 1.4 + stars(p + 8.1, 210., .6 - spine * .2, uTime);
  float inside = smoothstep(.015, -.02, d), near_ = exp(min(d, 0.) * 15.); c += vec3(.7, .26, .05) * near_ * (.25 + .5 * tongue);
  float core = smoothstep(girth, girth * .35, abs(d + girth * .3)), band = smoothstep(girth * 2.4, girth, abs(d));
  vec3 fire = mix(vec3(.26, .05, .02), vec3(.72, .2, .025), smoothstep(.04, .22, lick)); fire = mix(fire, vec3(1.15, .58, .13), smoothstep(.26, .46, lick));
  float soot = smoothstep(.05, .02, abs(lick - .03)) * smoothstep(.05, .3, d) * step(.45, noise2(vec2(s * 1.3, v * 2. + 7.)));
  c = mix(fire, c, inside); c = mix(c, vec3(.95, .34, .045), band); c = mix(c, vec3(1.7, 1.35, .75), core); c = mix(c, vec3(.05, .025, .03), soot * (1. - band));
  float a = max(max(inside, band), flame) * taper * uFade * smoothstep(1.9, 1.6, abs(v)); if (a < .004) discard; c *= 1. + uHeat * (band + core * .6 + near_ * .4 * inside);
  gl_FragColor = vec4(c * a, a);
  #include <colorspace_fragment>
}`;
const ORDER = 11;
const STEPS = 40;

export class SkyRift implements Part {
  readonly object: THREE.Mesh;
  /** 0..1 aralık, çizilen boy, örtü, kenarın ısısı */
  open = 0; reach = 0; fade = 1; heat = 0;
  private readonly material: THREE.ShaderMaterial;
  constructor() {
    const u = (value: unknown): THREE.IUniform => ({ value });
    this.material = new THREE.ShaderMaterial({ vertexShader: VERT.replaceAll('SPILL', SPILL), fragmentShader: FRAG, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uFoot: u(new THREE.Vector3()), uTip: u(new THREE.Vector3(0, 1, 0)), uWide: u(1), uLong: u(1), uOpen: u(0), uReach: u(0), uFade: u(1), uHeat: u(0), uTime: u(0), uSeed: u(0) } });
    this.object = new THREE.Mesh(new THREE.PlaneGeometry(1, 2, STEPS, 1).translate(0.5, 0, 0), this.material); this.object.frustumCulled = false; this.object.renderOrder = ORDER; this.object.visible = false;
  }
  /** `wide`: açıkken yarı en, m */
  place(foot: THREE.Vector3, tip: THREE.Vector3, wide: number, seed: number): void { const u = this.material.uniforms; (u.uFoot!.value as THREE.Vector3).copy(foot); (u.uTip!.value as THREE.Vector3).copy(tip); u.uWide!.value = wide; u.uLong!.value = foot.distanceTo(tip) / wide; u.uSeed!.value = (seed * 1.37) % 11; }
  update(dt: number): void { const u = this.material.uniforms; this.object.visible = this.reach > 0.001 && this.fade > 0.003; u.uTime!.value += dt; u.uOpen!.value = this.open; u.uReach!.value = this.reach * 1.05; u.uFade!.value = this.fade; u.uHeat!.value = this.heat; }
  clear(): void { this.open = this.reach = this.heat = 0; this.fade = 1; this.material.uniforms.uTime!.value = 0; this.object.visible = false; }
  dispose(): void { this.object.removeFromParent(); this.object.geometry.dispose(); this.material.dispose(); }
}
