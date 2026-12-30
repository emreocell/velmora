/** Suyu sıyırarak uçanın iki yanında kalkan su perdesi: yükselir, dışa devrilir, damla damla dağılır. */
import { BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Mesh, ShaderMaterial } from 'three';
import { BRISTLE, FINISH } from './brush';

/** Perdenin boyu (m), dışa devrilişi (m) ve ömrü (sn). */
const TALL = 2.1, LEAN = 2.2, LIFE = 0.6;
/** Nokta başına iki yanda dip ve tepe. */
const CORNERS = 4;

export class SprayWalls {
  readonly mesh: Mesh;
  private readonly shape = new BufferGeometry();
  private readonly paint = new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: DoubleSide });
  private readonly pos: BufferAttribute;
  private readonly look: BufferAttribute;

  constructor(points: number) {
    this.pos = new BufferAttribute(new Float32Array(points * CORNERS * 3), 3).setUsage(DynamicDrawUsage);
    this.look = new BufferAttribute(new Float32Array(points * CORNERS * 4), 4).setUsage(DynamicDrawUsage);
    this.shape.setAttribute('position', this.pos); this.shape.setAttribute('look', this.look);
    const index: number[] = [];
    for (let i = 0; i < points - 1; i++) for (const side of [0, 2]) {
      const a = i * CORNERS + side, b = a + CORNERS;
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
    this.shape.setIndex(index);
    this.mesh = new Mesh(this.shape, this.paint);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 4;
  }

  /** `x, z` yana bakan yön, `wide` izin o noktadaki yarı eni, `along` yol boyunca desen yeri. */
  set(i: number, px: number, py: number, pz: number, x: number, z: number, wide: number, age: number, power: number, along: number): void {
    const k = Math.min(1, age / LIFE), rise = TALL * power * 1.9 * Math.sqrt(k) * (1 - k) + 0.02, out = wide + LEAN * k * power;
    for (let c = 0; c < CORNERS; c++) {
      const side = c < 2 ? 1 : -1, top = c % 2, reach = side * (top ? out : wide * 0.85);
      this.pos.setXYZ(i * CORNERS + c, px + x * reach, py + top * rise, pz + z * reach);
      this.look.setXYZW(i * CORNERS + c, top, along + side * 40, k, power);
    }
  }
  /** Yaşayan ilk `points` noktayı çizer. */
  show(points: number): void {
    this.shape.setDrawRange(0, Math.max(0, points - 1) * 12);
    this.pos.needsUpdate = this.look.needsUpdate = true;
  }
  dispose(): void { this.shape.dispose(); this.paint.dispose(); }
}

const VERTEX = /* glsl */ `
attribute vec4 look; varying vec4 vLook;
void main() { vLook = look; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
const FRAGMENT = /* glsl */ `
varying vec4 vLook;
${BRISTLE}
void main() {
  float up = vLook.x, age = vLook.z;
  // Dipte dolgun su, tepede parmak parmak ayrılan köpük; yaşlandıkça seyrelir.
  float n = noise(vec2(vLook.y * 1.9, up * 1.2 - age * 2.0)) * 0.45 + noise(vec2(vLook.y * 5.0, up * 2.6 - age * 4.0)) * 0.33 + noise(vec2(vLook.y * 13.0, up * 9.0 - age * 9.0)) * 0.22;
  float body = 1.12 - up * 0.92 - age * 0.7;
  float a = smoothstep(0.0, 0.12, n - 1.0 + body) * smoothstep(0.0, 0.06, age) * smoothstep(0.0, 0.3, vLook.w);
  if (a < 0.01) discard;
  vec3 deep = vec3(0.34, 0.56, 0.72), lit = vec3(1.0, 0.97, 0.9);
  gl_FragColor = vec4(mix(deep, lit, smoothstep(0.1, 0.75, up + (n - 0.5) * 0.9)), a * 0.85);
  ${FINISH}
}`;
