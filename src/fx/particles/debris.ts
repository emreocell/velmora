/** Kalkıp düşen taş ve toprak parçaları. Yörünge doğarken çözülür: iniş anı ve yeri bellidir, tozu önceden sıraya konabilir. */
import * as THREE from 'three';
import type { Rng, Terrain } from '../../contracts';
import { NOISE2 } from './glsl';

export const GRAVITY = 16;
const FLIGHT_STEP = 1 / 40;
const MAX_FLIGHT = 6;
const BOUNCE = 0.28;

export interface Landing { x: number; y: number; z: number; time: number; size: number }

const CUTS = 13;

/** Küreyi rastgele düzlemlerle yontar: dışbükey, köşeli taş. */
const rockGeometry = (rng: Rng): THREE.BufferGeometry => {
  const g = new THREE.IcosahedronGeometry(1, 4), p = g.getAttribute('position') as THREE.BufferAttribute, v = new THREE.Vector3();
  const cuts = Array.from({ length: CUTS }, () => ({ normal: new THREE.Vector3(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)).normalize(), depth: rng.range(0.55, 0.8) }));
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); let r = 1;
    for (const c of cuts) { const k = c.normal.dot(v); if (k > 0.05) r = Math.min(r, c.depth / k); }
    v.multiplyScalar(r * 1.15); p.setXYZ(i, v.x * 1.15, v.y * 0.85, v.z);
  }
  g.computeVertexNormals(); return g;
};

/** Taşla birlikte dönen damarlı yüzey. */
const rockMaterial = (): THREE.MeshStandardMaterial => {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRock;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRock = position + float(gl_InstanceID) * 1.7;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vRock;${NOISE2}`).replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      float vein = fbm2(vRock.xy * 2.1 + vRock.z * 1.3) * .6 + noise2(vec2(vRock.x * 4. - vRock.z * 9., vRock.y * 11. + vRock.z * 3.)) * .4;
      diffuseColor.rgb *= mix(vec3(.38, .32, .34), vec3(1.25, 1.12, .92), smoothstep(.25, .72, vein));`);
  };
  return m;
};

export class Debris {
  readonly object: THREE.InstancedMesh;
  private readonly start: Float32Array; // x y z vx vy vz doğum iniş | sekme: x y z vx vy vz son boy
  private readonly spin: Float32Array;
  private count = 0;
  private time = 0;
  private settled = 0;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly axis = new THREE.Vector3();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly land: Landing = { x: 0, y: 0, z: 0, time: 0, size: 0 };

  constructor(readonly capacity: number, rng: Rng) {
    this.object = new THREE.InstancedMesh(rockGeometry(rng), rockMaterial(), capacity);
    this.object.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.object.castShadow = this.object.receiveShadow = true; this.object.frustumCulled = false; this.object.count = 0;
    this.object.setColorAt(0, new THREE.Color()); // renk kanalı baştan var olsun: sonradan eklenirse gölgelendirici yeniden derlenir
    this.start = new Float32Array(capacity * 16); this.spin = new Float32Array(capacity * 5);
  }

  /** Dönen nesne sonraki çağrıya kadar geçerlidir. Yer yoksa null. */
  throw(terrain: Terrain, x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, color: THREE.Color, rng: Rng): Landing | null {
    if (this.count === this.capacity) return null;
    const i = this.count++, d = this.start, o = i * 16, l = this.land;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz; d[o + 6] = this.time;
    const t1 = this.flight(terrain, x, y, z, vx, vy, vz, size);
    d[o + 7] = t1; d[o + 8] = x + vx * t1; d[o + 9] = y + vy * t1 - 0.5 * GRAVITY * t1 * t1; d[o + 10] = z + vz * t1;
    d[o + 11] = vx * 0.35; d[o + 12] = Math.min(4, (GRAVITY * t1 - vy) * BOUNCE); d[o + 13] = vz * 0.35;
    d[o + 14] = this.flight(terrain, d[o + 8]!, d[o + 9]! + 0.02, d[o + 10]!, d[o + 11]!, d[o + 12]!, d[o + 13]!, size); d[o + 15] = size;
    this.axis.set(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)).normalize(); this.spin.set([this.axis.x, this.axis.y, this.axis.z, rng.range(4, 13), rng.range(0, 6)], i * 5);
    this.settled = Math.max(this.settled, this.time + t1 + d[o + 14]! + 0.1);
    this.object.count = this.count; this.object.setColorAt(i, color); this.object.instanceColor!.needsUpdate = true;
    l.x = d[o + 8]!; l.y = d[o + 9]!; l.z = d[o + 10]!; l.time = t1; l.size = size;
    return l;
  }

  private flight(terrain: Terrain, x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number): number {
    let t = FLIGHT_STEP;
    while (t < MAX_FLIGHT && y + vy * t - 0.5 * GRAVITY * t * t > terrain.heightAt(x + vx * t, z + vz * t) + size * 0.25) t += FLIGHT_STEP;
    return t;
  }

  /** sink 0..1: sahne temizlenirken toprağa gömülür. */
  update(dt: number, sink = 0): void {
    this.time += dt; this.object.visible = this.count > 0 && sink < 1;
    if (!this.object.visible || (this.time > this.settled + 0.1 && sink === 0)) return;
    const d = this.start;
    for (let i = 0; i < this.count; i++) {
      const o = i * 16, r = i * 5, size = d[o + 15]!, age = this.time - d[o + 6]!, second = age > d[o + 7]!, b = second ? o + 8 : o, v = second ? o + 11 : o + 3;
      const t = second ? Math.min(age - d[o + 7]!, d[o + 14]!) : age;
      this.p.set(d[b]! + d[v]! * t, d[b + 1]! + d[v + 1]! * t - 0.5 * GRAVITY * t * t - sink * size, d[b + 2]! + d[v + 2]! * t);
      this.axis.fromArray(this.spin, r); this.q.setFromAxisAngle(this.axis, this.spin[r + 4]! + this.spin[r + 3]! * (second ? d[o + 7]! + t * 0.6 : t));
      this.object.setMatrixAt(i, this.m.compose(this.p, this.q, this.s.setScalar(size)));
    }
    this.object.instanceMatrix.needsUpdate = true;
  }

  clear(): void { this.count = this.object.count = 0; this.time = this.settled = 0; }

  dispose(): void { this.object.removeFromParent(); this.object.geometry.dispose(); (this.object.material as THREE.Material).dispose(); this.object.dispose(); }
}
