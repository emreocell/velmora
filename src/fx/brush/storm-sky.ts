/** Fırtına göğü: bir noktanın çevresinde dönen boyanmış mor bulutlar, ortasında altın göz, içinde gezinen çakışlar. Ufukta asıl gök kalır. */
import * as THREE from 'three';
import type { Part } from '../lanes';
import { SKY_PAINT } from './night';

export interface StormLook { shade: string; cloud: string; lit: string; eye: string; /** Girdabın sarımı 0..1 */ swirl: number; /** Gözün eni, bulut düzleminde */ wide: number; /** Kubbenin basıklığı: büyüdükçe ufuktaki bulutlar daha az yassılır */ dome?: number; /** Bulutların sıklığı */ dense?: number }
/** Kılıç: ağır bulut örtüsü, belli belirsiz sarım */
export const BROODING: StormLook = { shade: '#150d28', cloud: '#5b3f82', lit: '#a36fb0', eye: '#e59a7c', swirl: 0.08, wide: 0 };
/** Asa ve yay: altın gözlü girdap */
export const WHIRLING: StormLook = { shade: '#120a2c', cloud: '#553a92', lit: '#c39ae0', eye: '#ffca74', swirl: 1, wide: 0.62 };

const VERT = 'varying vec3 vDir; void main() { vDir = position; gl_Position = (projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.)).xyww; }';
const FRAG = /* glsl */ `
uniform vec3 uAxis, uShade, uCloud, uLit, uEye; uniform float uDome, uDense, uGrow, uFade, uTime, uPulse, uSwirl, uWide, uSeed; varying vec3 vDir;
${SKY_PAINT}
vec2 plane(vec3 d) { return d.xz / (max(d.y, 0.) + uDome); }
void main() {
  vec3 d = normalize(vDir); float up = d.y; // Ufuk gürültüsü yüksekliğe en çok .06 ekler.
  if (up < .09 - .06) { gl_FragColor = vec4(0.); return; }
  vec2 q = plane(d) - plane(uAxis); float r = length(q); vec2 turn = q / max(r, 1e-3);
  float ragged = fbm2(turn * 2.6 + r * .5 + uSeed), edge = uGrow * 9. - r - ragged * 2.4, cover = smoothstep(0., .7, edge); if (cover < .003) { gl_FragColor = vec4(0.); return; }
  float a = cover * uFade * smoothstep(.09, .24, up + (fbm2(normalize(d.xz + 1e-4) * 5. + up * vec2(9., 14.)) - .5) * .12);
  if (a == 0.) { gl_FragColor = vec4(0.); return; }
  float s = uSwirl * 2.3 * log(r + .28) - uTime * (.10 + .32 * uSwirl / (r + .6)), k = cos(s), e = sin(s); mat2 spin = mat2(k, -e, e, k);
  vec2 w = spin * q * uDense * (.62 + .5 / (r + .7)) + uSeed, bend = vec2(noise2(w * 1.6 + 5.), noise2(w * 1.6 + 31.)) - .5; w += bend * .75 / sqrt(uDense);
  vec2 streak = spin * turn; float brush = noise2(streak * 34. + r * 1.7) * .5 + noise2(streak * 13. + r * 3.1 + 7.) * .5, grain = mix(noise2(w * vec2(9., 26.)), brush, uSwirl);
  float puff = billow(w * 1.15), next_ = billow((w - spin * turn * .16) * 1.15), light = clamp((next_ - puff) * 1.15 + .42 + (grain - .5) * .42, 0., 1.), deep = smoothstep(.25, .75, fbm2(w * .7 + 11.));
  float near_ = exp(-r * mix(.5, 1.05, uWide)) , wall = uWide > 0. ? smoothstep(uWide * .75, uWide * 1.5, r + (puff - .5) * .5 + (grain - .5) * .3) : 1.;
  vec3 c = mix(uShade, uCloud, smoothstep(.16, .56, light) * (.35 + .65 * deep)); c = mix(c, mix(uLit, uEye * 1.15, near_), smoothstep(.56, .84, light) * (.35 + .5 * deep + .4 * near_)); c = mix(c, uEye * 1.9, smoothstep(.72, .95, light) * near_ * step(.01, uWide));
  c *= .72 + .28 * smoothstep(0., .3, abs(light - .5)); // tonların arası koyu
  float flick = smoothstep(.62, .8, noise2(q * .8 + floor(uTime * 9.) * 3.7)); c += vec3(.62, .42, 1.05) * (flick * .5 + .22) * uPulse * (.25 + light);
  vec3 gate = mix(uEye * 2.3, uEye * 1.05 * vec3(1., .8, .85), smoothstep(0., uWide * 1.1 + .01, r + (grain - .5) * .35)); c = mix(gate * (.75 + .5 * uPulse), c, wall);
  gl_FragColor = vec4(c * a, a);
  #include <colorspace_fragment>
}`;
const ORDER = -800;

export class StormSky implements Part {
  readonly object: THREE.Mesh;
  /** 0..1 yayılma, örtü, bulut içi çakış */
  grow = 0; fade = 1; pulse = 0;
  private readonly material: THREE.ShaderMaterial;
  constructor(look: StormLook) {
    const u = (value: unknown): THREE.IUniform => ({ value }), c = (hex: string): THREE.IUniform => u(new THREE.Color(hex));
    this.material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, transparent: true, premultipliedAlpha: true, depthWrite: false, uniforms: { uAxis: u(new THREE.Vector3(0, 0.4, -0.9)), uShade: c(look.shade), uCloud: c(look.cloud), uLit: c(look.lit), uEye: c(look.eye), uSwirl: u(look.swirl), uWide: u(look.wide), uDome: u(look.dome ?? 0.17), uDense: u(look.dense ?? 1), uGrow: u(0), uFade: u(1), uTime: u(0), uPulse: u(0), uSeed: u(0) } });
    this.object = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), this.material); this.object.frustumCulled = false; this.object.renderOrder = ORDER; this.object.visible = false;
  }
  /** Bulutların döndüğü yön (birim). */
  open(axis: THREE.Vector3, seed: number): void { (this.material.uniforms.uAxis!.value as THREE.Vector3).copy(axis); this.material.uniforms.uSeed!.value = (seed * 3.17) % 23; }
  update(dt: number): void { const u = this.material.uniforms; this.object.visible = this.grow > 0.001 && this.fade > 0.003; u.uTime!.value += dt; u.uGrow!.value = this.grow; u.uFade!.value = this.fade; u.uPulse!.value = this.pulse; }
  clear(): void { this.grow = this.pulse = 0; this.fade = 1; this.material.uniforms.uTime!.value = 0; this.object.visible = false; }
  dispose(): void { this.object.removeFromParent(); this.object.geometry.dispose(); this.material.dispose(); }
}
