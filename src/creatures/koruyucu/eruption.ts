/** Yerin yarılması: uyarı halkası daralır, süresi dolunca toprak patlar; havadaki oyuncunun altından sütun yükselir. */
import * as T from 'three';
import type { Burst } from './burst';
import { Curtain } from './curtain';
import { warning } from './warning';

export const ERUPTION = { room: 8, warn: 1.25, step: 0.14, radius: 2.5, damage: 11, apart: 5.2, high: 2.4, tall: 26 };
/** Perdenin boyu ve gömülen kısmı, m; yamacın eğimi bu kadar öteden ölçülür. */
const FLAME = { high: 1.9, sunk: 0.4 }, PROBE = 1.2, UP = new T.Vector3(0, 1, 0);
interface Spot { readonly at: T.Vector3; readonly lie: T.Quaternion; readonly ring: ReturnType<typeof warning>; age: number; live: boolean; tall: boolean }

export class Eruption {
  private readonly spots: Spot[] = [];
  private readonly tip = new T.Vector3();
  private readonly frame = new T.Matrix4();
  private readonly size = new T.Vector3();
  private readonly spin = new T.Quaternion();
  private readonly curtain: Curtain;
  private clock = 0;
  /** `strike`: patlayan yer; `high` bundan yukarıdaki kurtulur. */
  constructor(scene: T.Object3D, private readonly burst: Burst, private readonly floor: (x: number, z: number) => number, private readonly strike: (at: T.Vector3, radius: number, high: number) => void) {
    this.curtain = new Curtain(scene, ERUPTION.room);
    const first = warning();
    for (let i = 0; i < ERUPTION.room; i++) {
      const ring = i ? new T.Mesh(first.geometry, first.material.clone()) as typeof first : first;
      ring.visible = false; scene.add(ring);
      this.spots.push({ at: new T.Vector3(), lie: new T.Quaternion(), ring, age: 0, live: false, tall: false });
    }
  }
  /** İlki oyuncunun gittiği yere, ötekiler çevresine; `turn` halkanın başladığı açı. */
  open(at: T.Vector3, drift: T.Vector3, n: number, tall: boolean, turn: number): void {
    for (let i = 0; i < n; i++) {
      const s = this.spots.find((o) => !o.live); if (!s) return;
      const a = turn + (i / Math.max(1, n - 1)) * Math.PI * 2, out = i ? ERUPTION.apart : 0, x = at.x + drift.x * 0.45 + Math.sin(a) * out, z = at.z + drift.z * 0.45 + Math.cos(a) * out;
      const { floor } = this;
      s.at.set(x, floor(x, z), z);
      s.lie.setFromUnitVectors(UP, this.tip.set(floor(x - PROBE, z) - floor(x + PROBE, z), 2 * PROBE, floor(x, z - PROBE) - floor(x, z + PROBE)).normalize());
      s.age = -i * ERUPTION.step; s.live = true; s.tall = tall;
    }
  }
  update(dt: number): void {
    const { warn, radius, high, tall } = ERUPTION, { curtain } = this;
    curtain.begin(this.clock += dt);
    for (const s of this.spots) {
      if (!s.live) continue;
      s.age += dt;
      const k = T.MathUtils.clamp(s.age / warn, 0, 1), { ring } = s;
      ring.visible = s.age > 0;
      ring.position.copy(s.at).setY(s.at.y + 0.08);
      ring.quaternion.copy(s.lie).multiply(this.spin.setFromAxisAngle(UP, -k * 0.9));
      ring.scale.setScalar(radius * (1.35 - 0.35 * k));
      ring.material.opacity = 0.2 + 0.75 * k;
      if (s.age > 0) curtain.add(this.frame.compose(this.tip.copy(s.at).setY(s.at.y - FLAME.sunk), s.lie, this.size.set(radius, FLAME.high, radius)), radius, k);
      if (s.age < warn) continue;
      s.live = ring.visible = false;
      this.burst.slam(s.at, radius * 0.8, 0.4);
      if (s.tall) { this.burst.whirl(s.at, radius * 0.7, 46, tall * 0.8, 7); for (let i = 0; i < 3; i++) this.burst.arc(this.tip.copy(s.at).setY(s.at.y + 3 + i * 5), radius * (0.8 + 0.2 * i), i * 2.1, 5.2, 0.7, { rise: 3, grow: 1.3, fade: 0.5, delay: i * 0.05 }); }
      this.strike(s.at, radius, s.tall ? tall : high);
    }
    curtain.end();
  }
  clear(): void { for (const s of this.spots) s.live = s.ring.visible = false; this.curtain.mesh.count = 0; }
  dispose(): void {
    this.curtain.dispose();
    const [first] = this.spots; first!.ring.geometry.dispose(); first!.ring.material.map?.dispose();
    for (const { ring } of this.spots) { ring.removeFromParent(); ring.material.dispose(); }
  }
}
