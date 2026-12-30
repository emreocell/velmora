import * as T from 'three';
import { NOISE } from '../../render/glsl';
import { paintUniforms } from '../../render/uniforms';

export type RayKind = 'bolt' | 'arrow';
const ROOM = { rays: 40, omens: 40 };
/** Şimşeğin kalış süresi; okun düşüşü ve sönüşü, sn. */
const LIFE = { bolt: 0.42, fall: 0.16, arrow: 0.6 };
const WIDE = { bolt: 5.5, arrow: 1.15 };

/** İki nokta arasında kameraya dönen şerit. look: en, tür (0 şimşek, 1 ok), tohum, yaş 0..1. */
const VERTEX = /* glsl */ `
  attribute vec3 a, b; attribute vec4 look; varying vec2 st; varying vec4 own; varying float tall;
  void main() {
    st = vec2(position.x * 2., position.y); own = look; tall = distance(a, b);
    vec3 p = mix(a, b, position.y), side = normalize(cross(b - a, cameraPosition - p));
    gl_Position = projectionMatrix * viewMatrix * vec4(p + side * position.x * 2. * look.x, 1.);
  }`;
const FRAGMENT = /* glsl */ `
  varying vec2 st; varying vec4 own; varying float tall;
  ${NOISE}
  float crook(float y, float seed) { return (vnoise(vec2(y * 5., seed)) - .5) * .8 + (vnoise(vec2(y * 17., seed + 3.)) - .5) * .28 + (vnoise(vec2(y * 53., seed + 7.)) - .5) * .09; }
  void main() {
    float x = st.x, y = st.y, age = own.w, seed = own.z; vec3 c; float k;
    if (own.y < .5) {
      float rest = sin(3.1416 * y), line = crook(y, seed) * rest, near = abs(x - line), flick = step(.18, fract(age * 5.3 + seed)) * .5 + .5;
      float core = smoothstep(.030, .008, near), glow = exp(-near * 9.) * .5;
      for (int i = 0; i < 4; i++) {   // kopan dallar yana açılıp sivrilir
        float n = float(i), y0 = .16 + .19 * n + .08 * hash12(vec2(seed, n)), run = y - y0, dir = hash12(vec2(n, seed + 1.)) < .5 ? -1. : 1.;
        if (run < 0. || run > .3) continue;
        float w = 1. - run / .3, branch = abs(x - crook(y0, seed) * sin(3.1416 * y0) - dir * run * (1.5 + n * .5) - .5 * (crook(y, seed + 5. + n) - crook(y0, seed + 5. + n)));
        core = max(core, smoothstep(.02 * w + .002, .0, branch) * w); glow += exp(-branch * 16.) * .28 * w;
      }
      k = (1. - smoothstep(.25, 1., age)) * flick;
      c = (vec3(2.9, 2.7, 3.4) * core + vec3(.95, .62, 1.9) * glow * smoothstep(1., .6, abs(x))) * k;
    } else {
      float head = smoothstep(0., .27, age), fade = 1. - smoothstep(.45, 1., age), away = (head - y) * tall, tail = smoothstep(17., 0., away) * step(0., away);
      float tip = smoothstep(.0, .06, (.02 + away * .12) - abs(x)) * step(0., away) * smoothstep(2.3, 1.9, away + abs(x) * 1.6), shaft = smoothstep(.13, .02, abs(x)) * tail, halo = exp(-abs(x) * 5.) * tail * .34;
      c = (vec3(3.2, 2.35, .95) * max(tip, shaft) + vec3(1.6, .78, .16) * halo) * fade;
    }
    gl_FragColor = vec4(c, 1.);
    #include <colorspace_fragment>
  }`;
/** Vurulacak yerin mührü: dıştan kapanan halka, içinde işaretler. look: yarıçap, kapanış 0..1, renk, sönüş. */
const OMEN_VERTEX = /* glsl */ `
  attribute vec3 a; attribute vec4 look; varying vec2 st; varying vec4 own;
  void main() { st = position.xz * 2.; own = look; gl_Position = projectionMatrix * viewMatrix * vec4(a + position * vec3(look.x * 2.4, 1., look.x * 2.4), 1.); gl_Position.z -= .0035 * gl_Position.w; }`;
const OMEN = /* glsl */ `
  uniform float clock; varying vec2 st; varying vec4 own;
  ${NOISE}
  void main() {
    float r = length(st) * 1.2, t = atan(st.y, st.x), rough = .75 + .5 * vnoise(vec2(t * 6., r * 9.)), k = own.y;
    float px = fwidth(r) * 1.4, rim = smoothstep(.05 + px, .015, abs(r - 1.)), shut = smoothstep(.07 + px, .0, abs(r - mix(1.15, .12, k))) * k;
    float turn = t + clock * .5, spoke = smoothstep(.10, .03, abs(fract(turn * 8. / 6.2832) - .5)) * smoothstep(.10, .05, abs(r - .82)), inner = smoothstep(.035 + px, .0, abs(r - .62)) * .7;
    float glow = smoothstep(1., .2, r) * .22 * k, a = (rim + shut + spoke + inner + glow) * rough * own.w;
    vec3 c = own.z < .5 ? vec3(1.15, .80, 2.1) : own.z < 1.5 ? vec3(2.0, 1.25, .38) : vec3(2.1, .62, .10);
    gl_FragColor = vec4(c * a * (.35 + .65 * k), 1.);
    #include <colorspace_fragment>
  }`;

