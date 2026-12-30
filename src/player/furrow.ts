import { BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Mesh, ShaderMaterial, Vector3 } from 'three';
import { SprayWalls } from '../fx/flight/spray';
import { clamp } from './maths';

/** Örnek sayısı, araları (m), ömür (sn), doğduğu yarı en, bir saniyede açıldığı en ve su üstündeki payı (m). */
const POINTS = 48, GAP = 1.3, LIFE = 2.2, NARROW = 0.3, SPREAD = 3.4, ABOVE = 0.05;
/** Su, uçanın bu kadar ilerisinde açılmaya başlar (sn); yarık böylece kadrajda gövdenin altında durur. */
const LEAD = 0.14;
/** Bulutta açılan yarık: daha geniş, kabarık ve mor gölgeli. */
const CLOUD = { narrow: 0.7, spread: 6.5, above: 0.5 };
const front = new Vector3();

interface Point { p: Vector3; /** Yana bakan yön. */ x: number; z: number; age: number; power: number; /** Baştan beri alınan yol, desen için. */ along: number }

/** Suya değecek gibi uçanın arkasında açılan köpük yarığı: kolları belirgin, içi seyrek. Sabit havuz. */
export class Furrow {
  readonly mesh: Mesh;
  private readonly shape = new BufferGeometry();
  private readonly paint = new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: DoubleSide, uniforms: { cloud: { value: 0 } } });
  /** Yenisi başta; `power` 0 olan nokta izi keser. */
  private readonly points = Array.from({ length: POINTS }, (): Point => ({ p: new Vector3(), x: 0, z: 0, age: LIFE, power: 0, along: 0 }));
  private run = 0;
  private readonly walls: SprayWalls | null;

  constructor(private readonly cloud = false) {
    this.walls = cloud ? null : new SprayWalls(POINTS);
    this.paint.uniforms.cloud!.value = cloud ? 1 : 0;
    this.shape.setAttribute('position', new BufferAttribute(new Float32Array(POINTS * 6), 3).setUsage(DynamicDrawUsage));
    this.shape.setAttribute('foam', new BufferAttribute(new Float32Array(POINTS * 8), 4).setUsage(DynamicDrawUsage));
    const index: number[] = [];
    for (let i = 0; i < POINTS - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    this.shape.setIndex(index);
    this.mesh = new Mesh(this.shape, this.paint);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    if (this.walls) this.mesh.add(this.walls.mesh);
    this.reset();
  }

  /** `level` su yüzü, `power` 0..1 suya yakınlık; 0 iken yeni iz bırakmaz, eskisi söner. */
  update(dt: number, from: Vector3, flow: Vector3, level: number, power: number): void {
    const at = front.copy(from).addScaledVector(flow, this.cloud ? 0 : LEAD), pts = this.points, head = pts[0]!, last = pts[1]!;
    for (const p of pts) p.age += dt;
    const gone = Math.hypot(at.x - last.p.x, at.z - last.p.z);
    // En baştaki nokta uçanın altında gezer; yeterince uzaklaşınca yerinde kalır.
    if (gone >= GAP && (power > 0 || last.power > 0)) { this.run += Math.min(gone, GAP * 2); pts.unshift(pts.pop()!); this.place(head, at, flow, level, power, 0); }
    this.place(pts[0]!, at, flow, level, power, Math.min(GAP, Math.hypot(at.x - pts[1]!.p.x, at.z - pts[1]!.p.z)));
    this.draw();
  }

  reset(): void {
    this.run = 0;
    for (const p of this.points) { p.age = LIFE; p.power = 0; }
    this.shape.setDrawRange(0, 0);
  }
  dispose(): void { this.walls?.dispose(); this.shape.dispose(); this.paint.dispose(); }

  private place(point: Point, at: Vector3, flow: Vector3, level: number, power: number, ahead: number): void {
    const flat = Math.hypot(flow.x, flow.z) || 1;
    point.p.set(at.x, power > 0 ? level + (this.cloud ? CLOUD.above : ABOVE) : point.p.y, at.z);
    point.x = -flow.z / flat; point.z = flow.x / flat;
    // Karekök: su birkaç metre yukarıdan geçeni de duyar.
    point.age = 0; point.power = Math.sqrt(power); point.along = this.run + ahead;
  }

  private draw(): void {
    const pos = this.shape.attributes.position as BufferAttribute, foam = this.shape.attributes.foam as BufferAttribute;
    let alive = 0;
    for (let i = 0; i < POINTS; i++) {
      const { p, x, z, age, power, along } = this.points[i]!, w = this.cloud ? CLOUD.narrow + CLOUD.spread * Math.sqrt(age) : NARROW + SPREAD * Math.sqrt(age), k = clamp(age / LIFE, 0, 1);
      pos.setXYZ(i * 2, p.x + x * w, p.y, p.z + z * w);
      pos.setXYZ(i * 2 + 1, p.x - x * w, p.y, p.z - z * w);
      foam.setXYZW(i * 2, 1, along, k, power);
      foam.setXYZW(i * 2 + 1, -1, along, k, power);
      this.walls?.set(i, p.x, p.y, p.z, x, z, w, age, power, along);
      if (power > 0 && k < 1) alive = i + 1;
    }
    this.walls?.show(alive);
    this.mesh.visible = alive > 1;
    this.shape.setDrawRange(0, Math.max(0, alive - 1) * 6);
    pos.needsUpdate = foam.needsUpdate = true;
  }
}

const VERTEX = /* glsl */ `
attribute vec4 foam; varying vec4 vFoam;
void main() { vFoam = foam; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
const FRAGMENT = /* glsl */ `
varying vec4 vFoam; uniform float cloud;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y); }
void main() {
  float across = abs(vFoam.x), age = vFoam.z, side = vFoam.x * sqrt(age + 0.004) * 5.0;
  float n = noise(vec2(side * 3.0, vFoam.y * 0.8)) * 0.55 + noise(vec2(side * 8.0, vFoam.y * 2.1 + 7.0)) * 0.45;
  // Kollar kenarda; ortadaki çalkantı çabuk söner.
  float arm = smoothstep(0.3, 0.86, across) * smoothstep(1.0, 0.88, across), churn = (1.0 - smoothstep(0.0, 0.6, across)) * exp(-age * 9.0);
  float body = arm * (1.0 - 0.5 * age) + churn * 0.9;
  float a = smoothstep(0.0, 0.22, n - 1.0 + body * 0.78) * smoothstep(1.0, 0.45, age) * vFoam.w;
  if (a < 0.01 && cloud < 0.5) discard;
  // Bulutta ortası mor bir oluk, kolları ışık alan kabartıdır.
  vec3 trench = mix(vec3(0.46, 0.46, 0.68), vec3(1.0, 0.93, 0.86), smoothstep(0.25, 0.85, across + (n - 0.5) * 0.5));
  gl_FragColor = mix(vec4(mix(vec3(0.55, 0.70, 0.82), vec3(1.0, 0.95, 0.88), n), a * 0.8), vec4(trench, smoothstep(1.0, 0.7, across + (n - 0.5) * 0.4) * smoothstep(1.0, 0.3, age) * vFoam.w * 0.75), cloud);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
