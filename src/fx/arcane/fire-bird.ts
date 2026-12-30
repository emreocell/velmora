/** Alev kuşu: gagalı baş, tüy tüy iki kanat, uzun kuyruk. Omurgası verilen yolu izler; yol kıvrılınca gövde ve tüyler de kıvrılır. */
import * as THREE from 'three';
import type { Part } from '../lanes';
import { NOISE2 } from '../particles/glsl';
import { headGeometry, plumage } from './fire-bird-shape';
import { FIRE_LEAF, FIRE_RAMP } from './leaf-paint';

/** Omurga düğümleri ve aralarındaki yol; birim: kanat boyu */
const JOINTS = 22;
const JOINT_GAP = 0.13;
const BANK = 1.7;
const LEVEL = 0.22;
const SPAN = JOINTS.toFixed(0), GAP = JOINT_GAP.toFixed(3);

const SPINE = /* glsl */ `
uniform vec3 uSpine[${SPAN}], uRight[${SPAN}]; uniform float uSize;
void joint(float z, out vec3 p, out vec3 r, out vec3 back) {
  float k = clamp(z / ${GAP}, 0., float(${SPAN}) - 1.01), f = fract(k); int i = int(k), h = max(i - 1, 0), j = min(i + 2, ${SPAN} - 1); vec3 a = uSpine[i], b = uSpine[i + 1], ta = (b - uSpine[h]) * (i == 0 ? 1. : .5), tb = (uSpine[j] - a) * .5;
  float g = 1. - f; p = a * (1. + 2. * f) * g * g + b * f * f * (3. - 2. * f) + ta * f * g * g - tb * f * f * g; back = mix(ta, tb, f); back = length(back) > 1e-4 ? normalize(back) : vec3(0., 0., 1.);
  p += back * min(z, 0.) * uSize; r = normalize(mix(uRight[i], uRight[i + 1], f)); r = normalize(r - back * dot(r, back));
}`;

