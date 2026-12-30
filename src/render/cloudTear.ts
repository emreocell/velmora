/** Bulutun içinden geçerken gövdenin yırttığı duman: dünyada duran teller, uçuş yönünde uzar ve gövdenin çevresinden iki yana açılır. */
import { DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, type Scene, ShaderMaterial, Vector3, Vector4 } from 'three';
import type { Rng } from '../contracts';
import { paintUniforms } from './uniforms';

/** Tellerin dağıldığı küpün kenarı (m), gövdenin kameradan uzaklığı, sayılan en yüksek hız (m/s). */
const COUNT = 44, SPAN = 46, BODY = 6, FASTEST = 60, EASE = 5;

const VERTEX = /* glsl */`
attribute vec4 aSeed; uniform vec3 uBody; uniform vec4 uFly; varying vec2 vQ; varying float vA, vSeed;
void main(){
  vec3 v = uFly.xyz, rel = (fract(aSeed.xyz - cameraPosition / ${SPAN.toFixed(1)}) - .5) * ${SPAN.toFixed(1)} + v * 9., at = rel - uBody;
  float along = dot(at, v), passed = smoothstep(7., -9., along); vec3 out_ = at - v * along; float r = length(out_) + 1e-3;
  out_ *= sqrt(r * r + 14. * passed) / r;
  vec3 p = uBody + v * along + out_, side = normalize(cross(v, normalize(p) + 1e-4));
  float tear = 1. - .5 * passed, wide = (1.1 + 3.2 * aSeed.w) * tear;
  p += v * position.x * (3. + uFly.w * .26) * (1. + passed) + side * position.y * wide;
  vQ = position.xy + .5; vSeed = aSeed.w;
  vA = smoothstep(${(SPAN / 2).toFixed(1)}, ${(SPAN / 4).toFixed(1)}, length(rel - v * 9.)) * smoothstep(1.6, 5., length(p)) * (.35 + .65 * passed);
  gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * p, 1.);
}`;
const FRAGMENT = /* glsl */`
varying vec2 vQ; varying float vA, vSeed; uniform sampler2D uBrush; uniform vec3 uMilk; uniform float uAmount;
void main(){
  float hair = texture2D(uBrush, vec2(vQ.x * .4 + vSeed * 7., vQ.y * .35 + vSeed * 3.)).r, body = 1. - abs(vQ.y * 2. - 1.);
  float a = smoothstep(.2, 1., body + (hair - .5) * .9) * smoothstep(0., .3, vQ.x) * smoothstep(1., .55, vQ.x);
  gl_FragColor = vec4(mix(uMilk * vec3(.74, .67, .88), uMilk * 1.2, smoothstep(.25, .75, hair * .7 + body * .3)), a * vA * uAmount * .62);
}`;

export class CloudTear {
  private readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly fly = new Vector4(0, 0, -1, 0);
  private readonly body = new Vector3();
  private readonly last = new Vector3();
  private readonly step = new Vector3();
  private settled = false;

  constructor(private readonly scene: Scene, rng: Rng, milk: { value: unknown }) {
    const g = new InstancedBufferGeometry().copy(new PlaneGeometry(1, 1) as unknown as InstancedBufferGeometry);
    g.setAttribute('aSeed', new InstancedBufferAttribute(Float32Array.from({ length: COUNT * 4 }, () => rng.next()), 4)); g.instanceCount = COUNT;
    this.mesh = new Mesh(g, new ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: DoubleSide,
      uniforms: { ...paintUniforms, uBody: { value: this.body }, uFly: { value: this.fly }, uMilk: milk, uAmount: { value: 0 } },
    }));
    this.mesh.name = 'bulut teli'; this.mesh.frustumCulled = false; this.mesh.renderOrder = 44; this.mesh.visible = false;
    scene.add(this.mesh);
  }

  /** inside 0..1 bulutun içinde olma payı; forward kameranın baktığı yön. */
  update(eye: Vector3, forward: Vector3, inside: number, dt: number): void {
    const speed = this.settled && dt > 0 ? Math.min(FASTEST, this.step.subVectors(eye, this.last).length() / dt) : 0, k = 1 - Math.exp(-EASE * dt), f = this.fly;
    this.last.copy(eye); this.settled = true;
    if (speed > 0.5) this.step.normalize(); else this.step.copy(forward);
    f.x += (this.step.x - f.x) * k; f.y += (this.step.y - f.y) * k; f.z += (this.step.z - f.z) * k; f.w += (speed - f.w) * k;
    const size = Math.hypot(f.x, f.y, f.z) || 1; f.x /= size; f.y /= size; f.z /= size;
    this.body.copy(forward).multiplyScalar(BODY);
    this.mesh.visible = inside > 0.02; this.mesh.material.uniforms.uAmount!.value = inside * (0.35 + 0.65 * Math.min(1, f.w / 14));
  }

  reset(): void { this.settled = false; this.fly.w = 0; }
  dispose(): void { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
