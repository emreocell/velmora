/** Göğün dikine yarığı: ufukta açılan mercek biçimli ışık, yırtık kenarları iki yana savrulan boya. */
import * as THREE from 'three';
import type { Air, Part } from '../../../../fx/lanes';
import { NOISE2 } from '../../../../fx/particles/glsl';

const VERT = /* glsl */ `
varying vec2 vAt; void main() { vAt = vec2(position.x * 2., position.y + .5); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const FRAG = /* glsl */ `
uniform float uTime, uOpen, uFade, uSeed, uSlim; uniform vec3 uSky; varying vec2 vAt;
${NOISE2}
void main() {
  float y = vAt.y, side = sign(vAt.x), jag = (noise2(vec2(y * 7. + uSeed, side * 3.)) - .5) * .5 + (noise2(vec2(y * 26. + uSeed, side * 9.)) - .5) * .28;
  float lens = pow(max(0., sin(3.1416 * pow(clamp(y, 0., 1.), .62))), .85), half_ = uOpen * uSlim * lens * (1. + jag), x = abs(vAt.x + (noise2(vec2(y * 2.2, uSeed)) - .5) * .1 * y), out_ = (x - half_) / .8, in_ = clamp(1. - x / max(half_, .001), 0., 1.);
  float hair = noise2(vec2(vAt.x * 70. + uSeed, y * 3. - uTime * .7)), thin = noise2(vec2(vAt.x * 190., y * 7. - uTime * 1.3));
  vec3 core = mix(vec3(1.02, .44, .16), vec3(1.25, .84, .36), smoothstep(.0, .3, in_ + (hair - .5) * .3)); core = mix(core, vec3(1.35, 1.22, .92), smoothstep(.3, .75, in_ + (hair - .5) * .5 + (thin - .5) * .25)); // sıcak kenar, balmumu iç
  float inside = smoothstep(0., .04, in_) * step(.002, half_);
  float curl = noise2(vec2(y * 3.1 + side * 7. + uSeed, out_ * 1.3)), bend = y - out_ * (.12 + .5 * out_ * curl) * (curl > .3 ? 1. : .4) + side * .37, stroke = noise2(vec2(out_ * 3.4 - uTime * 1.1 + uSeed, bend * 19.)) * .62 + noise2(vec2(out_ * 7. - uTime * 1.6, bend * 57.)) * .38, clump = noise2(vec2(out_ * 2.2 - uTime * .6 + side * 4., bend * 5.)); // kenardan dışa kıvrılan kıllar, iki yanda ayrı
  float veil = smoothstep(.5, .72, stroke + .24 * exp(-out_ * 9.) + (clump - .5) * .5) * exp(-max(out_, 0.) * 3.2) * smoothstep(0., .12, lens) * smoothstep(0., .25, uOpen) * smoothstep(1., .8, x);
  vec3 cloud = mix(vec3(1.25, .82, .42), mix(vec3(1.02, .72, .7), uSky * .8 + .35, .5), smoothstep(0., .35, out_)); float a = max(inside, veil * .85); vec3 c = mix(cloud, core, inside);
  c += vec3(1.2, .72, .25) * exp(-abs(x - half_) * 34.) * lens * .5 * step(.02, uOpen); a *= uFade * smoothstep(0., .03, y); float halo = exp(-max(x - half_, 0.) * 6.) * lens * .16 * uFade * uOpen * smoothstep(1., .7, x);
  gl_FragColor = vec4(c * a + vec3(1., .6, .25) * halo, a);
  #include <colorspace_fragment>
}`;

export class Tear implements Part {
  readonly object: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  /** 0 kapalı dikiş, 1 tam açık */
  open = 0; fade = 1;
  constructor() {
    const u = (value: unknown): THREE.IUniform => ({ value });
    this.object = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: u(0), uOpen: u(0), uFade: u(0), uSeed: u(0), uSlim: u(0.12), uSky: u(new THREE.Color()) } }));
    this.object.renderOrder = 6; this.object.frustumCulled = false; this.object.visible = false;
  }
  /** Ayağı `foot`ta; yüzü `face` yönüne. */
  place(foot: THREE.Vector3, face: THREE.Vector3, width: number, height: number, seed: number): void { const o = this.object; o.scale.set(width, height, 1); o.position.copy(foot); o.position.y += height / 2; o.rotation.set(0, Math.atan2(face.x, face.z), 0); o.material.uniforms.uSeed!.value = (seed * 1.37) % 23; o.material.uniforms.uTime!.value = 0; o.visible = true; }
  light(a: Air): void { this.object.material.uniforms.uSky!.value.copy(a.sky); }
  update(dt: number): void { const u = this.object.material.uniforms; u.uTime!.value += dt; u.uOpen!.value = this.open; u.uFade!.value = this.fade; }
  clear(): void { this.object.visible = false; this.open = 0; this.fade = 1; }
  dispose(): void { this.object.removeFromParent(); this.object.geometry.dispose(); this.object.material.dispose(); }
}
