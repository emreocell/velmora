/** Araziye oturan buz yol: boyuna cila çizgileri, ak çatlaklar, kırağılı kenar, göğü yansıtan yüz. Baştan sona açılır, sonunda aynı yönde erir. */
import * as THREE from 'three';
import type { Terrain } from '../../../contracts';
import { CRACK, ICE_RAMP } from '../../../fx/arcane/leaf-paint';
import type { Air, Part } from '../../../fx/lanes';
import { NOISE2 } from '../../../fx/particles/glsl';

const LONG = 60;
const ACROSS = 8;
const LIFT = 0.09;
const VERT = /* glsl */ `attribute vec2 aAt; varying vec2 vAt; varying vec3 vWorld; void main() { vAt = aAt; vWorld = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
const FRAG = /* glsl */ `
uniform float uHead, uTail, uFlash, uSeed, uHalf; uniform vec3 uSun, uSky, uSunDir; varying vec2 vAt; varying vec3 vWorld; ${NOISE2}${ICE_RAMP}${CRACK}
void main() {
  float d = vAt.x, w = vAt.y; vec2 q = vec2(d, w) * .55 + uSeed; q += (noise2(q * 1.6) - .5) * .5; float coast = noise2(vec2(d * .5, sign(w) * 3. + uSeed)) * .8 + noise2(vec2(d * 2.2, sign(w) * 5. + uSeed)) * .35;
  float edge = uHalf * (.72 + .3 * coast) - abs(w), cover = smoothstep(.0, .16, min(edge, min((uHead - d + (noise2(vec2(w * 1.3, uSeed)) - .5) * 2.4) * .3, (d - uTail + (noise2(vec2(w * 2., d * 1.4)) - .5) * 3.) * .5))); if (cover < .01) discard;
  float glide = noise2(vec2(w * 2.6 + noise2(vec2(d * .3, w)) * 1.4 + uSeed, d * .22)), hair = noise2(vec2(w * 13. + glide * 3., d * .5)), deep = noise2(vec2(d, w) * .4 + uSeed) * .6 + noise2(vec2(w, d) * .9 + uSeed) * .34, press = noise2(vec2(d, w) * .7 + 11.);
  float vein = smoothstep(.02 + .13 * press * press, .0, crack(q)), rime = edge < .8 ? smoothstep(.55, .0, edge + (noise2(vec2(d, w) * 4.) - .5) * .5) : 0.; if (press > .5) vein += .5 * smoothstep(.06, .0, crack(q * 2.7 + 3.)) * smoothstep(.5, .7, press);
  float t = .2 + .42 * deep + .3 * (glide - .45) + .16 * (hair - .5) + .5 * vein + .6 * rime + .3 * smoothstep(3., 0., uHead - d); vec3 eye = normalize(vWorld - cameraPosition), face = normalize(vec3(noise2(q * 3.) - .5, 7., noise2(q * 3. + 9.) - .5)), back = reflect(eye, face);
  float day = clamp(dot(uSky, vec3(.33)) * 1.25, .55, 1.), sheen = pow(1. - abs(eye.y), 3.); vec3 c = iceRamp(clamp(t, .08, 1.06)) * day; c = mix(c, vec3(.92, .62, .86) * day * (.7 + .6 * glide), sheen * .5 * (1. - rime));
  c += uSun * vec3(1.1, .75, .55) * pow(max(dot(back, uSunDir), 0.), 40.) * (.3 + hair) + iceRamp(.95) * uFlash * (.05 + .6 * vein); float a = cover * mix(.86, .97, clamp(rime + vein, 0., 1.)); gl_FragColor = vec4(c * a, a);
  #include <colorspace_fragment>
}`;

export class IceRoad implements Part {
  readonly object: THREE.Mesh;
  /** Açılan ve eriyen uçlar, yol boyunca m */
  head = 0; tail = -9; flash = 0;
  private readonly at: THREE.BufferAttribute;
  private readonly run: THREE.BufferAttribute;
  private readonly material: THREE.ShaderMaterial;

  constructor() {
    const g = new THREE.BufferGeometry(), size = (LONG + 1) * (ACROSS + 1), idx: number[] = [], num = (value = 0): THREE.IUniform => ({ value }); this.at = new THREE.Float32BufferAttribute(new Float32Array(size * 3), 3); this.run = new THREE.Float32BufferAttribute(new Float32Array(size * 2), 2);
    for (let i = 0; i < LONG; i++) for (let j = 0; j < ACROSS; j++) { const o = i * (ACROSS + 1) + j, q = o + ACROSS + 1; idx.push(o, q, o + 1, o + 1, q, q + 1); }
    g.setAttribute('position', this.at); g.setAttribute('aAt', this.run); g.setIndex(idx);
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      uniforms: { uHead: num(), uTail: num(), uFlash: num(), uSeed: num(), uHalf: num(), uSun: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) } },
    });
    this.object = new THREE.Mesh(g, this.material); this.object.frustumCulled = false; this.object.visible = false; this.object.renderOrder = 2;
  }
  /** `from` ucundan `dir` yönünde `length` m; araziyi bir kez örnekler. */
  place(terrain: Terrain, from: THREE.Vector3, dir: THREE.Vector3, length: number, half: number, seed: number): void {
    let n = 0; for (let i = 0; i <= LONG; i++) for (let j = 0; j <= ACROSS; j++, n++) { const d = (i / LONG) * length, w = ((j / ACROSS) * 2 - 1) * half, x = from.x + dir.x * d - dir.z * w, z = from.z + dir.z * d + dir.x * w; this.at.setXYZ(n, x, terrain.heightAt(x, z) + LIFT, z); this.run.setXY(n, d, w); }
    this.at.needsUpdate = this.run.needsUpdate = true; this.material.uniforms.uSeed!.value = (seed * 5.3) % 37; this.material.uniforms.uHalf!.value = half;
  }
  light(a: Air): void { const u = this.material.uniforms; u.uSun!.value.copy(a.sun); u.uSky!.value.copy(a.sky); u.uSunDir!.value.copy(a.sunDir); }
  update(): void { const u = this.material.uniforms; u.uHead!.value = this.head; u.uTail!.value = this.tail; u.uFlash!.value = this.flash; this.object.visible = this.head > 0.01 && this.tail < this.head; }
  clear(): void { this.head = this.flash = 0; this.tail = -9; this.object.visible = false; }
  dispose(): void { this.object.removeFromParent(); this.object.geometry.dispose(); this.material.dispose(); }
}
