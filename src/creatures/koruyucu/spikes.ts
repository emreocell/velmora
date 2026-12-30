import * as T from 'three';
import type { Terrain } from '../../contracts';

interface Spike {
  on: boolean; risen: boolean; age: number; life: number; size: number; wide: number; tilt: number; yaw: number; roll: number;
  readonly at: T.Vector3;
}
/** Uç görünür, bekler, fırlar; sonunda gömülür, sn. */
const TIME = { peek: 0.32, rise: 0.11, sink: 0.7 }, PEEK = 0.13, OVER = 0.12;

/** Yerden fırlayan buz ya da kök: önce ucu görünür, sonra vurur. Kaynak geometri y ekseninde durur, dibi sıfırdadır. */
export class Spikes {
  private readonly meshes: T.InstancedMesh[];
  private readonly pools: Spike[][];
  private readonly next: number[];
  private readonly m = new T.Matrix4();
  private readonly q = new T.Quaternion();
  private readonly e = new T.Euler();
  private readonly s = new T.Vector3();
  private count = 0;

  /** `tall` kaynağın boyu; `risen` fırladığı an bir kez çağrılır. */
  constructor(parent: T.Object3D, shapes: readonly T.BufferGeometry[], paint: () => T.Material, private readonly terrain: Terrain, each: number, private readonly tall: number, private readonly risen: (at: T.Vector3, size: number) => void) {
    this.meshes = shapes.map((g) => new T.InstancedMesh(g, paint(), each));
    this.pools = shapes.map(() => Array.from({ length: each }, () => ({ on: false, risen: false, age: 0, life: 0, size: 1, wide: 1, tilt: 0, yaw: 0, roll: 0, at: new T.Vector3() })));
    this.next = shapes.map(() => 0);
    for (const m of this.meshes) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; parent.add(m); }
    this.clear();
  }
  /** `yaw` yönüne `tilt` kadar yatan, `size` metre boyunda. */
  grow(x: number, z: number, size: number, yaw = 0, tilt = 0, delay = 0, life = 2.4, wide = 1): void {
    const k = this.count++ % this.pools.length, pool = this.pools[k]!, p = pool[this.next[k]!]!;
    this.next[k] = (this.next[k]! + 1) % pool.length;
    p.at.set(x, this.terrain.heightAt(x, z), z);
    Object.assign(p, { on: true, risen: false, age: -delay, life, size, wide, tilt, yaw, roll: this.count * 2.4 });
  }
  /** Dışa yatan dikenlerden halka. */
  ring(at: T.Vector3, radius: number, n: number, size: number, tilt: number, delay = 0, life = 2.4, turn = 0): void {
    for (let i = 0; i < n; i++) { const a = turn + (i + 0.3 * Math.sin(i * 7.3)) * Math.PI * 2 / n, r = radius * (1 + 0.14 * Math.sin(i * 5.1)); this.grow(at.x + Math.sin(a) * r, at.z + Math.cos(a) * r, size * (0.72 + 0.38 * Math.abs(Math.sin(i * 3.7))), a, tilt * (0.8 + 0.3 * Math.sin(i * 9)), delay, life); }
  }
  update(dt: number): void {
    this.pools.forEach((pool, k) => {
      const mesh = this.meshes[k]!;
      let n = 0;
      for (const p of pool) {
        if (!p.on) continue;
        p.age += dt;
        if (p.age < 0) continue;
        const up = (p.age - TIME.peek) / TIME.rise;
        if (up >= 0 && !p.risen) { p.risen = true; this.risen(p.at, p.size); }
        const gone = T.MathUtils.smoothstep(p.age, p.life, p.life + TIME.sink);
        if (gone >= 1) { p.on = false; continue; }
        const out = up < 0 ? PEEK * T.MathUtils.smoothstep(p.age, 0, TIME.peek * 0.5) : (up < 1 ? PEEK + (1 + OVER - PEEK) * up : 1 + OVER * Math.exp(-(up - 1) * 1.2)) * (1 - gone);
        const h = p.size / this.tall;
        this.q.setFromEuler(this.e.set(p.tilt, p.yaw, 0, 'YXZ')).multiply(ROLL.setFromAxisAngle(UP, p.roll));
        // Boyu kadar toprağa gömülü başlar; ekseni boyunca çıkar.
        AT.set(0, -(1 - out) * p.size, 0).applyQuaternion(this.q).add(p.at);
        mesh.setMatrixAt(n++, this.m.compose(AT, this.q, this.s.set(h * p.wide, h, h * p.wide)));
      }
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true;
    });
  }
  /** Dövüş bitince hepsi birden çekilir. */
  hush(): void { for (const pool of this.pools) for (const p of pool) { if (p.age < TIME.peek) p.on = false; p.life = Math.min(p.life, p.age); } }
  clear(): void { this.count = 0; this.pools.forEach((pool, k) => { this.next[k] = 0; for (const p of pool) p.on = false; this.meshes[k]!.count = 0; this.meshes[k]!.visible = false; }); }
  dispose(): void { for (const m of this.meshes) { m.removeFromParent(); m.geometry.dispose(); (m.material as T.Material).dispose(); m.dispose(); } }
}
const ROLL = new T.Quaternion(), UP = new T.Vector3(0, 1, 0), AT = new T.Vector3();
