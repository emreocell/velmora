/** Çanların arasında yere tebeşirle çizilen sıra ve üçü çalınca yükselen akım: biri yerde, ikisi havada üç çizim çağrısı. */
import { BufferGeometry, CustomBlending, CylinderGeometry, DoubleSide, Float32BufferAttribute, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, Vector2, Vector3, type IUniform } from 'three';
import type { GameContext } from '../contracts';

/** Yer çiziminin yarı boyu, ağı ve yerden payı, m. */
const HALF = 30, CELLS = 60, LIFT = 0.12;
/** Akımın yarıçapı altta ve üstte; tepedeki halkanın yarıçapı, m. */
const DRAFT = { low: 3.4, high: 6 }, RING = 6.4;
/** Çizginin, akımın ve halkanın belirme hızı, 1/sn. */
const APPEAR = 0.9;
const COUNT = 3;
const PAINT = { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor } as const;

const toward = (from: number, to: number, step: number): number => (from < to ? Math.min(to, from + step) : Math.max(to, from - step));

export class ChimeMarks {
  private readonly ground = { spots: { value: Array.from({ length: COUNT }, () => new Vector2()) }, done: { value: 0 }, beat: { value: new Vector3() }, shown: { value: 0 }, clock: { value: 0 } };
  private readonly draft: { shown: IUniform<number>; clock: IUniform<number> } = { shown: { value: 0 }, clock: this.ground.clock };
  private readonly meshes: Mesh<BufferGeometry, ShaderMaterial>[];
  /** Halkanın merkezi. */ readonly top: Vector3;

  /** `centre` avlunun ortası; `spots` çanlar, çalınacakları sırayla. */
  constructor({ scene, terrain }: Pick<GameContext, 'scene' | 'terrain'>, centre: Vector3, spots: readonly Vector3[], rise: number) {
    this.top = centre.clone().setY(centre.y + rise);
    spots.forEach((p, i) => this.ground.spots.value[i]!.set(p.x - centre.x, p.z - centre.z));
    const floor = new PlaneGeometry(HALF * 2, HALF * 2, CELLS, CELLS).rotateX(-Math.PI / 2), p = floor.getAttribute('position');
    floor.setAttribute('at', new Float32BufferAttribute(Float32Array.from({ length: p.count * 2 }, (_, i) => (i % 2 ? p.getZ(i >> 1) : p.getX(i >> 1))), 2));
    for (let i = 0; i < p.count; i++) p.setY(i, terrain.heightAt(centre.x + p.getX(i), centre.z + p.getZ(i)) - centre.y + LIFT);
    const paint = (g: BufferGeometry, vertexShader: string, fragmentShader: string, uniforms: Record<string, IUniform>, y: number): Mesh<BufferGeometry, ShaderMaterial> => {
      const mesh = new Mesh(g, new ShaderMaterial({ ...PAINT, side: DoubleSide, forceSinglePass: true, vertexShader, fragmentShader, uniforms }));
      mesh.position.set(centre.x, y, centre.z); mesh.visible = false; mesh.renderOrder = 4;
      scene.add(mesh);
      return mesh;
    };
    const lines = paint(floor, FLOOR_VERTEX, FLOOR, this.ground, centre.y);
    Object.assign(lines.material, { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); lines.renderOrder = 2; lines.frustumCulled = false;
    this.meshes = [
      lines,
      paint(new CylinderGeometry(DRAFT.high, DRAFT.low, rise, 48, 1, true).translate(0, rise / 2, 0), VERTEX, COLUMN, this.draft, centre.y),
      paint(new PlaneGeometry(RING * 2, RING * 2).rotateX(-Math.PI / 2), VERTEX, HALO, this.draft, this.top.y),
    ];
  }
  /** Çalan ya da yankılanan çanın çizgisi parlar. */
  strike(turn: number): void { this.ground.beat.value.setComponent(turn, 1); }
  update(dt: number, lines: boolean, draft: boolean, done: number): void {
    const { ground, draft: air, meshes: [floor, column, halo] } = this, { beat } = ground, step = dt * APPEAR, fall = Math.exp(-dt * 1.6);
    ground.clock.value += dt; ground.done.value = done; beat.value.multiplyScalar(fall);
    ground.shown.value = toward(ground.shown.value, +lines, step); air.shown.value = toward(air.shown.value, +draft, step);
    floor!.visible = ground.shown.value > 0; column!.visible = halo!.visible = air.shown.value > 0;
  }
  dispose(): void { for (const m of this.meshes) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } }
}

