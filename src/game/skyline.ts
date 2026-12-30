import * as THREE from 'three';
import { SEAL_RADIUS, SEAL_TURN_SHIFT } from '../core/seal';
import { smooth } from '../player/maths';

const MOST = 640, HALF_WIDTH = 0.026, TAPER = 0.16;
const INK = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
type P = { x: number; y: number };

/** Göğe çizilen çizgi: sonsuz uzakta, mührün düzleminde. Elin hızı kalınlığa yansır. */
export class SkyLine {
  readonly object = new THREE.Group();
  private readonly right = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  private readonly ribbon = new THREE.BufferGeometry();
  private readonly paint: THREE.ShaderMaterial;
  private readonly dots: THREE.ShaderMaterial;
  private readonly at = new THREE.Vector3();

  /** `turns`: eksik parçanın çemberdeki başı ve sonu. Çizim dağın arkasında kalmasın diye derinliğe bakmaz. */
  constructor(private readonly seal: THREE.Vector3, from: P, to: P, turns: readonly [number, number]) {
    this.right.crossVectors(seal, THREE.Object3D.DEFAULT_UP).normalize();
    this.up.crossVectors(this.right, seal);
    this.ribbon.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MOST * 6), 3).setUsage(THREE.DynamicDrawUsage));
    this.ribbon.setAttribute('along', new THREE.BufferAttribute(new Float32Array(MOST * 4), 2).setUsage(THREE.DynamicDrawUsage));
    const index: number[] = [];
    for (let i = 0; i < MOST - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    this.ribbon.setIndex(index).setDrawRange(0, 0);
    const uniforms = { time: { value: 0 }, bloom: { value: 0 } };
    this.paint = new THREE.ShaderMaterial({ ...INK, depthTest: false, uniforms, vertexShader: RIBBON_VERTEX, fragmentShader: RIBBON_FRAGMENT });
    this.dots = new THREE.ShaderMaterial({ ...INK, depthTest: false, uniforms: { ...uniforms, turns: { value: new THREE.Vector2(...turns) }, ends: { value: [new THREE.Vector2(from.x, from.y), new THREE.Vector2(to.x, to.y), new THREE.Vector2(9, 9)] } }, vertexShader: PLATE_VERTEX, fragmentShader: DOTS_FRAGMENT });
    const plate = new THREE.BufferGeometry(), corners: number[] = [];
    for (const [x, y] of [[-2, -2], [2, -2], [2, 2], [-2, 2]] as const) corners.push(...this.direction({ x, y }, this.at).toArray());
    plate.setAttribute('position', new THREE.BufferAttribute(new Float32Array(corners), 3)).setAttribute('uv', new THREE.BufferAttribute(new Float32Array([-2, -2, 2, -2, 2, 2, -2, 2]), 2)).setIndex([0, 1, 2, 0, 2, 3]);
    for (const m of [new THREE.Mesh(plate, this.dots), new THREE.Mesh(this.ribbon, this.paint)]) { m.frustumCulled = false; m.renderOrder = 8; this.object.add(m); }
  }

  direction(p: P, out: THREE.Vector3): THREE.Vector3 { return out.copy(this.seal).addScaledVector(this.right, p.x * SEAL_RADIUS).addScaledVector(this.up, p.y * SEAL_RADIUS); }
  /** Yönü mühür düzlemine izdüşürür; arkadaysa null. */
  project(d: THREE.Vector3): P | null {
    const along = d.dot(this.seal);
    return along < 0.3 ? null : { x: d.dot(this.right) / along / SEAL_RADIUS, y: d.dot(this.up) / along / SEAL_RADIUS };
  }
  cursor(p: P): void { (this.dots.uniforms.ends!.value as THREE.Vector2[])[2]!.set(p.x, p.y); }

  set(points: readonly P[]): void {
    const pos = this.ribbon.attributes.position as THREE.BufferAttribute, along = this.ribbon.attributes.along as THREE.BufferAttribute, n = Math.min(MOST, points.length);
    let run = 0, whole = 0;
    for (let i = 1; i < n; i++) whole += Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.y - points[i - 1]!.y);
    for (let i = 0; i < n; i++) {
      const p = points[i]!, a = points[Math.max(0, i - 2)]!, b = points[Math.min(n - 1, i + 2)]!;
      const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, quick = Math.min(1, len / 0.35), press = HALF_WIDTH * (1.25 - 0.6 * quick);
      if (i) run += Math.hypot(p.x - points[i - 1]!.x, p.y - points[i - 1]!.y);
      // Fırça değerken ve kalkarken incelir.
      const w = press * (0.12 + 0.88 * smooth(0, TAPER, Math.min(run, whole - run)));
      for (const side of [-1, 1]) {
        const k = i * 2 + (side > 0 ? 1 : 0);
        this.direction({ x: p.x - (dy / len) * w * side * 2.4, y: p.y + (dx / len) * w * side * 2.4 }, this.at).toArray(pos.array as Float32Array, k * 3);
        along.setXY(k, run, side);
      }
    }
    pos.needsUpdate = along.needsUpdate = true;
    this.ribbon.setDrawRange(0, Math.max(0, n - 1) * 6);
  }
  update(dt: number, bloom: number): void { this.paint.uniforms.time!.value += dt; this.paint.uniforms.bloom!.value = bloom; }
  dispose(): void { this.object.removeFromParent(); for (const m of this.object.children as THREE.Mesh[]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }
}

