/** Örnekli boyalı şeritler: yanan başaklar, gökten inen alevler. Yolu ve yüzeyi her türün kendi GLSL parçası yazar. */
import * as THREE from 'three';
import { Lanes, stripGeometry, template, type Air, type Part } from '../../../fx/lanes';
import { CRACK, FIRE_RAMP, ICE_RAMP } from '../../../fx/arcane/leaf-paint';
import { NOISE2 } from '../../../fx/particles/glsl';

export interface StrandLook {
  paint: 'fire' | 'ice';
  /** `vec3 track(float s, float age, float seed)`: şeridin s (0..1) noktasının dünyadaki yeri */ track: string;
  /** `t` ve `a` yazar; `s, v, age, seed, gone, uTime` hazırdır */ skin: string;
  order: number;
}
export interface StrandSpec {
  root: THREE.Vector3; way: THREE.Vector3;
  length: number; width: number;
  /** Türün kendi iki sayısı */ one: number; two: number;
  delay: number; life: number; fade: number; heat: number;
}
export const strandSpec = (o: Partial<StrandSpec>): StrandSpec => template({ root: new THREE.Vector3(), way: new THREE.Vector3(0, 1, 0), length: 1, width: 0.1, one: 0, two: 0, delay: 0, life: 1, fade: 0.5, heat: 1, ...o });

const vert = (track: string): string => /* glsl */ `
attribute vec4 aRoot, aWay, aLook, aLife; // kök+doğum | yön+boy | en, tohum, bir, iki | ömür, sönüş, ısı
uniform float uTime; varying vec4 vRun; varying vec2 vLook;
${NOISE2}${track}
void main() {
  float age = uTime - aRoot.w; if (age < 0. || age > aLife.x + aLife.y) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float s = position.x, seed = aLook.y; vec3 p = track(s, age, seed), q = track(s + (s > .5 ? -.02 : .02), age, seed), along = s > .5 ? p - q : q - p, eye = cameraPosition - p;
  vec3 side = cross(normalize(along + vec3(0., 1e-4, 0.)), normalize(eye)); p += side / max(length(side), .15) * position.y * aLook.x * .5;
  vRun = vec4(s, position.y, age, seed); vLook = vec2(clamp((age - aLife.x) / aLife.y, 0., 1.), aLife.z); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
const frag = ({ paint, skin }: StrandLook): string => /* glsl */ `
uniform float uTime; uniform vec3 uSky; varying vec4 vRun; varying vec2 vLook;
${NOISE2}${CRACK}${paint === 'fire' ? FIRE_RAMP : ICE_RAMP}
void main() {
  float s = vRun.x, v = vRun.y, age = vRun.z, seed = vRun.w, gone = vLook.x, t = .5, a = 1.;
  ${skin}
  t *= vLook.y; if (a < .015) discard; vec3 c = ${paint === 'fire' ? 'fireRamp(clamp(t, 0., 1.12))' : 'iceRamp(clamp(t, 0., 1.1)) * clamp(dot(uSky, vec3(.4)), .5, 1.)'}; gl_FragColor = vec4(c * a, a);
  #include <colorspace_fragment>
}`;

const enum L { root, way, look, life }

export class Strands implements Part {
  readonly object: THREE.Mesh;
  private time = 0;
  private readonly lanes: Lanes;
  private readonly material: THREE.ShaderMaterial;

  constructor(capacity: number, segments: number, look: StrandLook) {
    this.lanes = new Lanes(stripGeometry(segments), ['aRoot', 'aWay', 'aLook', 'aLife'], capacity);
    this.material = new THREE.ShaderMaterial({ vertexShader: vert(look.track), fragmentShader: frag(look), transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: { value: 0 }, uSky: { value: new THREE.Color(1, 1, 1) } } });
    this.object = new THREE.Mesh(this.lanes.geometry, this.material); this.object.frustumCulled = false; this.object.renderOrder = look.order;
  }
  add(s: StrandSpec, seed: number): void {
    const l = this.lanes, i = l.next(); l.put(L.root, i, s.root.x, s.root.y, s.root.z, this.time + s.delay); l.put(L.way, i, s.way.x, s.way.y, s.way.z, s.length);
    l.put(L.look, i, s.width, seed, s.one, s.two); l.put(L.life, i, s.life, s.fade, s.heat, 0);
  }
  light(a: Air): void { this.material.uniforms.uSky!.value.copy(a.sky); }
  update(dt: number): void { this.time += dt; this.material.uniforms.uTime!.value = this.time; this.lanes.flush(); }
  clear(): void { this.time = 0; this.lanes.clear(); }
  dispose(): void { this.object.removeFromParent(); this.lanes.geometry.dispose(); this.material.dispose(); }
}

/** Yanan başak: `one` kalkış süresi, `two` yatış açısı; `way` yattığı yön. Dibi ince sap, yukarısı taneli baş. */
export const WHEAT: StrandLook = {
  paint: 'fire', order: 14,
  track: /* glsl */ `
vec3 track(float s, float age, float seed) {
  float g = clamp(age / aLook.z, 0., 1.), rise = 1. - pow(1. - g, 3.), lay = aLook.w * smoothstep(.1, .55, age) + .1 * sin(uTime * 5. + seed * 9.) * (1. - .5 * g); vec3 p = aRoot.xyz;
  float a = lay * (.35 + .5 * s) + .55 * s * s, h = s * aWay.w * rise; return p + vec3(aWay.x * sin(a), cos(a), aWay.z * sin(a)) * h;
}`,
  skin: /* glsl */ `
  float side = abs(v), ear = smoothstep(.44, .5, s), k = (s - .46) / .5, rung = k * 9. - side * 1.1, cell = fract(rung), swell = pow(max(sin(3.1416 * clamp(k * .9 + .08, 0., 1.)), 0.), .6);
  float grain = smoothstep(.0, .18, cell) * smoothstep(1., .62, cell) * smoothstep(.05, .14, side), body = smoothstep(.62 * swell, .5 * swell, side + (cell - .5) * .16);
  float awn = smoothstep(.16, .04, abs(fract(rung * 1. + .2) - .5)) * smoothstep(1., .55, side) * step(.5 * swell, side) * step(k, 1.02), stalk = smoothstep(.1, .05, abs(v + .05 * sin(s * 7. + seed))) * (1. - ear);
  a = max(stalk, ear * max(body * step(k, 1.), awn * .75)); float hot = noise2(vec2(s * 5. - uTime * 2.2, seed));
  t = mix(.34 + .4 * hot, .1 + .34 * grain + .5 * hot * hot + .22 * k, ear); t = mix(t, .52 + .2 * hot, awn * (1. - body)); t = t * mix(1.25, .74, smoothstep(.1, 1.1, age)) + .26 * exp(-age * 5.); float ate = gone * 1.3 - noise2(vec2(s * 7. + seed, v * 2.)) * .8 - (1. - s) * .3; t += smoothstep(-.15, .0, ate) * .3; t *= 1. - .5 * gone; a *= smoothstep(.12, .0, ate);`,
};
