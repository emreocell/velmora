import * as T from 'three';
import { Instances } from '../koruyucu/effects';

const { damp, smoothstep } = T.MathUtils;
/** Halkadaki parça: hangi ağ, hangi halka, açısı, boyu ve kendi salınımı. */
interface Chunk { mesh: number; hoop: number; angle: number; size: number; lift: number; roll: number; away: number; readonly at: T.Vector3 }
/** Dış halka kemer dilimleri, iç halka kuleler ve kaya parçaları. Önü alçak, arkası yüksek yatar (rad); göğüs hep açıkta kalır. */
const HOOPS = [{ n: 9, radius: 1, pitch: 1.12, roll: 0.16, spin: 0.42 }, { n: 12, radius: 0.86, pitch: 0.74, roll: -0.3, spin: -0.62 }] as const;
const REST = { radius: 11.2, height: 10.4 }, /** Taşın yere en çok yaklaştığı yer, m. */ CLEAR = 0.8, RATE = 2.6, BACK = 1.6;
const PALE = [0xffffff, 0xe9e2ee, 0xfff2dd];

/** Bilekleri kırılınca çevresinde dönen kendi taşları: halka yükselir, alçalır, açılır; parçaları fırlatılıp geri gelir. */
export class Halo {
  /** 0 yerde dağınık, 1 havada. */ show = 0;
  radius = REST.radius;
  height = REST.height;
  /** 0 yatık çember, 1 gövdeyi saran dik halkalar. */ tilt = 1;
  haste = 1;
  readonly chunks: Chunk[] = [];
  private lifted = 0;
  private wide = REST.radius;
  private high = REST.height;
  private lean = 1;
  private turn = 0;
  private readonly meshes: Instances<T.Material>[];
  private readonly q = new T.Quaternion();
  private readonly planes = HOOPS.map(() => new T.Quaternion());
  private readonly e = new T.Euler();

  constructor(parent: T.Object3D, shapes: readonly T.BufferGeometry[], paint: () => T.Material) {
    this.meshes = shapes.map((g) => { const m = new Instances(parent, g, HOOPS[0].n + HOOPS[1].n, 1, paint()); m.castShadow = m.receiveShadow = true; return m; });
    HOOPS.forEach(({ n }, hoop) => { for (let i = 0; i < n; i++) this.chunks.push({ mesh: hoop ? 1 + +(i % 3 > 0) : i % 3 === 2 ? 2 : 0, hoop, angle: (i + 0.25 * Math.sin(i * 5.3)) * Math.PI * 2 / n, size: 0.72 + 0.3 * Math.abs(Math.sin(i * 3.1 + hoop)), lift: Math.sin(i * 4.7 + hoop) * 0.7, roll: i * 1.9, away: 0, at: new T.Vector3() }); });
  }
  clear(): void { this.show = this.lifted = 0; this.rest(); this.wide = REST.radius; this.high = REST.height; this.lean = this.haste = 1; for (const c of this.chunks) c.away = 0; for (const m of this.meshes) m.clearInstances(); }
  /** Olağan halkaya döner. */
  rest(): void { this.radius = REST.radius; this.height = REST.height; this.tilt = this.haste = 1; }
  /** Halkanın o anki yarıçapı, m. */
  get reach(): number { return this.wide; }
  /** Parçayı halkadan alır, yerini verir; bir süre sonra geri gelir. */
  take(i: number): T.Vector3 { const c = this.chunks[i % this.chunks.length]!; c.away = 1 + BACK; return c.at; }

  update(dt: number, time: number, at: T.Vector3, yaw: number, floor: number): void {
    this.lifted = damp(this.lifted, this.show, this.show ? 1.5 : 2.4, dt);
    this.wide = damp(this.wide, this.radius, RATE * this.haste, dt);
    this.high = damp(this.high, this.height, RATE * this.haste, dt);
    this.lean = damp(this.lean, this.tilt, RATE, dt);
    this.turn += dt * this.haste;
    for (const m of this.meshes) m.clearInstances();
    if (this.lifted < 0.01) return;
    HOOPS.forEach((h, i) => this.planes[i]!.setFromEuler(this.e.set(h.pitch * this.lean, yaw + Math.PI, h.roll * this.lean, 'YXZ')));
    for (const c of this.chunks) {
      const h = HOOPS[c.hoop]!, a = c.angle + this.turn * h.spin, r = this.wide * (1 + (h.radius - 1) * this.lean), up = smoothstep(this.lifted * 1.5 - 0.5 * Math.abs(Math.sin(c.roll)), 0, 1);
      c.away = Math.max(0, c.away - dt);
      const born = c.away > 1 ? 0 : 1 - c.away, plane = this.planes[c.hoop]!, out = 0.55 + 0.45 * up;
      // Yerdeyken gövdenin dibinde; yükselirken kendi halkasına açılır.
      c.at.set(Math.sin(a) * r * out, (c.lift * 0.6 + 0.25 * Math.sin(time * 1.1 + c.roll)) * this.lean, Math.cos(a) * r * out).applyQuaternion(plane);
      c.at.set(at.x + c.at.x, floor + 0.2 + Math.max(this.lean * CLEAR, this.high + c.at.y) * up, at.z + c.at.z);
      const s = c.size * born * smoothstep(this.lifted, 0, 0.2);
      if (s < 0.01) continue;
      // Kemer dilimi halkaya teğet durur, ötekiler ağır ağır yuvarlanır.
      if (c.mesh) this.q.setFromEuler(this.e.set(0.35 * Math.sin(time * 0.5 + c.roll), a + time * 0.3 + c.roll, 0.3 * Math.sin(time * 0.4 + c.roll * 2), 'YXZ')); else this.q.setFromEuler(this.e.set(0.12 * Math.sin(time * 0.6 + c.roll), a, 0, 'YXZ')).premultiply(plane);
      this.meshes[c.mesh]!.addTurned(c.at, this.q, s, PALE[c.hoop + (c.mesh >> 1)]!);
    }
  }
  dispose(): void { for (const m of this.meshes) m.dispose(); }
}
