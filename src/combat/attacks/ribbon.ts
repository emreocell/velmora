/** Işıklı fırça kuşağı: ak öz, altın gövde, turuncu kıllar ve bir yanında kırık mürekkep kenarı. Hepsi tek çizim çağrısı. */
import * as THREE from 'three';
import { Lanes, stripGeometry, template, type Part } from '../../fx/lanes';
import { NOISE2 } from '../../fx/particles/glsl';
import type { Act } from '../act';
import { HEAT, dye, toneOf, toneUniforms } from './palette';

export interface RibbonSpec {
  center: THREE.Vector3;
  /** Yayın düzlemi; sweep 0 ise x yönünde r0 boyunca gider, y yönünde r1 kadar kamburlaşır */ x: THREE.Vector3; y: THREE.Vector3;
  r0: number; r1: number; from: number; sweep: number;
  /** Düzlemin dikine yükselme */ rise: number;
  width: number; delay: number; draw: number; hold: number; fade: number;
  /** Dönüş, rad/sn */ spin: number;
  /** 0 turuncu kıl, 1 ak sıcak */ heat: number;
  /** Kenardaki mürekkebin payı */ ink: number;
  /** 0 kameraya dönük, 1 düzlemine yatık */ flat: number;
  /** En geniş yer: 0 kuyruk, 1 uç */ belly: number;
}
export const ribbonSpec = (o: Partial<RibbonSpec>): RibbonSpec => template({
  center: new THREE.Vector3(), x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 0, 1), r0: 1, r1: 1, from: 0, sweep: 0, rise: 0, width: 0.3, delay: 0,
  draw: 0.2, hold: 0.1, fade: 0.3, spin: 0, heat: 0.6, ink: 0.6, flat: 0, belly: 0.6, ...o,
});

