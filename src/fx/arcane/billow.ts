/** Boyanmış bulut topağı: loblu gövde, güneşe bakan yanı sıcak, çukuru mor; dağılırken lif lif aşınır. Buhar, fırtına duvarı, savrulan kar. */
import * as THREE from 'three';
import { Lanes, template, type Air, type Part } from '../lanes';
import { NOISE2 } from '../particles/glsl';
import { SMOKE_RAMP, STEAM_RAMP, STORM_RAMP } from './leaf-paint';

export interface BillowSpec {
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  /** Yarıçap: doğarken ve büyüyünce, m */ size: number; endSize: number;
  delay: number; life: number; drag: number; /** Kendiliğinden yükselme, m/sn */ rise: number;
  /** Yatay uzama: 1 yuvarlak */ stretch: number;
  /** 0,5 gölgede, 1 olağan, 1,4 ışıkta */ heat: number;
}
export const billowSpec = (o: Partial<BillowSpec>): BillowSpec => template({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0.6, endSize: 1.6, delay: 0, life: 1.4, drag: 2.4, rise: 0.5, stretch: 1, heat: 1, ...o });

const RAMP = { steam: [STEAM_RAMP, 'steamRamp(t) * uDay'], storm: [STORM_RAMP, 'stormRamp(t)'], smoke: [SMOKE_RAMP, 'smokeRamp(t) * uDay'] } as const;
export type BillowKind = keyof typeof RAMP;
const MARGIN = '1.3';
const VEIL = 'float a = smoothstep(.0, .05 + .8 * gone, f) * (1. - gone * gone * .6) * vLook.w; if (a < mix(.42, .04, smoothstep(.0, .3, gone)) * min(1., vLook.w * 2.)) discard;';
/** Aşınma: buhar tüllenir; koyu fırtına bulutu saydamlaşmaz, yırtılır */
const COVER = { steam: VEIL, smoke: VEIL, storm: 'float a = smoothstep(.4, .56, smoothstep(.0, .05 + .3 * gone, f) * (1. - gone * gone * .6)) * vLook.w; if (a < .5 * vLook.w || a < .04) discard;' } as const;

const VERT = /* glsl */ `
attribute vec4 aBirth, aMove, aShape, aLook; // yer+doğum | hız+ömür | boy,sonBoy,sürtünme,yükselme | uzama,ısı,tohum
uniform float uTime; uniform mat4 uFrame; varying vec2 vP; varying vec4 vLook; varying vec3 vWorld;
void main() {
  float age = uTime - aBirth.w, k = age / aMove.w; if (age < 0. || k >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec3 p = aBirth.xyz + aMove.xyz * (1. - exp(-aShape.z * age)) / aShape.z; p.y += aShape.w * age;
  float size = mix(aShape.x, aShape.y, 1. - exp(-3.5 * k)) * smoothstep(-.06, .1, k); vec4 w = uFrame * vec4(p, 1.);
  vP = position.xy * ${MARGIN}; vec4 mv = viewMatrix * w; mv.xy += position.xy * ${MARGIN} * size * vec2(aLook.x, 1.); vWorld = w.xyz;
  vLook = vec4(k, aLook.y, aLook.z, smoothstep(size * .8, size * 1.6 + 1.5, -mv.z)); gl_Position = projectionMatrix * mv;
}`;

