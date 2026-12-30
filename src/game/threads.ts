import * as THREE from 'three';
import { SEAL_RADIUS, SEAL_TURN_SHIFT } from '../core/seal';

/** Bir elden çıkan iplik, ipliğin parça sayısı, göğe varan ucun uzaklığı (m) ve çizginin yarı eni (piksel). */
const PER_HAND = 4, PARTS = 40, FAR = 260, HALF = 2.6;
const INK = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;

const VERTEX = /* glsl */ `
attribute vec4 way; attribute vec2 end; uniform vec3 hands[2], seal, right, up; uniform vec2 view; uniform float time; varying vec3 vRun;
vec3 along(float t) {
  vec3 from = hands[int(way.z)], sky = normalize(seal + (right * end.x + up * end.y) * ${SEAL_RADIUS.toFixed(3)}), to = cameraPosition + sky * ${FAR.toFixed(1)};
  float k = t * t * t, belly = sin(3.1416 * sqrt(t));
  vec3 p = mix(from, to, k);
  p.y -= belly * (0.16 + 0.05 * way.w); p += right * belly * (0.05 * sin(time * 1.1 + way.w * 2.4) + 0.05 * (way.w - 1.5));
  return p;
}
void main() {
  vec4 a = projectionMatrix * viewMatrix * vec4(along(way.x), 1.0), b = projectionMatrix * viewMatrix * vec4(along(way.x + 0.012), 1.0);
  vec2 d = normalize((b.xy / b.w - a.xy / a.w) * view + 1e-5), n = vec2(-d.y, d.x) * way.y * ${HALF.toFixed(1)} * 2.0 / view * (view.y / 900.0);
  a.xy += n * a.w * mix(1.3, 0.7, way.x);
  gl_Position = a; vRun = vec3(way.x, way.y, way.w + way.z * 4.0);
}`;
const FRAGMENT = /* glsl */ `
varying vec3 vRun; uniform float time, shown, bright;
void main() {
  float across = 1.0 - abs(vRun.y), core = smoothstep(0.35, 0.95, across), run = fract(vRun.x * 1.6 - time * 0.45 + vRun.z * 0.37);
  float drawn = smoothstep(shown * 1.15, shown * 1.15 - 0.15, vRun.x), pulse = exp(-pow((run - 0.5) * 9.0, 2.0));
  float a = drawn * (core * (0.5 + 0.5 * pulse + 0.4 * bright) + across * across * 0.16) * smoothstep(0.0, 0.02, vRun.x) * mix(1.0, 0.45, vRun.x);
  gl_FragColor = vec4(mix(vec3(1.0, 0.72, 0.26), vec3(1.0, 0.95, 0.76), core * (0.4 + 0.6 * pulse)) * a * 1.25, a * 0.45);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Oda'nın tuttuğu altın iplikler: iki elinden göğün çemberine gerilir. `turns` çemberde bağlandıkları pay. */
export class Threads {
  readonly object: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** Eller, dünyada: sol, sağ. */ readonly hands: readonly [THREE.Vector3, THREE.Vector3] = [new THREE.Vector3(), new THREE.Vector3()];

  constructor(private readonly ctx: { renderer: THREE.WebGLRenderer }, seal: THREE.Vector3, turns: readonly [number, number]) {
    const right = new THREE.Vector3().crossVectors(seal, THREE.Object3D.DEFAULT_UP).normalize(), up = new THREE.Vector3().crossVectors(right, seal), way: number[] = [], end: number[] = [], index: number[] = [];
    for (let hand = 0; hand < 2; hand++) for (let n = 0; n < PER_HAND; n++) {
      // Sol el çemberin solunu, sağ el sağını tutar.
      const k = (hand ? n : n + PER_HAND) / (PER_HAND * 2 - 1), a = (turns[0] + (turns[1] - turns[0]) * k - SEAL_TURN_SHIFT) * Math.PI * 2, base = way.length / 4;
      for (let i = 0; i <= PARTS; i++) for (const side of [-1, 1]) { way.push(i / PARTS, side, hand, n); end.push(-Math.sin(a), Math.cos(a)); }
      for (let i = 0; i < PARTS; i++) { const o = base + i * 2; index.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((way.length / 4) * 3), 3)).setAttribute('way', new THREE.BufferAttribute(new Float32Array(way), 4)).setAttribute('end', new THREE.BufferAttribute(new Float32Array(end), 2)).setIndex(index);
    this.object = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...INK, uniforms: { hands: { value: this.hands }, seal: { value: seal }, right: { value: right }, up: { value: up }, view: { value: new THREE.Vector2(1600, 900) }, time: { value: 0 }, shown: { value: 0 }, bright: { value: 0 } }, vertexShader: VERTEX, fragmentShader: FRAGMENT }));
    this.object.frustumCulled = false; this.object.renderOrder = 7;
  }
  /** `shown` elden göğe uzanan pay, `bright` çember kapanınca parlaması; 0..1. */
  update(dt: number, shown: number, bright: number): void {
    const u = this.object.material.uniforms;
    u.time!.value += dt; u.shown!.value = shown; u.bright!.value = bright;
    this.ctx.renderer.getDrawingBufferSize?.(u.view!.value as THREE.Vector2);
  }
  dispose(): void { this.object.removeFromParent(); this.object.geometry.dispose(); this.object.material.dispose(); }
}