const NOISE = /* glsl */ `
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y); }`;
const VERTEX = /* glsl */ `
varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FLOOR_VERTEX = /* glsl */ `
attribute vec2 at; varying vec2 vAt; void main() { vAt = at; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FLOOR = /* glsl */ `
varying vec2 vAt; uniform vec2 spots[${COUNT}]; uniform vec3 beat; uniform float done, shown, clock;
${NOISE}
float grain;
/** Kuruyan tebeşir: d çizgiye uzaklık, w yarı en, s boyunca kesik doku. */
float chalk(float d, float w, float s) { float px = fwidth(d) + 0.01, e = w * (0.75 + 0.5 * noise(vec2(s * 2.0, w * 90.0))); return smoothstep(e + px, e - px, abs(d)) * grain; }
void main() {
  // Taşa ve ota tutunan tebeşir tozu: iri kesik, ince tane.
  grain = (0.35 + 0.65 * smoothstep(0.28, 0.6, noise(vAt * 5.0))) * (0.45 + 0.55 * smoothstep(0.25, 0.7, noise(vAt * 24.0) * 0.6 + noise(vAt * vec2(61.0, 53.0)) * 0.4));
  float dull = 0.0, gold = 0.0, glow = 0.0;
  for (int i = 0; i < ${COUNT}; i++) {
    float k = float(i), rung = step(k + 0.5, done), next = step(abs(k - done), 0.5), hit = i == 0 ? beat.x : i == 1 ? beat.y : beat.z;
    // Sayı avluya bakan yandadır: çanın altından geçen de ortadan bakan da okur.
    vec2 inward = -normalize(spots[i]), across = vec2(-inward.y, inward.x), q = vAt - spots[i] - inward * 4.4; q += 0.1 * (noise(vAt * 1.6) - 0.5);
    float r = length(q), a = atan(q.y, q.x), line = max(chalk(r - 2.7, 0.1, a * 3.0 + k), 0.7 * chalk(r - 3.02, 0.05, a * 4.0 + k * 5.0));
    vec2 n = vec2(dot(q, across), dot(q, inward));
    for (int j = 0; j <= i; j++) { float x = n.x - (float(j) - k * 0.5) * 0.95 + n.y * 0.1; line = max(line, chalk(x, 0.14, n.y) * smoothstep(1.55, 1.35, abs(n.y))); }
    gold += line * max(rung, hit); dull += line * (1.0 - rung); glow += (rung * 0.25 + hit * 0.8) * smoothstep(3.0, 0.4, r);
    if (i < ${COUNT - 1}) {
      // Bu çandan ötekine savrulan rüzgâr: ortaya doğru kavislenen iki çizgi ve üstünde yürüyen ışık.
      vec2 u = spots[i] + inward * 7.6, v = spots[i + 1] - normalize(spots[i + 1]) * 7.6, d = v - u; float len = length(d); d /= len;
      float s = clamp(dot(vAt - u, d) / len, 0.0, 1.0), bow = sin(s * 3.1416), side = dot(vAt - u, vec2(-d.y, d.x)), on = step(0.001, s) * step(s, 0.999), off = side - bow * 2.2 - 0.25 * sin(s * 18.0);
      float path = on * max(chalk(off, 0.1, s * len) * step(0.18, fract(s * 9.0 + 0.1)), 0.6 * chalk(off - 0.55 * bow, 0.05, s * len) * step(0.4, fract(s * 5.0)));
      // Ok ucu sıradakini gösterir.
      vec2 tip = vAt - v; float back = -dot(tip, d); path = max(path, chalk(abs(dot(tip, vec2(-d.y, d.x))) - back * 0.6, 0.12, back * 3.0) * step(0.0, back) * step(back, 1.5));
      dull += path * (1.0 - rung); gold += path * rung; gold += path * exp(-abs(s - fract(clock * 0.35)) * 16.0) * step(k, done);
    }
  }
  float cover = min(1.0, dull + gold) * shown;
  gl_FragColor = vec4((vec3(0.96, 0.92, 0.82) * min(1.0, dull) * 0.85 + vec3(1.0, 0.72, 0.28) * (min(1.4, gold) * 1.5 + glow * 0.35)) * shown, cover * 0.85);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const COLUMN = /* glsl */ `
varying vec2 vUv; uniform float shown, clock;
${NOISE}
void main() {
  // Kıvrılarak tırmanan geniş fırça izleri, kıl kıl; açılırken aşağıdan yukarı dolar. Arka yüzü soluktur.
  const float LANES = 9.0;
  float y = vUv.y, wind = vUv.x * LANES + y * 2.6 + 0.12 * sin(y * 7.0 - clock * 1.3), x = fract(wind) - 0.5, lane = mod(floor(wind), LANES), seed = hash(vec2(lane, 3.0));
  float run = fract(y * (0.7 + seed * 0.4) - clock * (0.3 + seed * 0.18) + seed * 7.0), dash = smoothstep(0.0, 0.55, run) * smoothstep(1.0, 0.8, run);
  float w = (0.18 + 0.26 * seed) * dash, hair = smoothstep(0.32, 0.72, noise(vec2(x * 46.0 + seed * 90.0, y * 7.0 - clock * 2.2)));
  float stroke = smoothstep(w, w * 0.35, abs(x)) * dash * (0.18 + 0.82 * hair);
  float edge = smoothstep(0.0, 0.14, y) * smoothstep(1.0, 0.78, y) * smoothstep(y - 0.12, y + 0.02, shown * 1.15), c = (stroke * 0.8 + 0.035) * edge * (gl_FrontFacing ? 1.0 : 0.45);
  gl_FragColor = vec4(mix(vec3(1.0, 0.97, 0.88), vec3(1.0, 0.74, 0.32), 0.25 + 0.75 * seed) * c * 1.35, c * 0.6);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const HALO = /* glsl */ `
varying vec2 vUv; uniform float shown, clock;
${NOISE}
void main() {
  vec2 p = vUv * 2.0 - 1.0; float r = length(p) + 0.02 * (noise(p * 5.0 + clock * 0.3) - 0.5), a = atan(p.y, p.x), pulse = 0.85 + 0.15 * sin(clock * 2.6);
  float ring = smoothstep(0.055, 0.02, abs(r - 0.8)) * (0.6 + 0.4 * noise(vec2(a * 6.0, r * 40.0))), thin = smoothstep(0.018, 0.004, abs(r - 0.92)) * step(0.25, fract(a * 3.82 + clock * 0.12));
  float glow = smoothstep(0.35, 0.0, abs(r - 0.8)) * 0.3, c = (ring + thin * 0.8 + glow) * smoothstep(1.0, 0.95, r) * smoothstep(0.7, 1.0, shown) * pulse;
  gl_FragColor = vec4(vec3(1.0, 0.74, 0.3) * c * 1.7, min(1.0, c) * 0.5);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
