/** Asanın çözülüşü ve süzülen başın çizgileri, tek çizim çağrısı: sapın dibinden yükselen altın toz, ince mürekkep dumanı, halkanın çevresinde dönen üç fırça yayı. */
import { Color, CustomBlending, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import type { Element, Rng } from '../../contracts';
import { paintUniforms } from '../../render/uniforms';
import { heroGhost } from './material';

const COUNT = 200;
/** Tanelerden kaçta biri duman. */
const SMOKY = 4;
/** Ömür (sn), ilk hız ve saçılma (m/sn). */
const GOLD = { life: [0.55, 1.25], rise: [0.15, 0.7], out: 0.32 } as const, SMOKE = { life: [0.8, 1.5], rise: [0.18, 0.45], out: 0.1 } as const;
/** Sapın yarıçapı, m. */
const SHAFT = 0.03;
/** Yayların çizildiği karenin yarım boyu, m. */
const REACH = 0.26;
/** Elementin yaylara verdiği renk; büyü çemberlerinin tonuyla aynı ailedendir. */
const TINTS: Record<Element, Color> = { fire: new Color(0.95, 0.3, 0.05), frost: new Color(0.3, 0.68, 1), wind: new Color(0.5, 0.78, 0.22), storm: new Color(0.6, 0.34, 1.05) };
const PLAIN = new Color(0.9, 0.52, 0.14), TINT_RATE = 3;

const VERTEX = /* glsl */ `
attribute vec4 aFrom, aWay; attribute float aLife; uniform float uClock; uniform mat4 uRing; varying vec2 vAt; varying vec3 vKind; varying float vAge;
void main() {
  vAt = position.xy * 2.0; vKind = vec3(aLife, aWay.w, 0.0); vAge = 0.0; vec4 eye;
  if (aLife < 0.0) { vKind.z = 1.0; eye = viewMatrix * uRing * vec4(vAt * ${REACH.toFixed(2)}, 0.0, 1.0); }
  else {
    float t = uClock - aFrom.w, k = clamp(t / aLife, 0.0, 1.0), smoke = step(1.0, aWay.w), seed = fract(aWay.w) * 40.0, slow = (1.0 - exp(-2.2 * t)) / 2.2;
    vec3 p = aFrom.xyz + aWay.xyz * slow + vec3(sin(t * 3.1 + seed), 0.0, cos(t * 2.7 + seed * 1.7)) * 0.05 * t + vec3(0.0, 0.16 * t * t * smoke, 0.0);
    vAge = t < 0.0 || k >= 1.0 ? 1.0 : k; float grain = fract(seed * 7.3), size = mix(0.004 + 0.010 * grain * grain * grain, 0.06 + 0.13 * sqrt(k), smoke); float turn = mix(seed + t * 3.0, 0.35 * sin(seed) + 0.5 * t * cos(seed), smoke), c = cos(turn), s = sin(turn);
    vec2 q = vAt * mix(vec2(1.0, 0.45 + 0.4 * abs(sin(t * 5.0 + seed))), vec2(0.42, 1.15), smoke); eye = viewMatrix * vec4(p, 1.0); eye.xy += vec2(c * q.x - s * q.y, s * q.x + c * q.y) * size; if (vAge >= 1.0) eye = vec4(0.0, 0.0, 2.0, 1.0);
  }
  gl_Position = projectionMatrix * eye;
}`;
const FRAGMENT = /* glsl */ `
uniform float uTime, uArcs, uGhost; uniform vec3 uTint; varying vec2 vAt; varying vec3 vKind; varying float vAge;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
/** Kaligrafi yayı: başta ince, karnı dolu, kuyruğu kuru; x mürekkep, y ışık. */
vec2 stroke(float r, float ang, float at, float from, float sweep, float wide) {
  float run = fract((ang - from) / 6.28319) * 6.28319 / sweep; if (run > 1.0) return vec2(0.0);
  float body = wide * sin(3.14159 * pow(run, 0.7)) * (0.7 + 0.3 * noise(vec2(run * 9.0, from))), off = r - at + 0.012 * sin(run * 5.0 + from), px = fwidth(r), dry = smoothstep(0.12, 0.6, noise(vec2(run * 26.0, off * 160.0)) + 1.0 - run);
  return vec2(smoothstep(body * 1.9 + px, body * 0.7, abs(off)), smoothstep(body + px, body * 0.25, abs(off))) * dry;
}
void main() {
  vec4 c = vec4(0.0);
  if (vKind.z > 0.5) {
    float r = length(vAt), ang = atan(vAt.y, vAt.x); vec2 s = stroke(r, ang, 0.80, uTime * 0.42, 2.7, 0.034); s = max(s, stroke(r, ang, 0.70, 2.4 - uTime * 0.31, 1.8, 0.022)); s = max(s, stroke(r, ang, 0.91, 4.1 + uTime * 0.23, 1.3, 0.016));
    vec3 ink = vec3(0.03, 0.012, 0.02), light = mix(uTint * 0.75, vec3(1.1, 0.78, 0.36), s.y * s.y * 0.6); c = vec4(mix(ink * s.x * 0.7, light, s.y * 0.9), max(s.x * 0.7, s.y * 0.92)) * uArcs;
  } else if (vAge < 1.0) {
    float r = length(vAt), smoke = step(1.0, vKind.y), seed = fract(vKind.y) * 40.0;
    if (smoke < 0.5) { float k = smoothstep(1.0, 0.45, abs(vAt.x) + abs(vAt.y)) * (1.0 - vAge * vAge * vAge) * (0.7 + 0.3 * sin(vAge * 30.0 + seed)); c = vec4(mix(vec3(0.62, 0.22, 0.03), vec3(1.25, 0.78, 0.26), k) * k, k * 0.95); }
    else { vec2 w = vAt + vec2(0.34 * sin(vAt.y * 2.6 + seed + vAge * 3.0), 0.0); float hair = noise(vec2(w.x * 6.5 + seed, w.y * 1.1 - vAge * 1.6)) * 0.65 + noise(vec2(w.x * 15.0 - seed, w.y * 2.3)) * 0.35, a = smoothstep(0.44, 0.74, hair + 0.12 * (1.0 - r)) * smoothstep(0.95, 0.35, length(w * vec2(1.15, 1.0))) * smoothstep(0.0, 0.12, vAge) * pow(1.0 - vAge, 1.3) * 0.72; c = vec4(mix(vec3(0.012, 0.007, 0.022), vec3(0.055, 0.028, 0.05), hair) * a, a); } // mürekkep telleri
  }
  gl_FragColor = c * (1.0 - uGhost); if (gl_FragColor.a < 0.004) discard;
  #include <colorspace_fragment>
}`;

export class Fume {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  /** Yayların gücü, 0..1. */ arcs = 0;
  private clock = 0; private next = 1; private left = 0;
  private readonly tint = PLAIN.clone();

  constructor(private readonly rng: Rng) {
    const g = new InstancedBufferGeometry(), quad = new PlaneGeometry(1, 1); g.index = quad.index; g.setAttribute('position', quad.getAttribute('position')); g.instanceCount = COUNT;
    for (const [name, size] of [['aFrom', 4], ['aWay', 4], ['aLife', 1]] as const) g.setAttribute(name, new InstancedBufferAttribute(new Float32Array(COUNT * size), size).setUsage(DynamicDrawUsage));
    (g.getAttribute('aLife') as InstancedBufferAttribute).setX(0, -1);
    this.mesh = new Mesh(g, new ShaderMaterial({
      uniforms: { uClock: { value: 0 }, uRing: { value: new Matrix4() }, uArcs: { value: 0 }, uTint: { value: this.tint }, uTime: paintUniforms.uTime, uGhost: heroGhost }, vertexShader: VERTEX, fragmentShader: FRAGMENT,
      transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    }));
    this.mesh.name = 'asa-toz'; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 3;
  }
  /** Sapın `y` yüksekliğinden kopan bir tane; `staff` asanın dünya matrisi. */
  shed(staff: Matrix4, y: number): void {
    const { rng, next } = this, g = this.mesh.geometry, smoke = next % SMOKY === 0, by = smoke ? SMOKE : GOLD, turn = rng.range(0, Math.PI * 2), c = Math.cos(turn), s = Math.sin(turn), out = by.out * rng.range(0.3, 1), life = rng.range(by.life[0], by.life[1]);
    p.set(c * SHAFT, y, s * SHAFT).applyMatrix4(staff);
    const from = g.getAttribute('aFrom') as InstancedBufferAttribute, way = g.getAttribute('aWay') as InstancedBufferAttribute, lives = g.getAttribute('aLife') as InstancedBufferAttribute;
    from.setXYZW(next, p.x, p.y, p.z, this.clock); way.setXYZW(next, c * out, rng.range(by.rise[0], by.rise[1]), s * out, rng.range(0, 0.99) + (smoke ? 1 : 0)); lives.setX(next, life); from.needsUpdate = way.needsUpdate = lives.needsUpdate = true;
    this.left = Math.max(this.left, life); this.next = next + 1 < COUNT ? next + 1 : 1;
  }
  update(dt: number, element: Element | null, ring: Matrix4): void {
    const u = this.mesh.material.uniforms; this.clock += dt; this.left -= dt; this.tint.lerp(element ? TINTS[element] : PLAIN, 1 - Math.exp(-TINT_RATE * dt));
    u.uClock!.value = this.clock; u.uArcs!.value = this.arcs; (u.uRing!.value as Matrix4).copy(ring); this.mesh.visible = this.left > 0 || this.arcs > 0.01;
  }
  clear(): void { this.left = this.arcs = 0; this.mesh.visible = false; (this.mesh.geometry.getAttribute('aFrom') as InstancedBufferAttribute).array.fill(-1e3); this.mesh.geometry.getAttribute('aFrom').needsUpdate = true; }
  dispose(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
const p = new Vector3();
