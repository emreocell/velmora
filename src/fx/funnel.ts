/** Hortum: bükülen dönel yüzey üstünde akan boya kuşakları. İç içe üç kat; aralarından arkası görünür. */
import * as THREE from 'three';
import { Lanes, type Air, type Part } from './lanes';
import { NOISE2 } from './particles/glsl';

const LAYERS = 3;
const AROUND = 44;
const UP = 36;

const VERT = /* glsl */ `
attribute vec4 aLayer; // kat oranı, dönüş hızı, tohum
uniform float uTime, uGrow, uHeight, uFoot, uMouth, uLean; varying vec3 vRun, vOut, vWorld; varying float vFacing, vLayer;
void main() {
  float v = position.y, a = position.x * 6.2831853 - uTime * aLayer.y, up = v * uGrow, layer = aLayer.x;
  float r = mix(uFoot, uMouth, pow(v, 1.7)) * layer * (1. + .10 * sin(a * 2. + uTime * 5. + v * 9.)) * (.35 + .65 * uGrow) + uFoot * .9 * smoothstep(.12, 0., v);
  vec2 bend = vec2(sin(uTime * 1.7 + v * 3.4) - sin(uTime * 1.7), cos(uTime * 1.3 + v * 2.7) - cos(uTime * 1.3)) * uLean * v;
  vec3 out_ = vec3(cos(a), 0., sin(a)), p = vec3(out_.x * r + bend.x, up * uHeight, out_.z * r + bend.y); vec4 w = modelMatrix * vec4(p, 1.);
  vRun = vec3(position.x, v, aLayer.z); vOut = normalize(out_ + vec3(0., -.35, 0.)); vWorld = w.xyz; vFacing = dot(vOut, normalize(cameraPosition - w.xyz)); vLayer = layer;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = /* glsl */ `
uniform float uTime, uGrow, uFade, uGlow; uniform vec3 uDark, uLight, uHot, uSun, uSky, uSunDir; varying vec3 vRun, vOut, vWorld; varying float vFacing, vLayer;
${NOISE2}
float ring(vec2 q, float wrap) { float f = fract(q.x); vec2 a = vec2(f * wrap + 64., q.y); return mix(noise2(a), noise2(a - vec2(wrap, 0.)), smoothstep(.75, 1., f)); } // dikişsiz
void main() {
  float v = vRun.y, seed = vRun.z; vec2 q = vec2(vRun.x + v * 1.15, v * 5.5 + seed); // kuşaklar sarmal
  float broad = ring(q, 5.), hair = ring(q * vec2(1., 4.2) + vec2(.3, 7.), 16.), thin = ring(q * vec2(1., 9.) + vec2(.6, 3.), 34.);
  float body = broad * .62 + hair * .28 + thin * .16, cut = .43 + .10 * vLayer + smoothstep(.75, 1., v) * .42 + smoothstep(.10, 0., v) * .18 + (1. - uFade) * .6;
  float edge = abs(vFacing), a = smoothstep(cut, cut + .13, body) * smoothstep(.0, .42, edge + (hair - .5) * .2) * uFade * smoothstep(0., .1, uGrow);
  float lit = clamp(dot(normalize(vOut * vec3(1., .4, 1.)), uSunDir) * .55 + .45, 0., 1.) * (.65 + .7 * hair), back = pow(max(dot(normalize(vWorld - cameraPosition), uSunDir), 0.), 3.);
  vec3 tone = mix(uDark, uLight, clamp(lit * .8 + (hair - .45) * .9, 0., 1.)); vec3 c = tone * (uSky * .8 + uSun * (lit * lit * .5 + back * .2)); c = c * 1.15 / (.55 + c);
  vec3 fire = mix(uHot * vec3(.42, .10, .10), uHot, smoothstep(.45, .62, body)); fire = mix(fire, uHot * vec3(1.5, 1.9, 2.2), smoothstep(.62, .78, body + (1. - v) * .10)); c = mix(c, fire * (.75 + .5 * thin), uGlow);
  gl_FragColor = vec4(c * a, a * mix(.86, .82, uGlow));
  #include <colorspace_fragment>
}`;

export interface FunnelLook { dark: THREE.ColorRepresentation; light: THREE.ColorRepresentation; hot: THREE.ColorRepresentation; glow: number }
export const WIND_LOOK: FunnelLook = { dark: '#3f4470', light: '#d3b98a', hot: '#ffb060', glow: 0 };
export const BLAZE_LOOK: FunnelLook = { dark: '#5a2430', light: '#e89a50', hot: '#e04a12', glow: 0.96 };

export const GALE_LOOK: FunnelLook = { dark: '#1b1634', light: '#6b5a86', hot: '#8f6cff', glow: 0 };

export class Funnel implements Part {
  readonly object: THREE.Mesh;
  /** 0..1 yerden göğe uzama, görünürlük */
  grow = 0; fade = 1;
  private readonly lanes: Lanes;
  private readonly material: THREE.ShaderMaterial;

  constructor(look: FunnelLook = WIND_LOOK) {
    const pos: number[] = [], idx: number[] = [];
    for (let j = 0; j <= UP; j++) for (let i = 0; i <= AROUND; i++) { pos.push(i / AROUND, j / UP, 0); if (i < AROUND && j < UP) { const o = j * (AROUND + 1) + i, n = o + AROUND + 1; idx.push(o, n, o + 1, o + 1, n, n + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    this.lanes = new Lanes(g, ['aLayer'], LAYERS); for (let i = 0; i < LAYERS; i++) this.lanes.put(0, this.lanes.next(), 0.5 + i * 0.28, 5.4 - i * 1.3, i * 11.7, 0);
    const num = (value = 0): THREE.IUniform => ({ value }), tone = (c: THREE.ColorRepresentation, k = 1): THREE.IUniform => ({ value: new THREE.Color(c).multiplyScalar(k) });
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime: num(), uGrow: num(), uFade: num(), uGlow: num(look.glow), uHeight: num(14), uFoot: num(0.8), uMouth: num(5), uLean: num(0.8), uDark: tone(look.dark), uLight: tone(look.light), uHot: tone(look.hot, 1.6), uSun: tone('#ffffff'), uSky: tone('#ffffff'), uSunDir: { value: new THREE.Vector3(0, 1, 0) } },
    });
    this.object = new THREE.Mesh(this.lanes.geometry, this.material); this.object.frustumCulled = false; this.object.renderOrder = 14;
  }

  shape(height: number, foot: number, mouth: number, lean: number): void { const u = this.material.uniforms; u.uHeight!.value = height; u.uFoot!.value = foot; u.uMouth!.value = mouth; u.uLean!.value = lean; }
  light(a: Air): void { const u = this.material.uniforms; u.uSun!.value.copy(a.sun); u.uSky!.value.copy(a.sky); u.uSunDir!.value.copy(a.sunDir); }
  update(dt: number): void { const u = this.material.uniforms; u.uTime!.value += dt; u.uGrow!.value = this.grow; u.uFade!.value = this.fade; this.object.visible = this.grow > 0.01 && this.fade > 0.01; this.lanes.flush(); }
  clear(): void { this.grow = 0; this.fade = 1; this.material.uniforms.uTime!.value = 0; this.object.visible = false; }
  dispose(): void { this.object.removeFromParent(); this.lanes.geometry.dispose(); this.material.dispose(); }
}
