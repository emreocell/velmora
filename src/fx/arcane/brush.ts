/** Kalın kaligrafi vuruşu: Bezier boyunca akar, ucu tel tel ayrılır, sıcak çekirdek ile mürekkep kenar arasında üç ton taşır. */
import * as THREE from 'three';
import { Lanes, stripGeometry, template, type Air, type Part } from '../lanes';
import { NOISE2 } from '../particles/glsl';
import { FIRE_RAMP, ICE_RAMP, SMOKE_RAMP, STEAM_RAMP, STORM_RAMP } from './leaf-paint';

export interface BrushSpec {
  a: THREE.Vector3; b: THREE.Vector3; c: THREE.Vector3; d: THREE.Vector3;
  width: number; delay: number;
  /** Çizilme, kalma, silinme */ draw: number; hold: number; fade: number;
  heat: number;
  /** Uçta lif lif ayrılma, 0..1 */ fray: number;
  /** Ömrü boyunca yükselme, m */ lift: number;
}
export const brushSpec = (o: Partial<BrushSpec>): BrushSpec => template({
  a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), d: new THREE.Vector3(), width: 0.4, delay: 0, draw: 0.18, hold: 0.05, fade: 0.35, heat: 1, fray: 0.7, lift: 0, ...o,
});

const u = new THREE.Vector3();
/** Vuruşu merkez çevresinde yay yapar (en çok yarım tur güzel durur); r0'dan r1'e açılır, `rise` kadar yükselir. */
export const bow = (s: BrushSpec, center: THREE.Vector3, x: THREE.Vector3, y: THREE.Vector3, r0: number, r1: number, from: number, sweep: number, rise = 0): BrushSpec => {
  const k = (4 / 3) * Math.tan(sweep / 4), up = u.crossVectors(x, y).multiplyScalar(-Math.sign(x.x * y.z - x.z * y.x) || 1), put = (out: THREE.Vector3, r: number, angle: number, tan: number, h: number): void => {
    const c = Math.cos(angle), n = Math.sin(angle); out.copy(center).addScaledVector(x, (c - n * tan) * r).addScaledVector(y, (n + c * tan) * r).addScaledVector(up, h);
  };
  put(s.a, r0, from, 0, 0); put(s.b, r0 + (r1 - r0) / 3, from, k, rise / 3); put(s.c, r0 + ((r1 - r0) * 2) / 3, from + sweep, -k, (rise * 2) / 3); put(s.d, r1, from + sweep, 0, rise); return s;
};

