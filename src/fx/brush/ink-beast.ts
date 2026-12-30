/** Mürekkep gölge: tek örgüde birleşen kalın fırça vuruşlarından bir biçim. Vuruş vuruş çizilir, ikiye ayrılır, altın korla yanıp dağılır. */
import * as THREE from 'three';
import { NOISE2 } from '../particles/glsl';
import type { Part } from '../lanes';

/** Dört denetim noktası ve en; metre, x sağ, y yukarı. Kökten uca. `cover`: ışıklı biçimde tenin örtme gücü. */
export type InkStroke = readonly [ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number, width: number, cover?: number];

const VERT = /* glsl */ `
attribute vec4 aRun; attribute vec3 aTag; uniform vec3 uBase, uOut; uniform float uTime, uPart, uSize; varying vec4 vRun; varying vec3 vTag; varying vec2 vPlane;
void main() {
  vec2 q = position.xy; float loose = position.z; q += vec2(sin(uTime * 1.5 + q.y * .7 + aTag.y), sin(uTime * 1.2 + q.x * .6)) * loose * .28;
  vec3 look = cameraPosition - uBase, side = normalize(vec3(look.z, 0., -look.x)), p = uBase + (side * q.x + vec3(0., q.y, 0.)) * uSize + uOut * aTag.x * uPart * (.75 + .5 * loose);
  vRun = aRun; vTag = aTag; vPlane = q; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
const FRAG = /* glsl */ `
uniform float uGrow, uGone, uFade, uTime, uSeed; uniform vec3 uTint; varying vec4 vRun; varying vec3 vTag; varying vec2 vPlane;
${NOISE2}
void main() {
  float x = vRun.x, v = vRun.y, s = vRun.z, seed = vTag.y, front = clamp(uGrow * 1.8 - vRun.w * .8, 0., 1.) * 1.3; if (s > front) discard;
  float broad = noise2(vec2(x * .8 + seed, v * 2.2 - seed)), sway = v + (broad - .5) * .5, hair = noise2(vec2(x * 1.7 + seed, sway * 7. + seed)), fine = noise2(vec2(x * 3.6 - seed, sway * 21.)), point_ = smoothstep(.3, 0., front - s) + smoothstep(.16, 0., s);
  float rim = 1. - abs(v) * (1. + .8 * point_) + (hair - .5) * .5 + (fine - .5) * .2, tail = min(1., smoothstep(.55, 1., s) + point_ * .5);
  float a = smoothstep(0., .1, rim) * smoothstep(tail * .75 - .1, tail * .75 + .08, hair * .6 + fine * .4);
#ifdef LIGHT
  float fill = step(vTag.x, 0.), cloth = fill * step(vTag.z, .65); if (fill > .5 && vTag.z < .99) a = smoothstep(0., .45, 1. - abs(v) + (hair - .5) * .25) * smoothstep(1., .8, s) * smoothstep(0., .06, front - s);
#endif
  if (a < .01) discard;
  float burn = fbm2(vPlane * .55 + uSeed) * .7 + hair * .3 - uGone * 1.15 + .12; if (burn < 0.) discard;
  vec3 c = mix(vec3(.012, .006, .016), vec3(.050, .020, .030), smoothstep(.35, .7, hair * .6 + broad * .5)); c = mix(c, vec3(.13, .05, .02), smoothstep(.6, .8, fine * .5 + hair * .55) * .6); c *= uTint;
  float lip = smoothstep(.42, .1, rim) * smoothstep(-.1, .5, v) * smoothstep(.34, .56, noise2(vec2(x * .5 + seed * 2., 3.))); c = mix(c, vec3(1.05, .44, .07), lip); c = mix(c, vec3(1.5, 1.0, .42), lip * smoothstep(.3, .12, rim) * step(.5, broad));
#ifdef LIGHT
  float pulse = .85 + .15 * sin(uTime * 3. - x * 1.5 + seed); // altın çizgi, altında soluk ten
  c = mix(vec3(.70, .26, .04), vec3(1.12, .60, .15), smoothstep(.1, .5, rim)); c = mix(c, vec3(1.45, 1.1, .52), smoothstep(.55, .95, rim + (hair - .5) * .5)) * pulse; c = mix(c, vec3(.10, .035, .05), smoothstep(.22, .06, rim) * smoothstep(.5, .62, broad));
  float lock_ = step(.99, vTag.z); vec3 skin = mix(mix(vec3(.22, .10, .24), vec3(.60, .24, .05), lock_), mix(vec3(.60, .33, .27), vec3(1.05, .68, .26), lock_), smoothstep(.3, .75, hair * .5 + fine * .3 + v * .3)), robe = mix(vec3(.035, .022, .14), vec3(.17, .08, .25), smoothstep(.5, .8, hair * .7 + fine * .3)); // kumaş gecenin renginde, ten ılık
  c = mix(c, mix(skin, robe, cloth), fill); a *= mix(1., min(1., vTag.z * (1. + .35 * cloth)) * (.8 + .2 * hair), fill); c *= uTint;
#endif
  float ember = uGone > 0. ? smoothstep(.14, .0, burn) : 0.; c = mix(c, vec3(1.15, .32, .03), ember); a *= uFade;
  gl_FragColor = vec4(c * a, a);
  #include <colorspace_fragment>
}`;
const ORDER = 10;
const STEPS = 36;
/** Kopuk kenar için şeridin taştığı pay, kökteki en */
const SPILL = 1.25;
const ROOT = 0.17;

/** Sonraki öncekinin üstüne çizilir; `under` doğruysa önce ikinci küme gelir. */
const build = (high: readonly InkStroke[], low: readonly InkStroke[], under: boolean): THREE.BufferGeometry => {
  const at: number[] = [], run: number[] = [], tag: number[] = [], index: number[] = [];
  const layers = [[high, 1], [low, -1]] as const;
  for (const [strokes, side] of under ? [layers[1], layers[0]] : layers) strokes.forEach(([ax, ay, bx, by, cx, cy, dx, dy, width, cover = 1], n) => {
    let px = ax, py = ay, along = 0; const first = at.length / 3;
    for (let i = 0; i <= STEPS; i++) {
      const s = i / STEPS, k = 1 - s, x = k * k * k * ax + 3 * k * k * s * bx + 3 * k * s * s * cx + s * s * s * dx, y = k * k * k * ay + 3 * k * k * s * by + 3 * k * s * s * cy + s * s * s * dy;
      const tx = k * k * (bx - ax) + 2 * k * s * (cx - bx) + s * s * (dx - cx), ty = k * k * (by - ay) + 2 * k * s * (cy - by) + s * s * (dy - cy), l = Math.hypot(tx, ty) || 1, half = 0.5 * width * Math.pow(Math.sin(Math.PI * (ROOT + (1 - ROOT) * s)), 0.8) * SPILL, turn = tx < 0 ? -1 : 1; along += Math.hypot(x - px, y - py); px = x; py = y;
      for (const v of [-1, 1]) { at.push(x - (ty / l) * half * v * turn, y + (tx / l) * half * v * turn, s * s); run.push(along / Math.max(width, 0.4), v * SPILL, s, n / strokes.length); tag.push(side, n * 1.7 + side, cover); }
      if (i) { const e = first + i * 2; index.push(e - 2, e - 1, e, e, e - 1, e + 1); }
    }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('aRun', new THREE.Float32BufferAttribute(run, 4)); g.setAttribute('aTag', new THREE.Float32BufferAttribute(tag, 3)); g.setIndex(index); return g;
};

export class InkBeast implements Part {
  readonly object: THREE.Mesh;
  /** 0..1 çizilme, m ayrılma, 0..1 yanma, örtü */
  grow = 0; part = 0; gone = 0; fade = 1;
  readonly tint = new THREE.Color(1, 1, 1);
  private readonly material: THREE.ShaderMaterial;
  /** `light`: mürekkep yerine ışık; `high` altın çizgi, `low` altındaki yarı saydam ten olur */
  constructor(high: readonly InkStroke[], low: readonly InkStroke[], light = false) {
    const u = (value: unknown): THREE.IUniform => ({ value });
    this.material = new THREE.ShaderMaterial({ defines: light ? { LIGHT: 1 } : {}, vertexShader: VERT, fragmentShader: FRAG, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uBase: u(new THREE.Vector3()), uSize: u(1), uOut: u(new THREE.Vector3()), uTint: u(this.tint), uGrow: u(0), uPart: u(0), uGone: u(0), uFade: u(1), uTime: u(0), uSeed: u(0) } });
    this.object = new THREE.Mesh(build(high, low, light), this.material); this.object.frustumCulled = false; this.object.renderOrder = ORDER; this.object.visible = false;
  }
  /** `base`: biçimin yerdeki ortası, `out`: birinci yakanın kopacağı yön, `size`: çizgilere göre boy */
  place(base: THREE.Vector3, out: THREE.Vector3, size: number, seed: number): void { const u = this.material.uniforms; u.uSize!.value = size; (u.uBase!.value as THREE.Vector3).copy(base); (u.uOut!.value as THREE.Vector3).copy(out); u.uSeed!.value = (seed * 1.91) % 17; }
  update(dt: number): void { const u = this.material.uniforms; this.object.visible = this.grow > 0.001 && this.gone < 1 && this.fade > 0.003; u.uTime!.value += dt; u.uGrow!.value = this.grow; u.uPart!.value = this.part; u.uGone!.value = this.gone; u.uFade!.value = this.fade; }
  clear(): void { this.grow = this.part = this.gone = 0; this.fade = 1; this.material.uniforms.uTime!.value = 0; this.object.visible = false; }
  dispose(): void { this.object.removeFromParent(); this.object.geometry.dispose(); this.material.dispose(); }
}
