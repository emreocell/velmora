/** Boyanmış tek parça şekiller: kılıç, ışık sütunu, tüy, ok, yıldız ve kristal. Kendi ekseninde göze döner; hepsi tek çizim çağrısı. */
import * as THREE from 'three';
import { Lanes, template, type Part } from '../../fx/lanes';
import { NOISE2 } from '../../fx/particles/glsl';
import type { Act } from '../act';
import { HEAT, dye, toneOf, toneUniforms } from './palette';

export const SHAPE = { sword: 0, pillar: 1, feather: 2, arrow: 3, star: 4, crystal: 5 } as const;
export interface CardSpec {
  shape: number;
  /** Dip noktası; yıldızda orta */ at: THREE.Vector3;
  /** Dipten uca */ axis: THREE.Vector3;
  long: number;
  /** Yarım en, m */ wide: number;
  /** `draw` boyunca gidilen yol */ move: THREE.Vector3;
  /** Yolun eğrisi: artı yavaşlar, eksi hızlanır */ ease: number;
  delay: number; draw: number; hold: number; fade: number;
  heat: number;
  /** 0 ışık, 1 içinde yıldızlar yanan gece */ night: number;
  /** Yıldızın dönüşü, rad/sn */ spin: number;
}
export const cardSpec = (o: Partial<CardSpec>): CardSpec => template({ shape: SHAPE.sword, at: new THREE.Vector3(), axis: new THREE.Vector3(0, 1, 0), long: 1, wide: 0.2, move: new THREE.Vector3(), ease: 2, delay: 0, draw: 0.15, hold: 0.3, fade: 0.4, heat: 0.7, night: 0, spin: 0, ...o });

const VERT = /* glsl */ `
attribute vec4 aAt, aAxis, aMove, aTime, aLook, aKind; // yer+doğum | eksen+boy | yol+eğri | çiz,kal,sil,- | en,ısı,gece,dönüş | tür
uniform float uTime, uHeight; uniform vec3 uShift; varying vec2 vQ; varying vec4 vLook; varying vec4 vLife;
void main() {
  float age = uTime - aAt.w; if (age < 0. || age >= aTime.x + aTime.y + aTime.z) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float k = clamp(age / aTime.x, 0., 1.), e = aMove.w, go = e > 0. ? 1. - pow(1. - k, e) : pow(k, -e), gone = clamp((age - aTime.x - aTime.y) / aTime.z, 0., 1.);
  vec3 base = aAt.xyz + aMove.xyz * go + uShift, p; bool star = aKind.x == 4.;
  float dist = -(viewMatrix * vec4(base, 1.)).z, pixel = dist * 2. / (projectionMatrix[1][1] * uHeight), wide = max(aLook.x, pixel * 1.5);
  if (star) { float a = aLook.w * age + aAt.w * 9., c = cos(a), s = sin(a), r = aAxis.w * (.4 + .6 * min(k * 4., 1.)) * (1. - gone * .5); vec2 o = vec2(position.x, position.y * 2. - 1.); o = vec2(c * o.x - s * o.y, s * o.x + c * o.y) * r; vec4 v = viewMatrix * vec4(base, 1.); v.xy += o; gl_Position = projectionMatrix * v; }
  else { vec3 eye = normalize(cameraPosition - base), side = cross(aAxis.xyz, eye); side /= max(length(side), .15); p = base + aAxis.xyz * position.y * aAxis.w + side * position.x * wide; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }
  vQ = position.xy; vLook = vec4(wide / max(aAxis.w, .01), aLook.yz, aKind.x); vLife = vec4(k, gone, fract(aAt.w * 3.17 + dot(aAt.xyz, vec3(1.3, .7, 2.1))) * 40., age);
}`;

