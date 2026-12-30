/** Boyanmış ışık okları: havada asılı doğar, sonra hedefe iner. Üçgen baş, ak çekirdek, geriye süpürülen alev tüyler, kopuk mürekkep kenar. */
import * as THREE from 'three';
import { Lanes, stripGeometry, template, type Part } from '../lanes';
import { NOISE2 } from '../particles/glsl';

export interface LightArrow { from: THREE.Vector3; to: THREE.Vector3; /** Asılı kaldığı ve uçtuğu süre, sn */ hang: number; flight: number; delay: number; long: number; width: number; /** 0 altın alev tüylü, 1 mor kuyruklu ince ok */ tone: number; seed: number; /** İnince saplı kaldığı süre, sn */ stuck: number }
export const arrowSpec = (o: Partial<LightArrow>): LightArrow => template({ from: new THREE.Vector3(), to: new THREE.Vector3(), hang: 0, flight: 0.4, delay: 0, long: 3, width: 0.6, tone: 0, seed: 0, stuck: 0.1, ...o });

const VERT = /* glsl */ `
attribute vec4 aFrom, aTo, aShape, aHold; uniform float uTime, uHeight; varying vec2 vP; varying vec4 vLook; varying vec2 vRun;
void main() {
  float age = uTime - aFrom.w, fly = age - aHold.x, end = fly - aTo.w; if (age < 0. || end >= aHold.y) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float k = clamp(fly / aTo.w, 0., 1.), born = smoothstep(0., .3, age + step(aHold.x, .01)), gone = smoothstep(aHold.y, aHold.y * .3, end);
  vec3 way = normalize(aTo.xyz - aFrom.xyz), tip = mix(aFrom.xyz, aTo.xyz, k * mix(k, 1., .55)); tip -= way * .25 * aShape.x * smoothstep(0., aHold.x + .01, age) * step(fly, 0.);
  float grown = aShape.x * born * (1. + .35 * step(0., fly) * (1. - step(0., end))); vec3 p = tip - way * grown * (1. - position.x), side = cross(way, cameraPosition - p); side /= max(length(side), 1e-3);
  vec4 mv = viewMatrix * vec4(p, 1.); float pixel = -mv.z * 2. / (projectionMatrix[1][1] * uHeight), wide = max(aShape.y, pixel * 5.); p += side * position.y * wide * .5 * born;
  vP = position.xy; vLook = vec4(aShape.z, aShape.w, gone * born, min(1., aShape.y / wide) * smoothstep(1., 4., -mv.z)); vRun = vec2(aShape.x / max(aShape.y, .01), 1. + .55 * max(0., aShape.y - .6));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
const FRAG = /* glsl */ `
uniform float uTime, uFade; varying vec2 vP; varying vec4 vLook; varying vec2 vRun;
${NOISE2}
void main() {
  float u = vP.x, v = abs(vP.y), seed = vLook.x, h = (1. - u) / .2, neck = .82 - .16 * v;
  float head = step(neck, u) * smoothstep(-.02, .06, h * .62 - v), shaft = smoothstep(.11, .03, v * vRun.y) * smoothstep(.08, .4, u);
  float sweep_ = (u * vRun.x * 1.1 + v * 1.9) * vRun.y, barb = noise2(vec2(sweep_ * 1.9 + seed, vP.y * 1.4 + seed)), hair = noise2(vec2(sweep_ * 5. - uTime * 5. + seed, vP.y * 2.));
  float vane = smoothstep(.02, .24, u) * smoothstep(.80, .60, u) * (.28 + .72 * smoothstep(.66, .2, u)) * (1. - .7 * vLook.y), reach = vane * (.32 + 1.05 * barb), plume = smoothstep(0., .12, reach - v) * smoothstep(.22, .42, hair + .25 * (1. - v));
  float wisps = smoothstep(.55, .8, noise2(vec2(u * 4. + seed, vP.y * 7. + seed))) * smoothstep(0., .1, u) * smoothstep(.5, .15, u) * (1. - v);
  float a = max(max(head, shaft), max(plume, wisps * .8)); if (a < .02) discard;
  float edge = max(head * smoothstep(.2, .02, h * .62 - v), plume * smoothstep(.2, .02, reach - v) * (1. - shaft)), heat = max(shaft, max(head * smoothstep(.4, 0., v), plume * smoothstep(.45, .1, v + .15 * hair)));
  vec3 tail = mix(vec3(.92, .36, .04), vec3(.42, .16, .95), vLook.y), c = mix(tail, vec3(1.18, .56, .10), smoothstep(.1, .55, u)); c = mix(c, vec3(1.55, 1.2, .62), smoothstep(.35, .9, heat));
  c = mix(c, vec3(.09, .03, .03), edge * smoothstep(.42, .55, noise2(vec2(sweep_ * 2. + seed, vP.y * 2. + 5.))) * .9 * smoothstep(.2, .6, vLook.w));
  a *= vLook.z * vLook.w * uFade; gl_FragColor = vec4(c * a, a);
  #include <colorspace_fragment>
}`;
const ORDER = 18;
const SEGMENTS = 1;

export class ArrowRain implements Part {
  readonly object: THREE.Mesh;
  fade = 1;
  private time = 0;
  private readonly lanes: Lanes;
  private readonly material: THREE.ShaderMaterial;
  constructor(capacity: number) {
    this.lanes = new Lanes(stripGeometry(SEGMENTS), ['aFrom', 'aTo', 'aShape', 'aHold'], capacity);
    this.material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: { value: 0 }, uHeight: { value: 720 }, uFade: { value: 1 } } });
    this.object = new THREE.Mesh(this.lanes.geometry, this.material); this.object.frustumCulled = false; this.object.renderOrder = ORDER;
    this.object.onBeforeRender = (r) => { this.material.uniforms.uHeight!.value = r.getRenderTarget()?.height ?? r.domElement.height; };
  }
  /** Elde tutulan oku çevirir; `held` 0..1 asılı sürenin ne kadarının geçtiğidir. */
  aim(i: number, s: LightArrow, held: number): void { const l = this.lanes; l.touch(i); l.put(0, i, s.from.x, s.from.y, s.from.z, this.time - s.hang * held); l.put(1, i, s.to.x, s.to.y, s.to.z, s.flight); }
  add(s: LightArrow): number {
    const l = this.lanes, i = l.next(); l.put(0, i, s.from.x, s.from.y, s.from.z, this.time + s.delay); l.put(1, i, s.to.x, s.to.y, s.to.z, s.flight);
    l.put(2, i, s.long, s.width, s.seed, s.tone); l.put(3, i, s.hang, s.stuck, 0, 0); return i;
  }
  update(dt: number): void { this.time += dt; this.material.uniforms.uTime!.value = this.time; this.material.uniforms.uFade!.value = this.fade; this.lanes.flush(); }
  clear(): void { this.time = 0; this.fade = 1; this.lanes.clear(); }
  dispose(): void { this.object.removeFromParent(); this.lanes.geometry.dispose(); this.material.dispose(); }
}
