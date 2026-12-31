/** Özel vuruşların göğü: bir noktadan boya gibi yayılan yıldızlı gece, gökada kuşağı ve kenarı ışıklı fırça bulutları. */
import * as THREE from 'three';
import type { Part } from '../lanes';
import { NOISE2 } from '../particles/glsl';

export interface NightLook { zenith: string; low: string; haze: string; /** Bulutun gölgesi, gövdesi, ışık yüzü */ shade: string; cloud: string; lit: string; /** Bulut örtüsü 0..1 */ cover: number; /** Eksen çevresinde sarılan ince tüyler */ wisps: number }
export const GOLD_NIGHT: NightLook = { zenith: '#04061f', low: '#17195c', haze: '#7a4a4a', shade: '#1d1d55', cloud: '#6b5488', lit: '#ffbf7c', cover: 1, wisps: 1 };

const VERT = 'varying vec3 vDir; void main() { vDir = position; gl_Position = (projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.)).xyww; }';
/** Yıldız, bulut kümesi ve tüy; başka gökler de kullanır. */
export const SKY_PAINT = /* glsl */ `
${NOISE2}
vec3 stars(vec2 p, float scale, float rare, float time) {
  vec2 cell = floor(p * scale), q = fract(p * scale) - .5, h = hash22(cell + 7.3); float pick = hash21(cell * 1.7 + 3.1), big = pow(hash21(cell + 19.7), 7.), d = length(q - (h - .5) * .6), beat = .6 + .4 * sin(time * (2. + 5. * h.x) + h.y * 40.);
  float dot_ = smoothstep(.07 + .13 * big, 0., d) * step(rare, pick) * beat; return dot_ * mix(vec3(.55, .72, 1.4), vec3(1.5, 1.1, .7), step(.62, h.x)) * (.35 + 2.4 * big);
}
vec3 milky(vec2 p, float time) {
  vec2 b = mat2(.82, .57, -.57, .82) * p; float dust = fbm2(b * vec2(2.2, 5.) + 3.), lane = exp(-pow((b.y + .3 + (dust - .5) * .5) * 3.6, 2.)), dark = smoothstep(.44, .62, fbm2(b * vec2(5., 9.) + 9.));
  return lane * (vec3(.030, .012, .10) * dust + vec3(.008, .035, .15) * dust * dust + vec3(.42, .14, .36) * pow(dust, 6.) * 2.) * (1. - dark * .8) + stars(p + 8.1, 190., .72 - lane * .5, time) * (.35 + lane);
}
float billow(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * abs(noise2(p) * 2. - 1.); p = mat2(1.7, 1.1, -1.1, 1.7) * p + 3.7; a *= .52; } return s; }
/** a: yatay açı, h: yükseklik 0..1; x örtü, y ışık yüzü */
vec2 bank(vec2 s, vec2 light, float cover, float time) {
  // billow negatif olamaz. Bulut gövdesi yoksa ışık yüzü de görünmez.
  float hill = noise2(vec2(s.x * 1.5 + 4., 1.5)) * .30 + noise2(vec2(s.x * 4.2, 7.)) * .10, open = hill * cover - s.y;
  if (open * 2.6 + .36 <= 0.) return vec2(0.);
  vec2 q = vec2(s.x * 3.6 + time * .02, s.y * 9.5);
  q += (vec2(noise2(q * .9 + 5.), noise2(q * .9 + 31.)) - .5) * 1.1;
  float body = open * 2.6 + .36 - billow(q);
  if (body <= 0.) return vec2(0.);
  vec2 step_ = normalize(light - s + 1e-4) * vec2(.13, .24);
  float next_ = (open - step_.y * .2) * 2.6 + .36 - billow(q + step_);
  return vec2(smoothstep(0., .10, body), clamp((body - next_) * 1.6 + .36, 0., 1.));
}`;
const FRAG = /* glsl */ `
uniform vec3 uAxis, uZenith, uLow, uHaze, uShade, uCloud, uLit; uniform float uGrow, uFade, uTime, uCover, uWisps, uPulse, uSeed; varying vec3 vDir;
${SKY_PAINT}
void main() {
  vec3 d = normalize(vDir), side = normalize(cross(uAxis, vec3(0., 1., 0.))), top = cross(side, uAxis); vec2 e = vec2(dot(d, side), dot(d, top)); float ang = acos(clamp(dot(d, uAxis), -1., 1.));
  vec2 turn = e / max(length(e), 1e-4);
  // Gürültü kenarı en çok 1.1 + .15 geriye çeker. Işıklı kenar sönünce içi tam doludur.
  float edge = uGrow * 4.2 - ang, cover = 1.;
  if (uGrow <= .985 || edge <= 1.1 + .15 + .22) {
    edge -= fbm2(turn * 3.2 + ang * 1.1 + uSeed) * 1.1;
    cover = smoothstep(0., .22, edge + (noise2(turn * 22. + ang * 9.) - .5) * .3);
    if (cover < .003) { gl_FragColor = vec4(0.); return; }
  }
  vec2 p = d.xz / (1. + max(d.y, -.35)); float up = clamp(d.y, 0., 1.), near_ = exp(-ang * 1.5);
  vec3 c = mix(uLow, uZenith, smoothstep(.0, .5, up)); c = mix(c, uHaze, .6 * exp(-up * 10.) * smoothstep(2.6, .2, ang)); c += stars(p, 40., .80, uTime) * 1.5 + stars(p + 4.3, 88., .74, uTime) + milky(p, uTime);
  if (ang > .42 && ang < 1.7) {
    float s = 3.4 * log(ang + .22) - uTime * .05; vec2 flow = mat2(cos(s), -sin(s), sin(s), cos(s)) * turn; // eksen çevresinde sarılan tüyler
    float strand = fbm2(flow * 2.1 + vec2(ang * 1.1, uSeed)), hairs = noise2(flow * 46. + ang * 2.) * .5 + noise2(flow * 17. + ang * 3. + 7.) * .5, wisp = smoothstep(.54, .86, strand + (hairs - .5) * .5) * smoothstep(.42, .72, ang) * smoothstep(1.7, .9, ang) * uWisps;
    c = mix(c, mix(uCloud, uLit, smoothstep(.55, .75, strand + (hairs - .5) * .5)) * (.25 + near_ * 1.1), wisp * .85);
  }
  vec2 lay = vec2(atan(e.x, dot(d, normalize(vec3(uAxis.x, 0., uAxis.z)))), up), eye = vec2(0., uAxis.y); // kümeler ufukta, ışık eksenden
  float grain = noise2(mat2(.8, .6, -.6, .8) * lay * vec2(26., 110.)) * .5 + noise2(mat2(.9, -.44, .44, .9) * lay * vec2(12., 70.) + 4.) * .5;
  for (int i = 0; i < 2; i++) { // uzak ve yakın sıra
    float far = 1. - float(i); vec2 b = bank(lay * (1. + far * .7) + vec2(uSeed + far * 9., far * -.02), eye * (1. + far * .7) + vec2(uSeed + far * 9., 0.), uCover * (1.15 + far * .35), uTime);
    if (b.x == 0.) continue;
    float light = b.y + (grain - .5) * .34; vec3 puff = mix(uShade, uCloud, smoothstep(.12, .52, light)); puff = mix(puff, mix(uCloud, uLit, .35 + .65 * near_), smoothstep(.48, .86, light)); puff = mix(puff, uLit * 1.3 + .1, smoothstep(.8, 1., light) * near_);
    c = mix(c, mix(puff * (.34 + (1.05 + uPulse) * near_), uHaze, far * .3), b.x * smoothstep(3.1, 2.4, abs(lay.x)) * (.94 - far * .12)); }
  c += uLit * exp(-ang * 5.5) * (.05 + .4 * uPulse);
  if (uGrow <= .985) c = mix(c, uLit * 1.5, exp(-max(edge, 0.) * 9.) * (.4 + .6 * noise2(turn * 30. + ang * 14.)));
  float a = cover * uFade; gl_FragColor = vec4(c * a, a);
  #include <colorspace_fragment>
}`;
/** Oyunun bulutlarından sonra, dünyadaki saydamlardan önce */
const ORDER = -800;

