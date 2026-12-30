/** Yükleme boyunca topraktan kopup ağır ağır yükselen köşeli taşlar; bırakılınca oldukları yerde ufalır. */
import * as THREE from 'three';
import type { Rng } from '../../contracts';
import type { Part } from '../../fx/lanes';
import { NOISE2 } from '../../fx/particles/glsl';
import type { Act } from '../act';
import { TAU, ramp } from '../kit';

const COUNT = 16;
const CUTS = 9;
/** Bir taşın yerden kalkıp tepede ufalana dek süresi, sn */
const LIFE = 1.5;
const TINT = new THREE.Color('#6a4a3c');

/** Küreyi düzlemlerle yontar; normaller yumuşak kalır, köşeyi boya damarı kırar. */
const carve = (rng: Rng): THREE.BufferGeometry => {
  const g = new THREE.IcosahedronGeometry(1, 3), p = g.getAttribute('position') as THREE.BufferAttribute, v = new THREE.Vector3();
  const cuts = Array.from({ length: CUTS }, () => ({ normal: new THREE.Vector3(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)).normalize(), depth: rng.range(0.45, 0.75) }));
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); let r = 1; for (const c of cuts) { const k = c.normal.dot(v); if (k > 0.05) r = Math.min(r, c.depth / k); } v.multiplyScalar(r); p.setXYZ(i, v.x * 0.8, v.y * 1.25, v.z * 0.8); }
  g.computeVertexNormals(); return g;
};
/** Alttan gelen ışık taşın karnını yakar. */
const stone = (): THREE.MeshStandardMaterial => {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, color: TINT });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRock;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRock = position + float(gl_InstanceID) * 1.7;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vRock;${NOISE2}`).replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(vec3(.4, .32, .36), vec3(1.5, 1.2, .9), smoothstep(.3, .7, fbm2(vRock.xy * 1.9 + vRock.z * 1.4)));');
  };
  return m;
};

interface Stone { angle: number; far: number; high: number; size: number; born: number; roll: number }
export class Floaters implements Part {
  readonly object: THREE.InstancedMesh;
  /** Taşların çevresinde yükseldiği yer */
  readonly center = new THREE.Vector3();
  private time = 0;
  /** Kaçıncı saniyeden sonra yeni taş kalkmaz */
  until = 0;
  private stones: Stone[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();

  constructor(rng: Rng) { this.object = new THREE.InstancedMesh(carve(rng), stone(), COUNT); this.object.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.object.castShadow = true; this.object.frustumCulled = false; this.object.count = 0; }

  /** Taşlar `from` ile `to` saniyeleri arasında sırayla kopar. */
  raise(rng: Rng, from: number, to: number): void {
    this.stones = Array.from({ length: COUNT }, (_, i) => ({ angle: (i / COUNT) * TAU * 3 + rng.range(-0.4, 0.4), far: rng.range(1.5, 3), high: rng.range(0.5, 2.1), size: 0.05 + 0.09 * rng.next() ** 2, born: from + (i / COUNT) * (to - from), roll: rng.range(0, TAU) })); this.object.count = COUNT;
  }
  update(dt: number): void {
    this.time += dt; this.object.visible = this.stones.length > 0; if (!this.object.visible) return;
    this.stones.forEach((s, i) => {
      const age = this.time - s.born, k = Math.max(0, (age % LIFE) / LIFE), born = this.time - k * LIFE, alive = age > 0 && born < this.until ? ramp(k, 0, 0.12) * (1 - ramp(k, 0.8, 1)) * (1 - ramp(this.time, this.until, this.until + 0.3)) : 0, turn = s.angle + k * 0.9;
      this.p.set(Math.cos(turn) * s.far, s.high * (1 - (1 - k) ** 2) - 0.05, Math.sin(turn) * s.far).add(this.center); this.q.setFromEuler(this.e.set(s.roll + k * 2.2, s.roll * 2 + k * 1.4, k)); this.object.setMatrixAt(i, this.m.compose(this.p, this.q, this.s.setScalar(s.size * alive)));
    });
    this.object.instanceMatrix.needsUpdate = true;
  }
  clear(): void { this.time = this.until = 0; this.stones = []; this.object.count = 0; this.object.visible = false; }
  dispose(): void { this.object.removeFromParent(); this.object.geometry.dispose(); (this.object.material as THREE.Material).dispose(); this.object.dispose(); }
}
export const floaters = (a: Act): Floaters => a.take('floaters', () => new Floaters(a.ctx.rng.fork('floaters')));