interface Ray { kind: RayKind; readonly from: T.Vector3; readonly to: T.Vector3; delay: number; age: number; seed: number; width: number; land?: (at: T.Vector3) => void }
interface Omen { readonly at: T.Vector3; radius: number; time: number; age: number; tone: number }
/** Yerden yükselen işaretin payı ve kapandıktan sonra sönüşü. */
const OMEN_LIFT = 0.12, OMEN_FADE = 0.22;

/** Gökten inen şimşekler ve ışık okları; her birinin yerde kapanan işareti vardır. */
export class Rays {
  private readonly rays: Ray[] = [];
  private readonly omens: Omen[] = [];
  private readonly sheet: Sheet;
  private readonly floor: Sheet;
  private n = 0;
  constructor(parent: T.Object3D) {
    this.sheet = new Sheet(parent, new T.PlaneGeometry(1, 1).translate(0, 0.5, 0), ROOM.rays, VERTEX, FRAGMENT, true);
    this.floor = new Sheet(parent, new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), ROOM.omens, OMEN_VERTEX, OMEN, false);
  }
  /** `delay` sn sonra iner; `land` değdiği an çağrılır. */
  drop(kind: RayKind, from: T.Vector3, to: T.Vector3, delay = 0, width = WIDE[kind], land?: (at: T.Vector3) => void): void {
    if (this.rays.length >= ROOM.rays) return;
    this.rays.push({ kind, from: from.clone(), to: to.clone(), delay, age: 0, seed: (this.n++ * 7.31) % 61, width, land });
  }
  /** Tehlikenin yeri; `time` sonunda kapanır. Renk: 0 şimşek, 1 altın, 2 alev. */
  warn(at: T.Vector3, radius: number, time: number, tone: number): void { if (this.omens.length < ROOM.omens) this.omens.push({ at: at.clone(), radius, time, age: 0, tone }); }

  update(dt: number, clock: number): void {
    const { sheet, floor } = this;
    sheet.begin(); floor.begin();
    for (let i = this.rays.length - 1; i >= 0; i--) {
      const r = this.rays[i]!;
      if (r.delay > 0) { r.delay -= dt; continue; }
      const hitAt = r.kind === 'arrow' ? LIFE.fall : 0, landed = r.age >= hitAt && r.age > 0;
      r.age += Math.max(dt, 1e-4);
      if (!landed && r.age >= hitAt) r.land?.(r.to);
      const k = r.age / LIFE[r.kind];
      if (k >= 1) { this.rays.splice(i, 1); continue; }
      sheet.add(r.from, r.to, r.width, r.kind === 'arrow' ? 1 : 0, r.seed, k);
    }
    for (let i = this.omens.length - 1; i >= 0; i--) {
      const o = this.omens[i]!;
      o.age += dt;
      if (o.age > o.time + OMEN_FADE) { this.omens.splice(i, 1); continue; }
      floor.add(LIFTED.copy(o.at).setY(o.at.y + OMEN_LIFT), o.at, o.radius, Math.min(1, o.age / o.time), o.tone, T.MathUtils.smoothstep(o.age, 0, 0.15) * (1 - T.MathUtils.smoothstep(o.age, o.time, o.time + OMEN_FADE)));
    }
    sheet.end(clock); floor.end(clock);
  }
  clear(): void { this.rays.length = this.omens.length = 0; }
  dispose(): void { this.sheet.dispose(); this.floor.dispose(); }
}
const LIFTED = new T.Vector3();

/** Örneklenen ışık yaprağı: iki nokta ve dört sayı. */
class Sheet {
  private readonly mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>;
  private readonly a: T.InstancedBufferAttribute;
  private readonly b: T.InstancedBufferAttribute;
  private readonly look: T.InstancedBufferAttribute;
  constructor(parent: T.Object3D, shape: T.BufferGeometry, private readonly room: number, vertexShader: string, fragmentShader: string, front: boolean) {
    const g = new T.InstancedBufferGeometry(), row = (n: number): T.InstancedBufferAttribute => new T.InstancedBufferAttribute(new Float32Array(room * n), n);
    g.index = shape.index;
    g.setAttribute('position', shape.getAttribute('position'));
    g.setAttribute('a', this.a = row(3)); g.setAttribute('b', this.b = row(3)); g.setAttribute('look', this.look = row(4));
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ vertexShader, fragmentShader, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { ...paintUniforms, clock: { value: 0 } } }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = front ? 6 : 2;
    parent.add(this.mesh);
  }
  begin(): void { this.mesh.geometry.instanceCount = 0; }
  add(a: T.Vector3, b: T.Vector3, x: number, y: number, z: number, w: number): void {
    const g = this.mesh.geometry, i = g.instanceCount;
    if (i >= this.room) return;
    this.a.setXYZ(i, a.x, a.y, a.z); this.b.setXYZ(i, b.x, b.y, b.z); this.look.setXYZW(i, x, y, z, w);
    g.instanceCount = i + 1;
  }
  end(clock: number): void {
    this.a.needsUpdate = this.b.needsUpdate = this.look.needsUpdate = true;
    this.mesh.visible = this.mesh.geometry.instanceCount > 0;
    this.mesh.material.uniforms.clock!.value = clock;
  }
  dispose(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