export class Night implements Part {
  readonly object: THREE.Mesh;
  /** 0..1 yayılma, örtü, ışığın vuruşu */
  grow = 0; fade = 1; pulse = 0;
  private readonly material: THREE.ShaderMaterial;
  constructor(look: NightLook) {
    const u = (value: unknown): THREE.IUniform => ({ value }), c = (hex: string): THREE.IUniform => u(new THREE.Color(hex));
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, transparent: true, premultipliedAlpha: true, depthWrite: false,
      uniforms: { uAxis: u(new THREE.Vector3(0, 0.3, -1)), uZenith: c(look.zenith), uLow: c(look.low), uHaze: c(look.haze), uShade: c(look.shade), uCloud: c(look.cloud), uLit: c(look.lit), uCover: u(look.cover), uWisps: u(look.wisps), uGrow: u(0), uFade: u(1), uTime: u(0), uPulse: u(0), uSeed: u(0) },
    });
    this.object = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), this.material); this.object.frustumCulled = false; this.object.renderOrder = ORDER; this.object.visible = false;
  }
  /** Göğün yayıldığı yön (birim). */
  open(axis: THREE.Vector3, seed: number): void { (this.material.uniforms.uAxis!.value as THREE.Vector3).copy(axis); this.material.uniforms.uSeed!.value = (seed * 3.17) % 23; }
  update(dt: number): void { const u = this.material.uniforms; this.object.visible = this.grow > 0.001 && this.fade > 0.003; u.uTime!.value += dt; u.uGrow!.value = this.grow; u.uFade!.value = this.fade; u.uPulse!.value = this.pulse; }
  clear(): void { this.grow = this.pulse = 0; this.fade = 1; this.material.uniforms.uTime!.value = 0; this.object.visible = false; }
  dispose(): void { this.object.removeFromParent(); this.object.geometry.dispose(); this.material.dispose(); }
}
