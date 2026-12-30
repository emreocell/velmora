/** Havada kalan fırça darbeleri: kılıç kesiği, rüzgâr çizgisi, ok izi, sarmal. Hepsi tek çizim çağrısı. */
import * as THREE from 'three';
import { Lanes, stripGeometry, template, type Part } from './lanes';
import { NOISE2 } from './particles/glsl';

export interface StrokeSpec {
  center: THREE.Vector3;
  /** Yayın düzlemi. sweep 0 ise düz çizgi: x yönünde r0 kadar gider, y yönünde r1 kadar kamburlaşır. */ x: THREE.Vector3; y: THREE.Vector3;
  r0: number; r1: number; from: number; sweep: number;
  /** Düzlemin dikine yükselme (sarmal) */ rise: number;
  width: number; delay: number;
  /** Çizilme, asılı kalma, silinme süreleri */ draw: number; hold: number; fade: number;
  spin: number;
  ink: THREE.Color; edge: THREE.Color;
  /** 0 boya, 1 ışık */ glow: number;
  /** 0 kameraya dönük, 1 düzlemine yatık hilal */ flat: number;
}

export const strokeSpec = (o: Partial<StrokeSpec>): StrokeSpec => template({
  center: new THREE.Vector3(), x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), r0: 1, r1: 1, from: 0, sweep: 0, rise: 0, width: 0.1, delay: 0, draw: 0.1, hold: 0, fade: 0.2, spin: 0,
  ink: new THREE.Color('#ffe2a3'), edge: new THREE.Color('#fff3c9'), glow: 0, flat: 0, ...o,
});