/** Elde tutulan yarım çizim: kamerayla birlikte durur, ortası saydamdır. */
export class Paper {
  readonly object: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  constructor() {
    this.object = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      ...INK, depthTest: false, uniforms: { rise: { value: 0 }, near: { value: 0 }, held: { value: 0 } }, vertexShader: PAPER_VERTEX, fragmentShader: PAPER_FRAGMENT,
    }));
    this.object.frustumCulled = false;
    this.object.renderOrder = 9;
  }
  set(rise: number, near: number, held: number): void { const u = this.object.material.uniforms; u.rise!.value = rise; u.near!.value = near; u.held!.value = held; }
  dispose(): void { this.object.removeFromParent(); this.object.geometry.dispose(); this.object.material.dispose(); }
}

const NOISE = /* glsl */ `
float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y); }`;
const AT_INFINITY = 'vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = vec4(p.xy, p.w * 0.99999, p.w);';
const RIBBON_VERTEX = `attribute vec2 along; varying vec2 vAlong; void main() { vAlong = along; ${AT_INFINITY} }`;
const PLATE_VERTEX = `varying vec2 vP; void main() { vP = uv; ${AT_INFINITY} }`;
const OUT = '#include <tonemapping_fragment>\n#include <colorspace_fragment>';
const RIBBON_FRAGMENT = /* glsl */ `
varying vec2 vAlong; uniform float time, bloom; ${NOISE}
void main() {
  float x = abs(vAlong.y), chalk = noise(vec2(vAlong.x * 60.0, vAlong.y * 7.0)), wobble = (noise(vec2(vAlong.x * 14.0, 3.0)) - 0.5) * 0.12;
  float core = smoothstep(0.42 + wobble, 0.24, x) * (0.72 + 0.4 * chalk), halo = exp(-x * x * 5.0) * (1.0 - x * x) * (0.28 + 0.4 * bloom);
  float spark = pow(noise(vec2(vAlong.x * 9.0 - time * 2.2, 1.0)), 4.0) * core;
  vec3 c = vec3(1.0, 0.87, 0.58) * (halo + core * 0.7) + vec3(1.0, 0.97, 0.88) * (core * (0.5 + 0.5 * bloom) + spark * 1.4);
  gl_FragColor = vec4(c, core * 0.4);
  ${OUT}
}`;
const DOTS_FRAGMENT = /* glsl */ `
varying vec2 vP; uniform vec2 ends[3], turns; uniform float time, bloom;
void main() {
  vec3 c = vec3(0.0);
  // Bütün çember soluk; eksik parça kesik kesik, üstünde baştan sona koşan bir ışık yolu gösterir.
  float turn = fract(atan(-vP.x, vP.y) / 6.2831853 + ${SEAL_TURN_SHIFT.toFixed(4)}), k = (turn - turns.x) / (turns.y - turns.x), off = abs(length(vP) - 1.0);
  float missing = step(0.0, k) * step(k, 1.0), dash = smoothstep(0.30, 0.22, abs(fract(turn * 72.0) - 0.5)), run = k - fract(time * 0.4) * 1.3;
  c += vec3(1.0, 0.93, 0.78) * smoothstep(0.016, 0.006, off) * mix(0.3, dash * 0.75, missing);
  c += vec3(1.0, 0.85, 0.5) * missing * exp(-off * off * 900.0) * smoothstep(-0.3, 0.0, run) * step(run, 0.0) * 1.1;
  for (int i = 0; i < 2; i++) {
    float d = length(vP - ends[i]), beat = 0.5 + 0.5 * sin(time * 2.6 + float(i) * 1.6);
    c += vec3(1.0, 0.85, 0.55) * (smoothstep(0.05, 0.02, d) + smoothstep(0.014, 0.0, abs(d - 0.085 - 0.03 * beat)) * 0.8 + exp(-d * d * 90.0) * 0.35);
  }
  float d = length(vP - ends[2]);
  c += vec3(1.0, 0.95, 0.8) * (smoothstep(0.03, 0.0, d) + exp(-d * d * 160.0) * 0.5);
  gl_FragColor = vec4(c * (1.0 - bloom), 0.0);
  ${OUT}
}`;
/** Kâğıdın yarı eni: üstündeki çember gökteki mühürle aynı boyda görünür. */
const HOOP = 0.72, DISTANCE = 1.2, PAPER_HALF = (SEAL_RADIUS * DISTANCE) / HOOP;
const PAPER_VERTEX = /* glsl */ `#define HALF ${PAPER_HALF.toFixed(4)}
varying vec2 vP; uniform float rise;
void main() { vP = position.xy; float k = 1.0 - pow(1.0 - rise, 3.0); vec2 p = position.xy * HALF + vec2(0.0, -1.1 * (1.0 - k)); float a = 0.35 * (1.0 - k); p = mat2(cos(a), sin(a), -sin(a), cos(a)) * p; gl_Position = projectionMatrix * vec4(p, -${DISTANCE.toFixed(1)}, 1.0); }`;
const PAPER_FRAGMENT = /* glsl */ `
varying vec2 vP; uniform float near, held; ${NOISE}
float hoop(float r, float at, float w) { return smoothstep(w, w * 0.3, abs(r - at)); }
void main() {
  float torn = (noise(vP * 7.0) - 0.5) * 0.09 + (noise(vP * 31.0) - 0.5) * 0.03, edge = max(abs(vP.x), abs(vP.y)) + torn;
  if (edge > 0.94) discard;
  float r = length(vP) / ${HOOP}, a = atan(vP.x, vP.y), half_ = smoothstep(-0.05, 0.05, vP.x + 0.04 * sin(vP.y * 9.0));
  float grain = noise(vP * vec2(26.0, 9.0)) * 0.6 + noise(vP * 60.0) * 0.4;
  float ink = (hoop(r, 1.0, 0.022) + hoop(r, 0.93, 0.012) + hoop(r, 0.42, 0.012) * 0.6 + smoothstep(0.02, 0.0, abs(fract(a * 3.8197) - 0.5) / 3.8 * r) * step(0.42, r) * step(r, 0.93) * 0.5) * mix(1.0, 0.18, half_) * (0.65 + 0.5 * grain);
  float sheer = smoothstep(1.1, 0.96, r);
  vec3 paper = mix(vec3(0.62, 0.40, 0.19), vec3(0.98, 0.76, 0.44), 0.3 * grain + 0.7 * noise(vP * 2.3 + 4.0)) * mix(0.5, 1.0, smoothstep(0.95, 0.78, edge));
  // Dörde katlanmış kâğıdın izleri.
  vec2 fold = abs(vP + 0.012 * noise(vP.yx * 5.0)); paper *= 1.0 - 0.28 * smoothstep(0.02, 0.0, min(fold.x, fold.y)) + 0.12 * smoothstep(0.05, 0.02, min(fold.x, fold.y));
  float cover = mix(0.8, 0.07, sheer);
  vec3 c = mix(paper * cover, vec3(0.20, 0.13, 0.16), clamp(ink * 0.85, 0.0, 1.0) * (1.0 - near * 0.8));
  c += vec3(1.0, 0.84, 0.5) * ink * (near * 0.3 + held * 0.55);
  gl_FragColor = vec4(c, max(cover, ink * 0.85));
  ${OUT}
}`;