/** Lob: yakın hücre merkezlerinin yumuşak ortalaması; yönü küçük kürenin normali sayılır, komşu loblar kırılmadan kaynaşır. */
const frag = (kind: BillowKind): string => /* glsl */ `
uniform float uTime, uDay; uniform vec3 uSunView, uFlashTint; uniform vec4 uFlash; varying vec2 vP; varying vec4 vLook; varying vec3 vWorld; ${NOISE2}${RAMP[kind][0]}
vec3 lobe(vec2 p) {
  vec2 i = floor(p), f = fract(p), near = vec2(0.); float all = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), d = g + .15 + .7 * hash22(i + g) - f; float w = exp(-11. * dot(d, d)); near += d * w; all += w; }
  return vec3(near / max(all, 1e-5), sqrt(max(0., -log(max(all, 1e-5)) / 11.)));
}
void main() {
  float k = vLook.x, seed = vLook.z, r = length(vP); if (r > ${MARGIN}) discard;
  float turn = (fract(seed * .37) - .5) * 2.2 * k + seed; mat2 R = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)); vec2 q = R * vP * (1. - .25 * k) + seed;
  q += (vec2(noise2(q * 1.4 + uTime * .2), noise2(q * 1.4 + 9.)) - .5) * .55; vec3 big = lobe(q * 1.7), small = lobe(q * 4.1 + big.xy * .3); float hair = noise2(q * vec2(3., 13.));
  float f = 1. - r + (.55 - big.z) * .42 + (.5 - small.z) * .22, gone = smoothstep(.3, 1., k); f -= gone * (.15 + 1.1 * noise2(q * vec2(1.6, 3.4) - uTime * .3) + .5 * hair);
  ${COVER[kind]}
  vec2 bump = -(big.xy * .95 + small.xy * .5) * R; vec3 n = normalize(vec3(vP * .75 + bump, .35 + sqrt(max(0., 1. - r * r)) * .7));
  float lit = clamp(dot(n, normalize(uSunView * vec3(1., 1., .35))) * .62 + .46 + .16 * n.y, 0., 1.), hollow = smoothstep(.45, .85, big.z) * .5 + smoothstep(.4, .8, small.z) * .3, back = pow(max(-uSunView.z, 0.), 2.) * smoothstep(.4, .02, f);
  float t = (.16 + 1.02 * smoothstep(.12, .95, lit) - .24 * hollow + .24 * (hair - .5) + .45 * back) * vLook.y; vec3 c = ${RAMP[kind][1]};
  vec3 toFlash = uFlash.xyz - vWorld; c += uFlashTint * uFlash.w * (.12 + .88 * clamp(dot(n, normalize((viewMatrix * vec4(toFlash, 0.)).xyz)), 0., 1.)) / (1. + dot(toFlash, toFlash) * .12);
  a *= .94; gl_FragColor = vec4(c * a, a);
  #include <colorspace_fragment>
}`;

const enum L { birth, move, shape, look }
const quad = (): THREE.BufferGeometry => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };

export class Billows implements Part {
  readonly object: THREE.Mesh;
  /** Bütün topakları taşıyan çerçeve */
  readonly frame = new THREE.Matrix4();
  /** İçeriden aydınlatan ışık: yer ve güç */
  readonly flash = new THREE.Vector4();
  readonly tint = new THREE.Color('#ff9a4a');
  private time = 0;
  private readonly lanes: Lanes;
  private readonly sunDir = new THREE.Vector3(0, 1, 0);
  private readonly material: THREE.ShaderMaterial;

  constructor(capacity: number, kind: BillowKind) {
    this.lanes = new Lanes(quad(), ['aBirth', 'aMove', 'aShape', 'aLook'], capacity);
    this.material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag(kind), transparent: true, premultipliedAlpha: true, uniforms: { uTime: { value: 0 }, uDay: { value: 1 }, uFrame: { value: this.frame }, uFlash: { value: this.flash }, uFlashTint: { value: this.tint }, uSunView: { value: new THREE.Vector3(0, 1, 0) } } });
    this.object = new THREE.Mesh(this.lanes.geometry, this.material); this.object.frustumCulled = false; this.object.renderOrder = 14;
    this.object.onBeforeRender = (_r, _s, camera) => { this.material.uniforms.uSunView!.value.copy(this.sunDir).transformDirection(camera.matrixWorldInverse); };
  }
  add(s: BillowSpec): void {
    this.lanes.span.add(this.time + s.delay, s.life);
    const l = this.lanes, i = l.next(); l.put(L.birth, i, s.x, s.y, s.z, this.time + s.delay); l.put(L.move, i, s.vx, s.vy, s.vz, s.life); l.put(L.shape, i, s.size, s.endSize, s.drag, s.rise); l.put(L.look, i, s.stretch, s.heat, ((s.x * 3.7 + s.z * 5.3 + s.y * 7.1 + s.vx * 1.9) % 40) + 40, 0);
  }
  light(a: Air): void { this.sunDir.copy(a.sunDir); this.material.uniforms.uDay!.value = THREE.MathUtils.clamp((a.sky.r + a.sky.g + a.sky.b) * 0.6, 0.16, 1.05); }
  update(dt: number): void { this.time += dt; this.object.visible = this.lanes.span.active(this.time); this.material.uniforms.uTime!.value = this.time; this.lanes.flush(); }
  clear(): void { this.time = this.flash.w = 0; this.frame.identity(); this.lanes.clear(); }
  dispose(): void { this.object.removeFromParent(); this.lanes.geometry.dispose(); this.material.dispose(); }
}
