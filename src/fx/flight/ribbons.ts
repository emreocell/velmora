/** El ve ayak ucundan arkaya kalan boyalı şeritler: incelir, kalınlaşır, kılları ayrılarak kurur. Soğuk kenarı beyaz çekirdeği parlak tarlada da okutur. */
import { BufferGeometry, DoubleSide, ShaderMaterial, Vector3, type BufferAttribute, type Mesh } from 'three';
import { airy, BRISTLE, FINISH, moving } from './brush';

const POINTS = 46, STEP = 1 / 60;
/** Başta ve en kalın yerinde yarı en, m; en kalın yerin baştan payı. */
const THIN = 0.008, WIDE = 0.075, BELLY = 0.22;
/** İz bu uzaklıkta tam kalınlıktadır; kameraya yaklaşan parçası incelir ki ışık çubuğuna dönmesin, m. */
const FULL = 7;
/** Bırakılan iz havada kıvrılır: kuyruğunda ulaştığı savrulma, m. */
const CURL = 0.42;
/** Kopuk iz: bir adımda bundan uzağa sıçrayan el yeni şerit başlatır, m. */
const BREAK = 4;

const side = new Vector3(), view = new Vector3(), run = new Vector3();

class Strand {
  readonly points = Array.from({ length: POINTS }, () => ({ p: new Vector3(), power: 0, along: 0 }));
  along = 0;
  push(at: Vector3, power: number): void {
    const last = this.points[0]!, gone = last.p.distanceTo(at);
    if (gone > BREAK) this.clear();
    this.along += Math.min(gone, BREAK);
    const p = this.points.pop()!;
    p.p.copy(at); p.power = power; p.along = this.along;
    this.points.unshift(p);
  }
  clear(): void { for (const p of this.points) p.power = 0; }
}

export class Ribbons {
  readonly mesh: Mesh;
  private readonly shape = new BufferGeometry();
  private readonly paint = new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: DoubleSide, uniforms: { gold: { value: 0 } } });
  private readonly strands: Strand[];
  private clock = 0;

  constructor(count: number) {
    this.strands = Array.from({ length: count }, () => new Strand());
    this.shape.setAttribute('position', moving(count * POINTS * 2, 3));
    this.shape.setAttribute('ink', moving(count * POINTS * 2, 4));
    const index: number[] = [];
    for (let s = 0; s < count; s++) for (let i = 0; i < POINTS - 1; i++) { const k = (s * POINTS + i) * 2; index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); }
    this.shape.setIndex(index);
    this.mesh = airy(this.shape, this.paint, 5);
  }

  /** `tips` uçların dünya yeri, `powers` 0..1 boya; `gold` 0..1 altın ışık. */
  update(dt: number, tips: readonly Vector3[], powers: readonly number[], eye: Vector3, gold: number): void {
    this.paint.uniforms.gold!.value = gold;
    this.clock = Math.min(this.clock + dt, STEP * 4);
    for (; this.clock >= STEP; this.clock -= STEP) this.strands.forEach((s, i) => s.push(tips[i]!, powers[i]!));
    const pos = this.shape.attributes.position as BufferAttribute, ink = this.shape.attributes.ink as BufferAttribute;
    let alive = false;
    this.strands.forEach((s, k) => {
      if (s.points[0]!.power > 0) s.points[0]!.p.copy(tips[k]!);
      for (let i = 0; i < POINTS; i++) {
        const { p, power, along } = s.points[i]!, t = i / (POINTS - 1), n = (k * POINTS + i) * 2;
        run.subVectors(s.points[Math.max(0, i - 1)]!.p, s.points[Math.min(POINTS - 1, i + 1)]!.p);
        side.crossVectors(run, view.subVectors(eye, p));
        const far = view.length(), belly = Math.sin(Math.min(1, t / BELLY) * Math.PI * 0.5) * (1 - t * t), swell = 0.75 + 0.35 * Math.sin(along * 0.42 + k * 2) + 0.18 * Math.sin(along * 1.13);
        const w = (THIN + WIDE * belly * swell * power) * far / FULL, len = side.length();
        side.multiplyScalar(len > 1e-5 ? 1 / len : 0);
        const age = t * (2 - t), sway = CURL * age * (Math.sin(along * 0.47 + k * 2.4) + 0.5 * Math.sin(along * 1.07 + k)), rise = CURL * 0.7 * age * Math.sin(along * 0.61 + k * 1.7);
        const x = p.x + side.x * sway, y = p.y + side.y * sway + rise, z = p.z + side.z * sway;
        side.multiplyScalar(w);
        pos.setXYZ(n, x + side.x, y + side.y, z + side.z);
        pos.setXYZ(n + 1, x - side.x, y - side.y, z - side.z);
        ink.setXYZW(n, 1, along + k * 37, t, power);
        ink.setXYZW(n + 1, -1, along + k * 37, t, power);
        alive ||= power > 0.01;
      }
    });
    this.mesh.visible = alive;
    pos.needsUpdate = ink.needsUpdate = true;
  }
  reset(): void { for (const s of this.strands) s.clear(); this.mesh.visible = false; }
  dispose(): void { this.shape.dispose(); this.paint.dispose(); }
}

const VERTEX = /* glsl */ `
attribute vec4 ink; varying vec4 vInk; varying float vNear;
void main() { vInk = ink; vec4 mv = viewMatrix * vec4(position, 1.0); vNear = smoothstep(1.2, 4.6, -mv.z); gl_Position = projectionMatrix * mv; }`;
const FRAGMENT = /* glsl */ `
varying vec4 vInk; varying float vNear; uniform float gold;
${BRISTLE}
void main() {
  float across = abs(vInk.x), t = vInk.z;
  float hair = bristle(vInk.y, vInk.x + 3.0, mix(0.12, 0.62, t * t + across * 0.22));
  float core = smoothstep(0.95, 0.35, across + (noise(vec2(vInk.y * 0.9, vInk.x * 2.0)) - 0.5) * 0.5);
  vec3 shade = mix(vec3(0.30, 0.40, 0.62), vec3(0.62, 0.30, 0.10), gold), light = mix(vec3(0.98, 0.97, 0.92), vec3(1.0, 0.84, 0.46), gold);
  // Fırça havada yer yer kalkar.
  float lift = mix(1.0, smoothstep(0.2, 0.5, noise(vec2(vInk.y * 0.33, 4.0)) + 0.12 * vInk.x), smoothstep(0.08, 0.4, t));
  float a = hair * lift * smoothstep(1.0, 0.8, across) * smoothstep(1.0, 0.35, t) * smoothstep(0.0, 0.03, t) * min(1.0, vInk.w * 1.3) * vNear;
  if (a < 0.01) discard;
  gl_FragColor = vec4(mix(shade, light, core), a * mix(0.55, 0.95, core));
  ${FINISH}
}`;