const FRAG = /* glsl */ `
varying vec2 vQ; varying vec4 vLook, vLife;
${NOISE2}${HEAT}
void main() {
  float x = vQ.x, y = vQ.y, asp = vLook.x, hot = vLook.y, night = vLook.z, kind = floor(vLook.w + .5), seed = vLife.z, gone = vLife.y, dx = x * asp, d = 1., h = 0., halo = 0., cover = 0., dark = 0.;
  float hair = noise2(vec2(x * 7. + seed, y * 5. + seed)), fine = noise2(vec2(x * 19. - seed, y * 11.)), bristle = hair * .6 + fine * .4;
  if (kind == 0.) { // ağız, omuza kıvrılan kabza kanadı, sap ve topuz
    float hw = .36 * asp * (.86 - .3 * y + .24 * sin(y * 5.2 - .7)) * (1. - pow(clamp((y - .78) / .22, 0., 1.), 1.7)), ridge = 1. - abs(dx) / max(hw, .001);
    float edge = max(abs(dx) - hw, .25 - y), wing = max(abs(y - .235 - .07 * x * x) - .03 * (1.12 - abs(x)), (abs(x) - 1.) * asp), grip = max(abs(dx) - .075 * asp, abs(y - .13) - .1), knob = length(vec2(dx, y - .03)) - .024;
    d = min(min(edge, wing), min(grip, knob)); float steel = step(.25, y) * step(edge, 0.);
    h = mix(.3 + bristle * .5 + .25 * smoothstep(-.004, -.02, min(wing, knob)), .22 + .75 * pow(max(ridge, 0.), 5.) + (bristle - .5) * .7 + .25 * y, steel); dark = steel * smoothstep(.02, .4, ridge) * min(1., night * 1.18); h = mix(h, .72 + .4 * bristle, steel * smoothstep(.3, .0, ridge));
    halo = exp(-max(d, 0.) * 26.) * .5;
  } else if (kind == 1.) { // yerden göğe incelen fırça: dipte ak, tepede tel tel
    float fray = noise2(vec2(x * 5. + seed, y * 2.2 - vLife.w * 1.6)), top = vLife.x * (.72 + .5 * noise2(vec2(x * 4. + seed, seed))), w = (.5 + .16 * sin(y * 4. + seed)) * (1. - .35 * y);
    float body = smoothstep(w, w * .35, abs(x) + (fray - .5) * .35), up = smoothstep(top, top - .3, y); h = body * (.25 + fray * .7) + exp(-x * x * 26.) * (1.1 - y * .7) * (.7 + .5 * hair);
    cover = body * up * smoothstep(.1, .5, fray + .45 - y * .35); h *= up; halo = exp(-abs(x) * 3.2) * up * (1. - y) * .3 * smoothstep(1., .6, abs(x)); d = cover > 0. ? -.1 : .1;
  } else if (kind == 2.) { // tüy: sap ve iki yanda yarık dilleri
    float w = .85 * pow(max(sin(3.1416 * pow(y, .8)), 0.), .6), slit = noise2(vec2((y * 2. - abs(x) * .6) * 9. + seed, sign(x) * 3.)), vane = abs(x) - w * (.78 + .3 * slit) + smoothstep(.62, .75, slit) * .5 * abs(x);
    d = min(vane * asp, abs(dx) - .012); h = .3 + .5 * slit + .3 * y + (fine - .5) * .4; h = mix(h, 1., smoothstep(.09, .02, abs(x))); dark = night * smoothstep(-.02, -.3, vane) * (1. - y * .5); halo = exp(-max(d, 0.) * 40.) * .2;
  } else if (kind == 3.) { // ok: ak gövde, temren, tüyler
    float tip = max(abs(x) - (1. - y) * 9., .89 - y), shaft = max(abs(x) - .14, y - .92), barb = .5 + .5 * sin((y + abs(x) * .09) * 150.), tail = max(abs(x) - .62 * smoothstep(.36, .2, y) + .2 * barb * barb, .1 - .16 * abs(x) - y); d = min(min(tip, shaft), tail) * asp; h = mix(.55 + bristle * .4, 1.1, smoothstep(.25, .05, abs(x))) * mix(.62, 1., smoothstep(.2, .42, y)); // dip: geriye taranmış yarık tüyler
     halo = exp(-max(d, 0.) * 60.) * .35 * smoothstep(1., .5, abs(x));
  } else if (kind == 4.) { // dört uçlu yıldız
    vec2 q = vec2(x, y * 2. - 1.); float r = length(q), point = sqrt(abs(q.x)) + sqrt(abs(q.y)); h = smoothstep(1.02, .5, point) * 1.1 + exp(-r * r * 60.) * 1.4; cover = smoothstep(1., .75, point) + exp(-r * r * 40.); halo = exp(-r * 5.) * .45 * smoothstep(1., .5, r); d = .1;
  } else { // kristal: kırık yüzler
    float lean = .25 * (hash21(vec2(seed, 2.)) - .5), w = min(y * 3.2 + .35, (1. - y) * 1.55) * .8, face = step(lean + .22 * (y - .5), x), rim = w - abs(x); d = -rim * asp; h = mix(.4, .1, face) + .3 * y * y + (bristle - .5) * .5 + smoothstep(.06, 0., abs(x - lean - .22 * (y - .5))) * .4 + smoothstep(.07, 0., rim) * .4; dark = mix(.2 + night * .62, .6 + night * .36, face) * (1. - y * .45) * smoothstep(.0, .12, rim); halo = exp(-max(d, 0.) * 40.) * .25;
  }
  if (kind != 1. && kind != 4.) { float soft = max(fwidth(d), .0015); cover = smoothstep(soft, -soft, d); }
  halo *= smoothstep(1., .75, abs(x)) * smoothstep(0., .06, y) * smoothstep(1., .94, y) + step(3.5, kind) * step(kind, 4.5);
  float eaten = kind == 4. ? 1. - gone : smoothstep(gone * 1.25 - .2, gone * 1.25, bristle * .75 + .25 * y + .02), birth = smoothstep(0., .25, vLife.x);
  h = h * (.45 + .75 * hot) * (1. + .4 * smoothstep(.2, .0, abs(bristle * .75 + .25 * y - gone * 1.25)) * step(.01, gone)); vec3 col = heat(clamp(h, 0., 1.)) * (.6 + .5 * min(h, 1.3));
  if (dark > 0.) { vec2 g = vec2(dx * 26., y * 26.) + seed, c = floor(g); float n = hash21(c), s = smoothstep(.34, .0, length(fract(g) - .3 - .4 * hash22(c))) * step(.72, n) * step(.9, night), cloud = fbm2(vec2(dx * 9., y * 6.) + seed); col = mix(col, uInk * 1.6 + uFlame * smoothstep(.35, .8, cloud) * mix(.22, .9, step(.9, night)) + uCore * s * (.7 + .5 * n), clamp(dark, 0., .96)); }
  cover *= eaten * birth; halo *= (1. - .9 * cover) * eaten * birth * (1. - gone) * hot;
  gl_FragColor = vec4(col * cover + heat(.42) * halo, min(cover + halo * .25, 1.)); if (gl_FragColor.a < .004) discard;
  #include <colorspace_fragment>
}`;