const VERT = /* glsl */ `
attribute vec4 aA, aB, aC, aD, aTime; // nokta+doğum | +en | +ısı | +saçak | çiz,kal,sil,yüksel
uniform float uTime, uHeight, uStout; uniform mat4 uFrame; varying vec4 vRun; varying vec4 vInk;
vec3 at(float s) { float r = 1. - s; return aA.xyz * r * r * r + aB.xyz * 3. * r * r * s + aC.xyz * 3. * r * s * s + aD.xyz * s * s * s; }
void main() {
  float age = uTime - aA.w, k = age / (aTime.x + aTime.y + aTime.z);
  if (age < 0. || k >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float head = clamp(age / aTime.x, 0., 1.), gone = clamp((age - aTime.x - aTime.y) / aTime.z, 0., 1.); head = 1. - (1. - head) * (1. - head);
  float x = position.x, s = mix(gone * gone * .7, head, x), seed = fract(dot(aA.xyz, vec3(3.7, 5.3, 7.1)) + aB.w) * 50.;
  vec3 p = (uFrame * vec4(at(s), 1.)).xyz, t = mat3(uFrame) * (at(min(s + .01, 1.01)) - at(s - .01)); t /= max(length(t), 1e-5); p.y += aTime.w * k * k;
  vec3 toEye = normalize(cameraPosition - p), side = cross(t, toEye); side /= max(length(side), .25);
  float len = distance(aA.xyz, aB.xyz) + distance(aB.xyz, aC.xyz) + distance(aC.xyz, aD.xyz), body = pow(x + .01, .9) * pow(1.01 - x, .7) * 2.1, w = min(aB.w * (1. - gone * .45), (head - gone * .7) * len * uStout) * body, // kısa parça şişmesin
     pixel = -(viewMatrix * vec4(p, 1.)).z * 2. / (projectionMatrix[1][1] * uHeight), drawn = max(w, pixel * 1.5);
  p += side * drawn * .5 * position.y;
  vRun = vec4(x, position.y, s * len / aB.w, seed); vInk = vec4(aC.w, aD.w, gone, min(1., w / drawn) * smoothstep(1., 4.5, distance(p, cameraPosition))); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;

/** Boya, akış hızı ve örtü */
const INK = { fire: { ramp: FIRE_RAMP, tone: 'fireRamp', flow: '3.', alpha: '.85' }, ice: { ramp: ICE_RAMP, tone: 'iceRamp', flow: '.6', alpha: '.92' }, smoke: { ramp: SMOKE_RAMP, tone: 'smokeRamp', flow: '.8', alpha: '1.' }, steam: { ramp: STEAM_RAMP, tone: 'uDay * steamRamp', flow: '.7', alpha: '1.' }, storm: { ramp: STORM_RAMP, tone: 'stormRamp', flow: '1.4', alpha: '1.' } } as const;
/** Bulut gibi duranların örtüsü ve tonu: kenarı yumuşak, sırtı ışık alır */
const SOFT: Partial<Record<keyof typeof INK, string>> = {
  smoke: 'a *= .85 * (1. - gone) * smoothstep(0., .75, f) * smoothstep(0., .25, x); t = .1 + .5 * lock * hair + .3 * ridge * ridge;',
  steam: 'a *= .9 * (1. - gone * gone) * smoothstep(0., .85, f) * smoothstep(0., .2, x); t = (.1 + .75 * lock * lock + .16 * (hair - .4) + .62 * smoothstep(.75, .0, abs(v + .3 + (warp - .5) * .7))) * vInk.x;',
  storm: 'a *= .92 * (1. - gone * gone) * smoothstep(0., .5, f) * smoothstep(0., .2, x); t = (.06 + .5 * lock * lock + .3 * (hair - .4) + .5 * ridge * ridge) * vInk.x;',
};
export type InkKind = keyof typeof INK;

/** Işık sırtı `v` -0.3 çizgisindedir: vuruşun bir yanı keskin ve ak, öteki yanı kuru ve koyu. */
const frag = (kind: InkKind): string => /* glsl */ `
uniform float uTime, uDay; varying vec4 vRun; varying vec4 vInk; ${NOISE2}${INK[kind].ramp}
void main() {
  float x = vRun.x, v = vRun.y, run = vRun.z, seed = vRun.w, gone = vInk.z, flow = uTime * ${INK[kind].flow};
  float warp = noise2(vec2(run * .8 - flow + seed, v * 1.6 + seed)), y = v + (warp - .5) * .55, lock = noise2(vec2(run * .28 - flow * .3 + seed, y * 4.5 + seed)), hair = noise2(vec2(run * .5 - flow * .5, y * 15. + seed * 3.));
  float dry = vInk.y * (.95 * smoothstep(.7, 0., x) + .8 * smoothstep(.72, 1., x)) + gone * 1.1, f = (1. - abs(v)) * 1.2 + (warp - .5) * .5 + (lock * .55 + hair * .45 - .5) * (.7 + 2.2 * dry) - dry * .5;
  float a = smoothstep(.04, .04 + max(fwidth(f) * 2., .08), f) * vInk.w; if (a < .01) discard;
  float ridge = smoothstep(.42, .02, abs(v + .34 + (hair - .5) * .5 + (warp - .5) * .3)) * smoothstep(.1, .7, x) * (.55 + .6 * lock), t = .16 + .4 * lock * lock + .66 * ridge + .22 * (hair - .4); ${kind === 'ice' ? 't = t * .9 + .30 * smoothstep(.75, .2, abs(v + .15)); ' : ''}t = t * vInk.x * (1. - .45 * gone) * (.2 + .8 * smoothstep(.02, .26, f));
  ${SOFT[kind] ?? ''} vec3 c = ${INK[kind].tone}(min(t, 1.15)); gl_FragColor = vec4(c * a, a * ${INK[kind].alpha});
  #include <colorspace_fragment>
}`;

const enum L { a, b, c, d, time }
const SLIM = 0.11;

export class Brush implements Part {
  readonly object: THREE.Mesh;
  /** Bütün vuruşları taşıyan çerçeve */
  readonly frame = new THREE.Matrix4();
  /** Enin boya oranının üst sınırı: gövde ören vuruşlar kalın ister */
  stout = SLIM;
  private time = 0;
  private readonly lanes: Lanes;
  private readonly material: THREE.ShaderMaterial;

  constructor(capacity: number, kind: InkKind) {
    this.lanes = new Lanes(stripGeometry(36), ['aA', 'aB', 'aC', 'aD', 'aTime'], capacity);
    this.material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag(kind), transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: { value: 0 }, uDay: { value: 1 }, uHeight: { value: 720 }, uStout: { value: SLIM }, uFrame: { value: this.frame } } });
    this.object = new THREE.Mesh(this.lanes.geometry, this.material); this.object.frustumCulled = false; this.object.renderOrder = 18;
    (this.object as THREE.Mesh).onBeforeRender = (r) => { this.material.uniforms.uHeight!.value = r.getRenderTarget()?.height ?? r.domElement.height; };
  }
  add(s: BrushSpec): void {
    this.lanes.span.add(this.time + s.delay, s.draw + s.hold + s.fade);
    const l = this.lanes, i = l.next();
    l.put(L.a, i, s.a.x, s.a.y, s.a.z, this.time + s.delay); l.put(L.b, i, s.b.x, s.b.y, s.b.z, s.width); l.put(L.c, i, s.c.x, s.c.y, s.c.z, s.heat); l.put(L.d, i, s.d.x, s.d.y, s.d.z, s.fray); l.put(L.time, i, s.draw, s.hold, s.fade, s.lift);
  }
  light(a: Air): void { this.material.uniforms.uDay!.value = THREE.MathUtils.clamp((a.sky.r + a.sky.g + a.sky.b) * 0.43, 0.4, 1.05); }
  update(dt: number): void { this.time += dt; this.object.visible = this.lanes.span.active(this.time); const u = this.material.uniforms; u.uTime!.value = this.time; u.uStout!.value = this.stout; this.lanes.flush(); }
  clear(): void { this.time = 0; this.stout = SLIM; this.frame.identity(); this.lanes.clear(); }
  dispose(): void { this.object.removeFromParent(); this.lanes.geometry.dispose(); this.material.dispose(); }
}
