/** Atın büyüsü: tek havuzda fırça darbeleri, ışıklı tozlar ve yıldızlar. Yolu ekran kartı yürütür. */
import * as T from 'three';
import { paintUniforms } from '../../render/uniforms';
import { Lanes } from '../lanes';
import { BRISTLE, FINISH } from '../flight/brush';

/** `gather` ata bağlı uzayda gövdeye akar, `spiral` çevresinde döner; ötekiler dünyada savrulur. */
export const KIND = { gather: 0, scatter: 1, mote: 2, star: 3, spiral: 4 } as const;
export type Kind = (typeof KIND)[keyof typeof KIND];
export interface Dab { kind: Kind; from: T.Vector3; /** Varış ya da hız. */ to: T.Vector3; delay: number; life: number; long: number; wide: number; tint: T.Color; /** 0 boya, 1 ışık. */ glow: number }

const VERT = /* glsl */ `
attribute vec4 aFrom, aTo, aShape, aTint;
uniform float uTime, uHeight; uniform mat4 uSteed; uniform vec3 uBreeze;
varying vec2 vP; varying vec4 vTint; varying vec3 vInk;
// Darbenin yolundaki yeri; k 0..1 ömür payı.
vec3 path(float k, float age) {
  float kind = aShape.z, seed = aShape.w;
  if (kind < .5) {
    float e = 1. - pow(1. - k, 2.6), turn = (1. - e) * (1.6 + seed);
    vec3 p = mix(aFrom.xyz, aTo.xyz, e);
    p.xz = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * p.xz; p.y += .35 * sin(k * 3.14 + seed * 6.) * (1. - e);
    return (uSteed * vec4(p, 1.)).xyz;
  }
  if (kind > 3.5) {
    float turn = aFrom.y + k * aTo.y, r = aFrom.x * (1. + .25 * sin(k * 3.14));
    return (uSteed * vec4(cos(turn) * r, aFrom.z + aTo.x * k, sin(turn) * r * 1.35, 1.)).xyz;
  }
  float drag = (1. - exp(-age * 1.7)) / 1.7;
  vec3 p = aFrom.xyz + aTo.xyz * drag + uBreeze * age * age * .16;
  if (kind < 1.5) { vec3 q = aFrom.xyz * 2.3 + seed * .8; p += .5 * age * vec3(sin(q.y * 1.7 + age * 3.4), .5 * sin(q.x + q.z + age * 2.6), cos(q.y * 1.4 - age * 3.)); }
  else p += .1 * vec3(sin(age * 1.7 + seed * 50.), .9 * age * (kind < 2.5 ? 1. : -.4), cos(age * 1.4 + seed * 37.));
  return p;
}
void main() {
  float age = uTime - aFrom.w, k = age / aTo.w, kind = aShape.z;
  if (age < 0. || k >= 1. || aTo.w <= 0.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec3 at = path(k, age); vec4 mv = viewMatrix * vec4(at, 1.);
  bool dot_ = kind > 1.5 && kind < 3.5;
  float show = kind < .5 ? smoothstep(.05, .55, k) * smoothstep(1., .86, k) : smoothstep(0., dot_ ? .12 : .04, k) * smoothstep(1., dot_ ? .45 : .35, k);
  float pixel = -mv.z * 2. / (projectionMatrix[1][1] * uHeight);
  vP = position.xy;
  if (dot_) {
    float beat = .72 + .28 * sin(uTime * (7. + 6. * aShape.w) + aShape.w * 50.), size = clamp(aShape.x * show * beat, pixel * 1.6, pixel * uHeight * .022), a = aShape.w * 6.28 + age * .5;
    mv.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * size;
  } else {
    vec3 ahead = path(min(1., k + .06), age + .06 * aTo.w), run = (viewMatrix * vec4(ahead, 1.)).xyz - mv.xyz;
    vec2 dir = normalize(run.xy + vec2(1e-4, 1e-4)), side = vec2(-dir.y, dir.x);
    float bow = position.x * position.x * .22 * (aShape.w - .5);
    float reach = min(aShape.x, pixel * uHeight * .028) * show, thick = min(aShape.y, pixel * uHeight * .004) * mix(.35, 1., show);
    mv.xy += dir * position.x * reach + side * (position.y * max(thick, pixel) + bow * reach);
  }
  vTint = vec4(aTint.rgb, aTint.a); vInk = vec3(show * smoothstep(.5, 1.6, -mv.z), aShape.w * 37., kind);
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */ `
varying vec2 vP; varying vec4 vTint; varying vec3 vInk;
${BRISTLE}
void main() {
  float a; vec3 c = vTint.rgb;
  if (vInk.z > 1.5 && vInk.z < 2.5) {
    float r = length(vP) + (noise(vP * 3. + vInk.y) - .5) * .35; a = smoothstep(1., .45, r); c *= mix(.8, 1.35, smoothstep(.6, .1, r));
  } else if (vInk.z > 2.5 && vInk.z < 3.5) {
    vec2 q = abs(vP); float arms = pow(q.x, .5) + pow(q.y, .5); a = smoothstep(1., .8, arms); c = mix(c, vec3(1.7, 1.55, 1.25), smoothstep(.75, .4, arms));
  } else {
    float edge = abs(vP.y), tip = abs(vP.x), body = 1. - tip * tip * tip;
    a = bristle(vP.x * 3. + vInk.y, vP.y + 3., mix(.16, .62, tip * tip)) * smoothstep(body, body * .72, edge) * smoothstep(1., .86, tip);
    c *= .78 + .5 * noise(vec2(vP.x * 1.6 + vInk.y, vP.y * 5.)); c = mix(c, c * vec3(1.18, 1.06, .82), smoothstep(-.2, .8, vP.y));
  }
  a *= vInk.x; if (a < .01) discard;
  gl_FragColor = vec4(c * a, a * (1. - .75 * vTint.a));
  ${FINISH}
}`;
const ORDER = 18;

export class SteedStrokes {
  readonly mesh: T.Mesh;
  private readonly lanes: Lanes;
  private readonly paint: T.ShaderMaterial;
  private left = 0;
  private time = 0;

  constructor(capacity: number, private readonly random: () => number) {
    this.lanes = new Lanes(new T.PlaneGeometry(2, 2, 4, 1), ['aFrom', 'aTo', 'aShape', 'aTint'], capacity);
    this.paint = new T.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, premultipliedAlpha: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { uTime: { value: 0 }, uHeight: { value: 720 }, uSteed: { value: new T.Matrix4() }, uBreeze: { value: new T.Vector3() } } });
    this.mesh = new T.Mesh(this.lanes.geometry, this.paint);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = ORDER; this.mesh.visible = false;
    this.mesh.onBeforeRender = (r) => { this.paint.uniforms.uHeight!.value = r.getRenderTarget()?.height ?? r.domElement.height; };
  }

  add(d: Dab): void {
    const { lanes } = this, i = lanes.next(), light = paintUniforms.uSunColor.value, day = 0.55 + 0.15 * Math.min(3, light.r);
    lanes.put(0, i, d.from.x, d.from.y, d.from.z, this.time + d.delay);
    lanes.put(1, i, d.to.x, d.to.y, d.to.z, d.life);
    lanes.put(2, i, d.long, d.wide, d.kind, this.random());
    lanes.put(3, i, d.tint.r * day, d.tint.g * day, d.tint.b * day, d.glow);
    this.left = Math.max(this.left, d.delay + d.life);
  }

  update(dt: number, steed: T.Matrix4 | null, breeze: T.Vector3): void {
    this.time += dt; this.left -= dt;
    this.mesh.visible = this.left > 0;
    const u = this.paint.uniforms;
    u.uTime!.value = this.time;
    if (steed) (u.uSteed!.value as T.Matrix4).copy(steed);
    (u.uBreeze!.value as T.Vector3).copy(breeze);
    this.lanes.flush();
  }
  clear(): void { this.left = 0; this.lanes.clear(); this.mesh.visible = false; }
  dispose(): void { this.mesh.removeFromParent(); this.lanes.geometry.dispose(); this.paint.dispose(); }
}