const enum L { at, axis, move, time, look, kind }
const unit = new THREE.Vector3();

export class Cards implements Part {
  readonly object: THREE.Mesh;
  /** Bütün kartları birlikte taşır: yükleme ve düşüş oyuncuyla yürür */
  readonly shift = new THREE.Vector3();
  private time = 0;
  private readonly lanes: Lanes;
  readonly material: THREE.ShaderMaterial;

  constructor(capacity: number) {
    const base = new THREE.PlaneGeometry(2, 1); base.translate(0, 0.5, 0); this.lanes = new Lanes(base, ['aAt', 'aAxis', 'aMove', 'aTime', 'aLook', 'aKind'], capacity);
    this.material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: { value: 0 }, uHeight: { value: 720 }, uShift: { value: this.shift }, ...toneUniforms() } });
    this.object = new THREE.Mesh(this.lanes.geometry, this.material); this.object.frustumCulled = false; this.object.renderOrder = 17;
    this.object.onBeforeRender = (r) => { this.material.uniforms.uHeight!.value = r.getRenderTarget()?.height ?? r.domElement.height; };
  }

  add(s: CardSpec): void {
    const l = this.lanes, i = l.next(); unit.copy(s.axis).normalize();
    l.put(L.at, i, s.at.x, s.at.y, s.at.z, this.time + s.delay); l.put(L.axis, i, unit.x, unit.y, unit.z, s.long); l.put(L.move, i, s.move.x, s.move.y, s.move.z, s.ease);
    l.put(L.time, i, s.draw, s.hold, s.fade, 0); l.put(L.look, i, s.wide, s.heat, s.night, s.spin); l.put(L.kind, i, s.shape, 0, 0, 0);
  }
  update(dt: number): void { this.time += dt; this.material.uniforms.uTime!.value = this.time; this.lanes.flush(); }
  clear(): void { this.time = 0; this.shift.set(0, 0, 0); this.lanes.clear(); }
  dispose(): void { this.object.removeFromParent(); this.lanes.geometry.dispose(); this.material.dispose(); }
}

const CAPACITY = 96;
export const cards = (a: Act): Cards => { const c = a.take('cards', () => new Cards(CAPACITY)); dye(c.material.uniforms, toneOf(a)); return c; };