const VERT = /* glsl */ `
attribute vec4 aCenter, aX, aY, aSpan, aTime, aLook; // merkez+doğum | x+r0 | y+r1 | baş,açı,yükselme,en | çiz,kal,sil,dönüş | ısı,mürekkep,yatıklık,göbek
uniform float uTime, uHeight; uniform vec3 uShift;
varying vec4 vRun; varying vec3 vLook;
vec3 at(float s, float age) {
  vec3 X = aX.xyz, Y = aY.xyz;
  if (aSpan.y == 0.) return aCenter.xyz + X * aX.w * s + Y * aY.w * 4. * s * (1. - s);
  float a = aSpan.x + aSpan.y * s + aTime.w * age;
  return aCenter.xyz + (X * cos(a) + Y * sin(a)) * mix(aX.w, aY.w, s) + cross(X, Y) * aSpan.z * s;
}
void main() {
  float age = uTime - aCenter.w;
  if (age < 0. || age >= aTime.x + aTime.y + aTime.z) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float head = clamp(age / aTime.x, 0., 1.), gone = clamp((age - aTime.x - aTime.y) / aTime.z, 0., 1.);
  head = 1. - (1. - head) * (1. - head); float u = position.x, s = mix(gone * gone * .7, head, u);
  vec3 p = at(s, age) + uShift, t = at(s + .01, age) - at(s - .01, age); t /= max(length(t), 1e-5);
  vec3 toEye = normalize(cameraPosition - p), bill = cross(t, toEye); bill /= max(length(bill), .12);
  vec3 leaf = aSpan.y == 0. ? aY.xyz : normalize(cross(cross(aX.xyz, aY.xyz), t)) * -sign(aSpan.y);
  float side = clamp(dot(bill, leaf) * 5., -1., 1.); vec3 facing = bill * side + leaf * (1. - abs(side)); // mürekkep dış kenarda kalır; yan döndüğü yerde kuşak burulur, kesilmez
  float belly = aLook.w, body = u < belly ? pow(u / belly, 1.25) : 1. - .72 * pow((u - belly) / (1. - belly), 1.6); // uç küt kalır, onu kıllar parçalar
  float w = aSpan.w * max(body, 0.) * (1. - gone * .45), pixel = -(viewMatrix * vec4(p, 1.)).z * 2. / (projectionMatrix[1][1] * uHeight), drawn = max(w, pixel * 1.3 * step(.001, body));
  p += normalize(mix(facing, leaf, aLook.z)) * drawn * position.y * .5;
  float len = aSpan.y == 0. ? aX.w : abs(aSpan.y) * max(aX.w, aY.w);
  vRun = vec4(s * len / max(aSpan.w, .3), position.y, u, fract(dot(aCenter.xyz, vec3(3.7, 5.3, 7.1)) + aSpan.x * 1.7 + aX.w) * 50.);
  vLook = vec3(aLook.xy, (1. - gone) * min(1., w / max(drawn, 1e-5)));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;

const FRAG = /* glsl */ `
varying vec4 vRun; varying vec3 vLook;
${NOISE2}${HEAT}
void main() {
  float v = vRun.y, u = clamp(vRun.z, 0., 1.), seed = vRun.w, live = vLook.z, in01 = .5 - .5 * v; // 1 iç kenar, 0 dış kenar
  float grain = fwidth(v), coarse = noise2(vec2(vRun.x * .32 + seed, v * 3.5 + seed * 1.3)), hair = mix(noise2(vec2(vRun.x * .5 + seed, v * 11. + seed)), .55, smoothstep(.07, .2, grain)), fine = mix(noise2(vec2(vRun.x * 1.3 - seed, v * 27. + seed * 2.)), .55, smoothstep(.03, .08, grain)); // pikselden ince kıl titrer, ortalamaya iner
  float slim = smoothstep(.25, .9, grain), bristle = mix(coarse * .3 + hair * .4 + fine * .3, .58, slim), edge = mix(1. - abs(v), .75, slim); // birkaç piksellik çizgi kıllara değil düz ışığa döner
  float dry = .33 + .44 * pow(1. - u, 1.4) + smoothstep(.62, 1., u) * .52 + (1. - live) * .6 - .14 * clamp(vLook.x - 1., 0., 1.); // kuyrukta, uçta ve sönerken kıllar ayrılır
  float mass = bristle + edge * .46, soft = clamp(fwidth(mass) * 1.6, .09, .4); // parlak kıl koyu zeminde basamaklanmasın
  float cover = smoothstep(dry - soft * .3, dry + soft, mass) * smoothstep(0., max(.06, grain * 2.), edge) * smoothstep(0., .25, live) * smoothstep(1., .955, u + (hair - .5) * .09); // uç düz kesilmez, tel tel biter
  float hot = smoothstep(.62, 0., abs(in01 - .68) * 2.) * (.22 + .72 * vLook.x) + (bristle - .5) * mix(1.9, 1.1, clamp(vLook.x - 1., 0., 1.)) + .1 + smoothstep(.2, .9, u) * .08 - (1. - live) * .5;
  vec3 c = heat(clamp(hot, 0., 1.));
  float ink = smoothstep(.42, .24, in01 + (bristle - .5) * .9) * min(vLook.y * 1.4, 1.) * smoothstep(.02, .3, u) * smoothstep(.3, .42, coarse + .2 * vLook.y);
  c = mix(c, uInk, clamp(ink, 0., 1.));
  gl_FragColor = vec4(c * cover, cover * mix(.86, 1., ink));
  #include <colorspace_fragment>
}`;

const enum L { center, x, y, span, time, look }
const SEGMENTS = 128;
/** Bırakılan yüklemenin kuşakları bu kat hızla söner ki vuruşun önünü kapatmasın */
const RUSH = 7;

export class Ribbons implements Part {
  readonly object: THREE.Mesh;
  /** Bütün kuşakları birlikte taşır: yükleme oyuncuyla yürür */
  readonly shift = new THREE.Vector3();
  private time = 0;
  private kept = false;
  private fresh = false;
  private readonly lanes: Lanes;
  readonly material: THREE.ShaderMaterial;

  constructor(capacity: number) {
    this.lanes = new Lanes(stripGeometry(SEGMENTS), ['aCenter', 'aX', 'aY', 'aSpan', 'aTime', 'aLook'], capacity);
    this.material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: { value: 0 }, uHeight: { value: 720 }, uShift: { value: this.shift }, ...toneUniforms() } });
    this.object = new THREE.Mesh(this.lanes.geometry, this.material); this.object.frustumCulled = false; this.object.renderOrder = 18;
    this.object.onBeforeRender = (r) => { this.material.uniforms.uHeight!.value = r.getRenderTarget()?.height ?? r.domElement.height; };
  }

  add(s: RibbonSpec): void {
    const l = this.lanes, i = l.next();
    l.put(L.center, i, s.center.x, s.center.y, s.center.z, this.time + s.delay); l.put(L.x, i, s.x.x, s.x.y, s.x.z, s.r0); l.put(L.y, i, s.y.x, s.y.y, s.y.z, s.r1);
    l.put(L.span, i, s.from, s.sweep, s.rise, s.width); l.put(L.time, i, s.draw, s.hold, s.fade, s.spin); l.put(L.look, i, s.heat, s.ink, s.flat, s.belly);
  }

  /** Canlı tutulan kuşak: bir kez çağrıldıktan sonra her kare çağrılmazsa (bırakış, iptal) boya hızla silinir. */
  keep(): void { this.kept = this.fresh = true; }
  update(dt: number): void { this.time += dt * (this.kept && !this.fresh ? RUSH : 1); this.fresh = false; this.material.uniforms.uTime!.value = this.time; this.lanes.flush(); }
  clear(): void { this.time = 0; this.kept = this.fresh = false; this.shift.set(0, 0, 0); this.lanes.clear(); }
  dispose(): void { this.object.removeFromParent(); this.lanes.geometry.dispose(); this.material.dispose(); }
}

const CAPACITY = 96;
export const ribbons = (a: Act): Ribbons => { const r = a.take('ribbons', () => new Ribbons(CAPACITY)); dye(r.material.uniforms, toneOf(a)); return r; };
