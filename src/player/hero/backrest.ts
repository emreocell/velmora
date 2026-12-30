/** Sırttaki silah pelerinin üstüne bağlıdır: kumaş kabarınca alt ucu geriye açılır, kumaş da onun altında kalır. */
import { Group, Matrix4, Vector3, type Object3D } from 'three';
import { clamp, ease, lerp, smooth } from '../maths';
import type { Sheet } from './sheet';

export interface Place { /** Göğüs kemiğine göre tutturulduğu yer, sapın yönü, modelin z'si. */ at: Vector3; up: Vector3; face: Vector3 }
/** Silah en çok bu kadar açılır (rad); açılıp kapanma hızı, 1/sn. */
const MOST = 0.62, OPEN = 14, CLOSE = 6;
/** Eksene bu kadar yakın kumaş sayılır; saptan kumaşa pay, m. */
const NEAR = 0.11, GAP = 0.035, FROM = 0.12;
/** Pelerinde bütün askı bu kadar dışarı alınır, m. */
const OVER_CAPE = 0.03;

export class Backrest {
  /** Silahın durduğu yer. */ readonly seat = new Group();
  private readonly pivot = new Group();
  private lean = 0;
  /** Pelerin; yokken silah sırta yatar. */ cape: Sheet | null = null;

  constructor(private readonly chest: Object3D, private readonly place: Place, private readonly length: number) {
    this.pivot.position.copy(place.at); this.pivot.add(this.seat); lay(this.seat, place.up, place.face); chest.add(this.pivot);
  }
  reset(): void { this.lean = 0; this.tilt(); }

  update(dt: number): void {
    const { cape, place: { at, up } } = this; let want = 0;
    if (cape && this.seat.children.length) {
      into.copy(this.chest.matrixWorld).invert().multiply(cape.root.matrixWorld); axis.copy(up).normalize();
      for (let i = 0; i < cape.pos.length; i += 3) {
        this.near(cape, i); if (share <= 0) continue;
        want = Math.max(want, Math.atan2(p.z + GAP - at.z - OVER_CAPE + axis.z * along, along) * share);
      }
      want = Math.min(want, MOST); this.lean = lerp(this.lean, want, ease(want > this.lean ? OPEN : CLOSE, dt)); this.press(cape);
    } else this.lean = lerp(this.lean, 0, ease(CLOSE, dt));
    this.tilt();
  }

  /** Parçacık göğüs uzayında `p`ye, eksendeki uzaklığı `along`a, yakınlığı `share`e yazılır. */
  private near(cape: Sheet, i: number): void {
    const { at } = this.place; p.fromArray(cape.pos, i).applyMatrix4(into);
    along = (at.x - p.x) * axis.x + (at.y - p.y) * axis.y; share = 0; if (along < FROM || along > this.length) return;
    share = 1 - smooth(NEAR * 0.5, NEAR, Math.hypot(p.x - at.x + axis.x * along, p.y - at.y + axis.y * along));
  }
  /** Açının yetmediği yerde kumaş sapın altında ezilir. */
  private press(cape: Sheet): void {
    const { at } = this.place, slope = Math.tan(this.lean); back.setFromMatrixColumn(out.copy(into).invert(), 2);
    for (let i = 0; i < cape.pos.length; i += 3) {
      this.near(cape, i); const over = (p.z + GAP - at.z - OVER_CAPE + axis.z * along - slope * along) * share; if (share <= 0 || over <= 0) continue;
      cape.pos[i]! -= back.x * over; cape.pos[i + 1]! -= back.y * over; cape.pos[i + 2]! -= back.z * over;
    }
    cape.flush();
  }
  private tilt(): void { this.pivot.rotation.x = -clamp(this.lean, 0, MOST); this.pivot.position.z = this.place.at.z + (this.cape ? OVER_CAPE : 0); }
}
let along = 0, share = 0;
const into = new Matrix4(), out = new Matrix4(), axis = new Vector3(), p = new Vector3(), back = new Vector3();

/** y ekseni `up`, z ekseni `face` yönüne. */
export function lay(g: Object3D, up: Vector3, face: Vector3): void {
  const y = up.clone().normalize(), x = new Vector3().crossVectors(y, face).normalize(), z = new Vector3().crossVectors(x, y);
  g.matrix.makeBasis(x, y, z); g.quaternion.setFromRotationMatrix(g.matrix);
}
