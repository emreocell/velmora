import * as T from 'three';
import { curtain, LANES } from '../koruyucu/view';

const STEPS = 24, LAYERS = 3, SINK = 3, UP = new T.Vector3(0, 1, 0);

/** Boyu 1 olan ışın: ekseninde kesişen, uca doğru genişleyen perdeler. */
function ribbon(): T.BufferGeometry {
  const at: number[] = [], uv: number[] = [], index: number[] = [];
  for (let k = 0; k < LAYERS; k++) for (let i = 0; i <= STEPS; i++) {
    const u = i / STEPS, a = k * Math.PI / LAYERS + u * 2.2, w = 0.35 + 1.5 * u, n = at.length / 3;
    for (const e of [-1, 1]) { at.push(e * w * Math.cos(a), u - 0.5, e * w * Math.sin(a)); uv.push((k + 0.01 + 0.6 * u) / LANES, e * 0.5 + 0.5); }
    if (i < STEPS) index.push(n, n + 1, n + 3, n, n + 3, n + 2);
  }
  const g = new T.BufferGeometry().setIndex(index);
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/** Boynuzlardan yere inen gök ışığı. */
export class Beam {
  private readonly mesh: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>;
  private readonly life: { value: number };
  private readonly dir = new T.Vector3();
  constructor(parent: T.Object3D, clock: { value: number }) {
    const { material, life } = curtain(clock, 0);
    this.life = life;
    this.mesh = new T.Mesh(ribbon(), material);
    this.mesh.frustumCulled = this.mesh.visible = false;
    parent.add(this.mesh);
  }
  show(from: T.Vector3, to: T.Vector3, k: number, width = 1): void {
    this.mesh.visible = k > 0.01;
    if (!this.mesh.visible) return;
    // Ucu buzun altına girer; ışık havada kesilmiş durmaz.
    const length = this.dir.subVectors(to, from).length() + SINK;
    this.mesh.quaternion.setFromUnitVectors(UP, this.dir.normalize());
    this.mesh.position.copy(from).addScaledVector(this.dir, length / 2);
    this.mesh.scale.set(width, length, width);
    this.life.value = k;
  }
  hide(): void { this.mesh.visible = false; }
  dispose(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

const HERD = 3, RUN = { far: 19, speed: 21, life: 1.9, gap: 0.42 };
interface Ghost { age: number; hit: boolean; yaw: number; readonly at: T.Vector3 }

/** Sisin içinden koşan hayaletler: sırayla, her biri başka yönden oyuncunun üstünden geçer. */
export class Herd {
  private readonly mesh: T.InstancedMesh<T.BufferGeometry, T.MeshBasicMaterial>;
  private readonly ghosts: Ghost[] = Array.from({ length: HERD }, () => ({ age: Infinity, hit: false, yaw: 0, at: new T.Vector3() }));
  private readonly o = new T.Object3D();
  constructor(parent: T.Object3D, shape: T.BufferGeometry, private readonly heightAt: (x: number, z: number) => number, private readonly passed: (at: T.Vector3) => boolean, private readonly trail: (at: T.Vector3) => void) {
    this.mesh = new T.InstancedMesh(shape, new T.MeshBasicMaterial({ color: 0xcdefff, transparent: true, opacity: 0.34, depthWrite: false }), HERD);
    this.mesh.material.onBeforeCompile = (s) => {
      s.vertexShader = 'varying float rim,tall,far;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntall=position.y;far=-(modelViewMatrix*instanceMatrix*vec4(position,1.)).z;rim=1.-abs(dot(normalize(normalMatrix*mat3(instanceMatrix)*normal),normalize(-(modelViewMatrix*instanceMatrix*vec4(position,1.)).xyz)));');
      s.fragmentShader = 'varying float rim,tall,far;\n' + s.fragmentShader.replace('#include <opaque_fragment>', 'diffuseColor.a*=(.32+2.5*rim*rim)*smoothstep(0.,4.5,tall)*smoothstep(3.,13.,far);\n#include <opaque_fragment>');
    };
    this.mesh.frustumCulled = this.mesh.visible = false;
    parent.add(this.mesh);
  }
  call(at: T.Vector3, turn: number): void {
    this.ghosts.forEach((g, i) => { g.age = -i * RUN.gap; g.hit = false; g.yaw = turn + i * Math.PI * 2 / HERD; g.at.set(at.x + Math.sin(g.yaw) * RUN.far, 0, at.z + Math.cos(g.yaw) * RUN.far); });
  }
  update(dt: number): void {
    let n = 0;
    this.ghosts.forEach((g) => {
      const was = g.age;
      g.age += dt;
      if (g.age < 0 || g.age > RUN.life) return;
      g.at.x -= Math.sin(g.yaw) * RUN.speed * dt; g.at.z -= Math.cos(g.yaw) * RUN.speed * dt;
      g.at.y = this.heightAt(g.at.x, g.at.z);
      if (Math.floor(was / 0.08) !== Math.floor(g.age / 0.08)) this.trail(g.at);
      if (!g.hit) g.hit = this.passed(g.at);
      const leap = Math.abs(Math.sin(g.age * 7)), k = Math.min(1, g.age / 0.25, (RUN.life - g.age) / 0.4);
      this.o.position.set(g.at.x, g.at.y + leap * 0.9 - (1 - k) * 2, g.at.z);
      this.o.rotation.set(0.16 * Math.cos(g.age * 7), g.yaw, 0, 'YXZ');
      this.o.scale.setScalar(0.75 + 0.1 * k);
      this.o.updateMatrix();
      this.mesh.setMatrixAt(n++, this.o.matrix);
    });
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  clear(): void { for (const g of this.ghosts) g.age = Infinity; this.mesh.visible = false; }
  dispose(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }
}