const FEATHER_VERT = /* glsl */ `
attribute vec4 aSeat, aForm, aMove; // yarıçap,açı,geri,- | boy,en,açılma,eğim | uç kıvrımı,kanatlık,ısı,tohum
uniform float uTime, uSpread, uFlap, uBeat, uGone; varying vec4 vRun; varying vec4 vLeaf; varying vec3 vWorld, vNormal; ${SPINE}
const int STEPS = 8;
vec2 reach(float s) {
  float open = mix(.3, 1., uSpread); vec2 q = vec2(aSeat.x * mix(1., open, aMove.y), aSeat.z); float x, a;
  for (int i = 0; i < STEPS; i++) { x = s * (float(i) + .5) / float(STEPS); a = aForm.z * mix(1., open, aMove.y) + aForm.w * x + aMove.x * x * x * x + .16 * x * sin(x * 5. - uTime * 9. + aMove.w); q += vec2(sin(a), cos(a)) * aForm.x * s / float(STEPS); }
  return q;
}
vec3 wing(vec2 q, out vec3 p0, out vec3 lift) {
  vec3 r, back; joint(q.y, p0, r, back); vec3 up = cross(back, r); float hand = cos(aSeat.y) < 0. ? -1. : 1.;
  float th = aSeat.y + hand * aMove.y * (.32 + uBeat * sin(uFlap - q.x * 1.5 - q.y * .8)) + .05 * sin(q.y * 7. - uTime * 6. + aMove.w); lift = up * cos(th) - r * sin(th); return p0 + (r * cos(th) + up * sin(th)) * q.x * uSize;
}
void main() {
  float s = position.x, v = position.y; vec3 o, lift, l2; vec3 p = wing(reach(s), o, lift), t = wing(reach(s + .02), o, l2) - wing(reach(max(s - .02, 0.)), o, l2); t = length(t) > 1e-5 ? normalize(t) : vec3(0., 1., 0.);
  vec3 eye = normalize(cameraPosition - p), flatSide = cross(t, lift), faced = cross(t, eye); if (dot(faced, flatSide) < 0.) faced = -faced; vec3 side = normalize(mix(flatSide, faced, .45) + 1e-4);
  float w = aForm.y * uSize * pow(s + .02, .55) * pow(1. - s, .8) * 1.9; p += side * v * w * .5 + lift * (v * v - .3) * w * -.12;
  vNormal = lift; vWorld = p; vRun = vec4(s, v, clamp(uGone * 1.7 - fract(aMove.w * 7.7) * .7, 0., 1.), aMove.w); vLeaf = vec4(aForm.x / aForm.y, aMove.z, 1., 1.); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;

const HEAD_VERT = /* glsl */ `
varying vec3 vSpot, vWorld, vNormal; ${SPINE}
void main() { vec3 p, r, back; joint(position.z, p, r, back); vec3 up = cross(back, r); p += (r * position.x + up * position.y) * uSize; vSpot = position; vWorld = p; vNormal = r * normal.x + up * normal.y + back * normal.z; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;

/** Göz ak bir yarık, çevresi mürekkep; gaga altın; ense tüylere karışır. */
const HEAD_FRAG = /* glsl */ `
uniform float uTime, uGone; varying vec3 vSpot, vWorld, vNormal; ${NOISE2}${FIRE_RAMP}
void main() {
  vec3 n = normalize(vNormal), eye = normalize(cameraPosition - vWorld), q = vSpot; float rim = 1. - abs(dot(n, eye)), beak = smoothstep(-.01, -.05, q.z), ring = atan(q.y, abs(q.x));
  float hair = noise2(vec2(ring * 9., q.z * 16. - uTime * 5.)), lock = noise2(vec2(ring * 3., q.z * 9. - uTime * 3.)), gone = smoothstep(0., .3, uGone * 1.4 - noise2(q.zy * 40.));
  if (gone > .5 || q.z > .15 + .08 * hair) discard;
  float t = .62 + .5 * lock * (1. - beak) + .4 * (hair - .5) * (1. - beak) + beak * (.18 + .3 * smoothstep(-.01, .03, q.y)); t *= 1. - .75 * smoothstep(.55, .95, rim);
  vec2 e = vec2(q.z - .045, q.y - .036 + (q.z - .045) * .38); float slit = length(e * vec2(1., 2.4)), brow = smoothstep(.016, .006, abs(e.y - .019)) * smoothstep(.075, .03, abs(e.x)); t = mix(t, .06, smoothstep(.052, .036, slit)); t = mix(t, .1, brow); t = mix(t, 1.15, smoothstep(.030, .022, slit));
  t = mix(t, .12, smoothstep(.007, .002, abs(q.z + .012 + q.y * .3)) * .7 * step(-.03, q.y)); gl_FragColor = vec4(fireRamp(min(t, 1.12)), 1.);
  #include <colorspace_fragment>
}`;

const tangent = new THREE.Vector3();
const side = new THREE.Vector3();
const last = new THREE.Vector3();
const turn = new THREE.Vector3();

export class FireBird implements Part {
  readonly object = new THREE.Group();
  /** Uçtuğu yol, m */
  readonly path = new THREE.CatmullRomCurve3([new THREE.Vector3(), new THREE.Vector3(0, 0, 1)], false, 'centripetal');
  /** Kanat boyu m; açıklık 0..1; çırpış genliği rad ve hızı rad/sn; yanıp gitme 0..1 */
  size = 5; spread = 1; beat = 0.35; pace = 11; gone = 1;
  private phase = 0;
  private readonly spine = Array.from({ length: JOINTS }, () => new THREE.Vector3());
  private readonly rights = Array.from({ length: JOINTS }, () => new THREE.Vector3(1, 0, 0));
  private readonly uniforms = { uTime: { value: 0 }, uSize: { value: 5 }, uSpread: { value: 1 }, uFlap: { value: 0 }, uBeat: { value: 0.35 }, uGone: { value: 1 }, uFlash: { value: 0 }, uSun: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSpine: { value: this.spine }, uRight: { value: this.rights } };

  constructor() {
    const { uniforms } = this, feathers = new THREE.Mesh(plumage(), new THREE.ShaderMaterial({ vertexShader: FEATHER_VERT, fragmentShader: NOISE2 + FIRE_LEAF, defines: { FEATHER: 1 }, uniforms, transparent: true, premultipliedAlpha: true, side: THREE.DoubleSide }));
    const head = new THREE.Mesh(headGeometry(), new THREE.ShaderMaterial({ vertexShader: HEAD_VERT, fragmentShader: HEAD_FRAG, uniforms, transparent: true, side: THREE.DoubleSide }));
    for (const m of [feathers, head]) { m.frustumCulled = false; m.renderOrder = 14; this.object.add(m); } this.object.visible = false;
  }

  /** Başı yolun `at` metresine koyar; yolun dışına taşan gövde uçlarda toplanır, böylece kuş kaynaktan sızar ve hedefe akar. */
  fly(at: number): void {
    const { path, spine, rights } = this, length = path.getLength(), gap = JOINT_GAP * this.size; for (let i = 0; i < JOINTS; i++) path.getPointAt(THREE.MathUtils.clamp((at - i * gap) / length, 0, 1), spine[i]);
    last.set(0, 0, 0); for (const r of rights) r.set(1, 0, 0);
    for (let i = JOINTS - 1; i >= 0; i--) { // yan ekseni kuyruktan başa taşınır, dönüşe yatar
      const a = spine[Math.max(0, i - 1)]!, b = spine[i]!, c = spine[Math.min(JOINTS - 1, i + 1)]!; tangent.subVectors(a, c); const r = rights[i]!; if (tangent.lengthSq() < 1e-6) { r.copy(last.lengthSq() ? last : side.set(1, 0, 0)); continue; } tangent.normalize();
      turn.copy(a).add(c).addScaledVector(b, -2).multiplyScalar(BANK / gap); turn.y += LEVEL; side.crossVectors(tangent, turn); if (last.lengthSq()) { last.addScaledVector(tangent, -last.dot(tangent)); side.addScaledVector(last, 1.2); } if (side.lengthSq() < 1e-8) side.set(1, 0, 0); r.copy(side.normalize()); last.copy(r);
    }
  }
  update(dt: number): void {
    const u = this.uniforms; this.phase += dt * this.pace; u.uTime.value += dt; u.uSize.value = this.size; u.uSpread.value = this.spread; u.uFlap.value = this.phase; u.uBeat.value = this.beat; u.uGone.value = this.gone; this.object.visible = this.gone < 1;
  }
  clear(): void { this.phase = this.uniforms.uTime.value = 0; this.size = 5; this.spread = this.gone = 1; this.beat = 0.35; this.pace = 11; this.object.visible = false; }
  dispose(): void { this.object.removeFromParent(); for (const m of this.object.children as THREE.Mesh[]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }
}