const VERT = /* glsl */ `
attribute vec4 aCenter, aX, aY, aSpan, aTime, aInk, aEdge; // merkez+doğum | x+r0 | y+r1 | baş,açı,yükselme,en | çiz,kal,sil,dönüş | renk+ışıma | renk+yatıklık
uniform float uTime, uHeight; uniform vec3 uShift;
varying vec4 vInk, vEdge; varying vec4 vRun; varying float vLive;
vec3 at(float s, float age) {
  vec3 X = aX.xyz, Y = aY.xyz;
  if (aSpan.y == 0.) return aCenter.xyz + X * aX.w * s + Y * aY.w * 4. * s * (1. - s);
  float a = aSpan.x + aSpan.y * s + aTime.w * age, r = mix(aX.w, aY.w, s);
  return aCenter.xyz + (X * cos(a) + Y * sin(a)) * r + cross(X, Y) * aSpan.z * s;
}
void main() {
  float age = uTime - aCenter.w, ends = aTime.x + aTime.y + aTime.z;
  if (age < 0. || age >= ends) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float head = clamp(age / aTime.x, 0., 1.), gone = clamp((age - aTime.x - aTime.y) / aTime.z, 0., 1.);
  head = 1. - (1. - head) * (1. - head); float tail = gone * gone * .82, u = position.x, s = mix(tail, head, u);
  vec3 p = at(s, age) + uShift, t = at(min(s + .01, 1.01), age) - at(s - .01, age); t /= max(length(t), 1e-5);
  vec3 toEye = normalize(cameraPosition - p), bill = cross(t, toEye); bill /= max(length(bill), .05);
  vec3 leaf = aSpan.y == 0. ? aY.xyz : normalize(cross(cross(aX.xyz, aY.xyz), t)) * -sign(aSpan.y); // dışa bakan
  float body = pow(clamp(sin(3.14159 * pow(u, 1.35)), 0., 1.), .7), w = aSpan.w * body * (1. - gone * .55);
  float pixel = -(viewMatrix * vec4(p, 1.)).z * 2. / (projectionMatrix[1][1] * uHeight), drawn = max(w, pixel * 1.4 * step(.001, body));
  vec3 side = normalize(mix(bill, leaf, aEdge.w)); p += side * drawn * mix(position.y * .5, position.y * .5 - .5, aEdge.w);
  float len = aSpan.y == 0. ? aX.w : abs(aSpan.y) * max(aX.w, aY.w);
  vRun = vec4(s * len / max(aSpan.w, len * .02), position.y, u, fract(dot(aCenter.xyz, vec3(3.7, 5.3, 7.1)) + aSpan.x * 1.7) * 50.);
  vInk = aInk; vEdge = aEdge; vLive = (1. - gone) * min(1., w / max(drawn, 1e-5));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;

const FRAG = /* glsl */ `
varying vec4 vInk, vEdge; varying vec4 vRun; varying float vLive;
${NOISE2}
void main() {
  float v = clamp(vRun.y, -1., 1.), seed = vRun.w, rim = mix(1. - abs(v), .5 - .5 * v, vEdge.w); // yatık hilalde keskin kenar dışta
  float hair = noise2(vec2(vRun.x * .55 + seed, v * 9. + seed)) * .65 + noise2(vec2(vRun.x * 1.7, v * 21. + seed * 3.)) * .35;
  float dry = mix(.12, .62, pow(1. - vRun.z, 1.4)) + (1. - vLive) * .45; // fırça kuyrukta kurur
  float cover = smoothstep(dry, dry + .22, hair + .3 * (1. - abs(v))) * smoothstep(0., .12, 1. - abs(v)) * min(1., vLive * 1.6);
  float hot = smoothstep(.42, .06, abs(rim - mix(1., .16, vEdge.w)) + (hair - .5) * .3) * smoothstep(.05, .6, vRun.z);
  vec3 c = mix(vInk.rgb * (.72 + .5 * hair), vEdge.rgb, hot);
  gl_FragColor = vec4(c * cover, cover * (1. - vInk.w));
  #include <colorspace_fragment>
}`;

const enum L { center, x, y, span, time, ink, edge }

export class Strokes implements Part {
  readonly object: THREE.Mesh;
  /** Bütün çizgileri birlikte kaydırır */
  readonly shift = new THREE.Vector3();
  private time = 0;
  private readonly lanes: Lanes;
  private readonly material: THREE.ShaderMaterial;

  constructor(capacity: number, segments = 40) {
    this.lanes = new Lanes(stripGeometry(segments), ['aCenter', 'aX', 'aY', 'aSpan', 'aTime', 'aInk', 'aEdge'], capacity);
    this.material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: { value: 0 }, uHeight: { value: 720 }, uShift: { value: this.shift } } });
    this.object = new THREE.Mesh(this.lanes.geometry, this.material); this.object.frustumCulled = false; this.object.renderOrder = 17;
    (this.object as THREE.Mesh).onBeforeRender = (r) => { this.material.uniforms.uHeight!.value = r.getRenderTarget()?.height ?? r.domElement.height; };
  }

  add(s: StrokeSpec): void {
    this.lanes.span.add(this.time + s.delay, s.draw + s.hold + s.fade);
    const l = this.lanes, i = l.next();
    l.put(L.center, i, s.center.x, s.center.y, s.center.z, this.time + s.delay); l.put(L.x, i, s.x.x, s.x.y, s.x.z, s.r0); l.put(L.y, i, s.y.x, s.y.y, s.y.z, s.r1);
    l.put(L.span, i, s.from, s.sweep, s.rise, s.width); l.put(L.time, i, s.draw, s.hold, s.fade, s.spin);
    l.put(L.ink, i, s.ink.r, s.ink.g, s.ink.b, s.glow); l.put(L.edge, i, s.edge.r, s.edge.g, s.edge.b, s.flat);
  }

  update(dt: number): void { this.time += dt; this.object.visible = this.lanes.span.active(this.time); this.material.uniforms.uTime!.value = this.time; this.lanes.flush(); }
  clear(): void { this.time = 0; this.shift.set(0, 0, 0); this.lanes.clear(); }
  dispose(): void { this.object.removeFromParent(); this.lanes.geometry.dispose(); this.material.dispose(); }
}
