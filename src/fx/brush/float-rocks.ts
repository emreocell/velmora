/** Havada dönen ve asılı kalan kayalar: sarmal yörüngede yükselir, bırakılınca hızıyla düşer. */
import * as THREE from 'three';
import type { Rng } from '../../contracts';
import type { Part } from '../lanes';
import { NOISE2 } from '../particles/glsl';

const CUTS = 11;
const VARIANT = 1.7;
const GROW_SECONDS = 0.18;
const SINK_SECONDS = 0.5;

/** Yontulmuş taş; köşeleri yumuşak ki ışık yüzeyde kaysın. */
const geometry = (rng: Rng): THREE.BufferGeometry => {
  const g = new THREE.IcosahedronGeometry(1, 5), p = g.getAttribute('position') as THREE.BufferAttribute, v = new THREE.Vector3(), n = new THREE.Vector3();
  const cuts = Array.from({ length: CUTS }, () => ({ normal: new THREE.Vector3(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)).normalize(), depth: rng.range(0.5, 0.78) })), normals = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); let r = 1; n.copy(v).multiplyScalar(0.25);
    for (const c of cuts) { const k = c.normal.dot(v); if (k > 0.05 && c.depth / k < r) { r = c.depth / k; n.copy(v).multiplyScalar(0.25).add(c.normal); } }
    n.normalize().toArray(normals, i * 3); p.setXYZ(i, v.x * r * 1.3, v.y * r * 0.9, v.z * r);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(normals, 3)); return g;
};
const material = (): THREE.MeshStandardMaterial => {
  const m = new THREE.MeshStandardMaterial({ roughness: 1 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRock;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvRock = position + float(gl_InstanceID) * ${VARIANT};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vRock;${NOISE2}`).replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      float daub = noise2(vRock.xy * vec2(3., 9.) + vRock.z * 4.) * .5 + fbm2(vRock.yz * 2.2 + vRock.x) * .5, crack = smoothstep(.06, .0, abs(noise2(vRock.xz * 2.4 + vRock.y * 1.6) - .5));
      diffuseColor.rgb *= mix(vec3(.84, .82, .95), vec3(1.3, 1.2, 1.05), smoothstep(.25, .75, daub)) * (1. - crack * .28);`);
  };
  return m;
};

interface Rock { angle: number; r0: number; dr: number; y: number; climb: number; speed: number; size: number; born: number; life: number; turn: number; bob: number }

export class FloatRocks implements Part {
  readonly object: THREE.InstancedMesh;
  readonly center = new THREE.Vector3();
  private readonly rocks: Rock[];
  private count = 0;
  private time = 0;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly axis = new THREE.Vector3();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();

  constructor(readonly capacity: number, rng: Rng) {
    this.object = new THREE.InstancedMesh(geometry(rng), material(), capacity); this.object.castShadow = true; this.object.frustumCulled = false; this.object.count = 0; this.object.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.object.setColorAt(0, new THREE.Color()); this.rocks = Array.from({ length: capacity }, () => ({ angle: 0, r0: 0, dr: 0, y: 0, climb: 0, speed: 0, size: 0, born: 0, life: 0, turn: 0, bob: 0 }));
  }
  add(o: Omit<Rock, 'born'> & { delay: number }, color: THREE.Color): void {
    if (this.count === this.capacity) return; const r = this.rocks[this.count]!; Object.assign(r, o); r.born = this.time + o.delay;
    this.object.setColorAt(this.count++, color); this.object.instanceColor!.needsUpdate = true; this.object.count = this.count;
  }
  private place(r: Rock, age: number, out: THREE.Vector3): THREE.Vector3 {
    const k = 1 - Math.exp(-age * 1.6), a = r.angle + r.speed * age, d = r.r0 + r.dr * k; return out.set(this.center.x + Math.cos(a) * d, this.center.y + r.y + r.climb * k + Math.sin(age * 2 + r.turn) * r.bob, this.center.z + Math.sin(a) * d);
  }
  /** Taşları serbest bırakır: yeri, hızı ve boyu verir. */
  release(f: (p: THREE.Vector3, vx: number, vz: number, size: number) => void): void {
    for (let i = 0; i < this.count; i++) { const r = this.rocks[i]!, age = this.time - r.born; if (age < 0 || age > r.life) continue; this.place(r, age, this.p); f(this.p, -(this.p.z - this.center.z) * r.speed, (this.p.x - this.center.x) * r.speed, r.size); }
    this.count = this.object.count = 0;
  }
  update(dt: number): void {
    this.time += dt; this.object.visible = this.count > 0; if (!this.count) return;
    for (let i = 0; i < this.count; i++) {
      const r = this.rocks[i]!, age = this.time - r.born, live = age < 0 ? 0 : Math.min(1, age / GROW_SECONDS, Math.max(0, r.life - age) / SINK_SECONDS); this.place(r, Math.max(0, age), this.p);
      this.axis.set(Math.sin(r.turn * 5), Math.cos(r.turn * 3), Math.sin(r.turn * 9)).normalize(); this.q.setFromAxisAngle(this.axis, r.turn + age * (0.6 + Math.abs(r.speed)));
      this.object.setMatrixAt(i, this.m.compose(this.p, this.q, this.s.setScalar(r.size * live)));
    }
    this.object.instanceMatrix.needsUpdate = true;
  }
  clear(): void { this.count = this.object.count = 0; this.time = 0; }
  dispose(): void { this.object.removeFromParent(); this.object.geometry.dispose(); (this.object.material as THREE.Material).dispose(); this.object.dispose(); }
}
