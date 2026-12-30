/** Bacaklar: adım boyu hıza, tabanlar zemine uyar. Kalça alçalınca dizler kırılır, ayak yerinde kalır. */
import { Quaternion, Vector3, type Object3D } from 'three';
import { clamp, ease, lerp, smooth } from '../maths';
import { SIDES, type Skeleton } from './skeleton';

/** Zemin sorgusu: kök uzayındaki (x, z) altındaki yükseklik, ayak tabanına göre. */
export type GroundAt = (x: number, z: number) => number;

/** Bilek bu yüksekteyken basar, bundan yukarıda serbesttir. */
const PLANTED = 0.1, FREE = 0.26;
/** Düz basan ayağın bilek yüksekliği; harmanlanan adımlarda ayak bunun altına inmez. */
const ANKLE = 0.094;
/** Bilek zemine en çok bu kadar taşınır; ötesi boşluktur. */
const REACH = 0.34, SAMPLE = 0.11, TILT_MOST = 0.6;
/** Kalça, alçaktaki ayağın bu payı kadar iner; gerisini uzayan bacak kapatır. */
const DROP_SHARE = 0.72;
const RATE = 16, STRETCH = 0.997;

class Leg {
  readonly at = new Vector3(); readonly turn = new Quaternion(); readonly target = new Vector3(); lift = 0; dip = 0; pitch = 0; bank = 0;
  constructor(readonly thigh: Object3D, readonly shin: Object3D, readonly foot: Object3D) {}
}

export class FootPlacement {
  /** 0..1 zemine uyma; havada, suda ve asada 0. */ weight = 0;
  /** Adımın uzunluk payı ve uzadığı yön (x, z). */ stride = 1; along = { x: 0, z: -1 };
  /** Kalçanın fazladan çöküşü, m. */ sink = 0;
  private readonly legs: Leg[];
  private drop = 0;
  private fresh = true;

  constructor(private readonly body: Skeleton) { this.legs = SIDES.map((s) => new Leg(body.bone[`leg_${s}`], body.bone[`shin_${s}`], body.bone[`foot_${s}`])); }
  reset(): void { this.fresh = true; }

  apply(dt: number, ground: GroundAt | null): void {
    const { hips } = this.body.bone, k = this.fresh ? 1 : ease(RATE, dt), on = ground ? this.weight : 0;
    if (this.fresh) this.drop = 0;
    let lowest = 0;
    for (const leg of this.legs) {
      hipQ.copy(hips.quaternion);
      kneeQ.copy(hipQ).multiply(leg.thigh.quaternion); footQ.copy(kneeQ).multiply(leg.shin.quaternion); leg.turn.copy(footQ).multiply(leg.foot.quaternion);
      leg.at.copy(leg.foot.position).applyQuaternion(footQ).add(tmp.copy(leg.shin.position).applyQuaternion(kneeQ)).add(want.copy(leg.thigh.position).applyQuaternion(hipQ)).add(hips.position);
      const { along } = this, more = ((leg.at.x - hips.position.x - want.x) * along.x + (leg.at.z - hips.position.z) * along.z) * (this.stride - 1);
      leg.target.copy(leg.at); leg.target.x += along.x * more; leg.target.z += along.z * more;
      const { x, z } = leg.target, rest = on > 0 ? 1 - smooth(PLANTED, FREE, leg.at.y) : 0, here = on > 0 ? clamp(ground!(x, z), -REACH, REACH) : 0;
      const pitch = rest > 0 ? Math.atan2(ground!(x, z - SAMPLE) - ground!(x, z + SAMPLE), 2 * SAMPLE) : 0, bank = rest > 0 ? Math.atan2(ground!(x + SAMPLE, z) - ground!(x - SAMPLE, z), 2 * SAMPLE) : 0;
      leg.lift = lerp(leg.lift, here * on, k); leg.pitch = lerp(leg.pitch, clamp(pitch, -TILT_MOST, TILT_MOST) * rest * on, k); leg.bank = lerp(leg.bank, clamp(bank, -TILT_MOST, TILT_MOST) * rest * on, k);
      leg.dip = Math.max(0, ANKLE - leg.at.y) * on;
      // havadaki ayak kalçayı aşağı çekmez
      lowest = Math.min(lowest, leg.lift * rest);
    }
    this.drop = lerp(this.drop, lowest * DROP_SHARE, k); this.fresh = false;
    const down = this.sink - this.drop;
    if (down < 1e-4 && this.stride === 1 && !this.legs.some((l) => Math.abs(l.lift) + l.dip > 1e-4)) return;
    hips.position.y -= down;
    for (const leg of this.legs) { leg.target.y += leg.lift + leg.dip; this.reach(leg, hips); }
  }

  /** İki kemikli ters kinematik: diz kendi ekseninde açılır, sonra bacak hedefe döner. */
  private reach(leg: Leg, hips: Object3D): void {
    hipQ.copy(hips.quaternion);
    const joint = tmp.copy(leg.thigh.position).applyQuaternion(hipQ).add(hips.position);
    thighQ.copy(hipQ).multiply(leg.thigh.quaternion);
    const upper = up.copy(leg.shin.position).applyQuaternion(thighQ), l1 = upper.length();
    shinQ.copy(thighQ).multiply(leg.shin.quaternion);
    const lower = low.copy(leg.foot.position).applyQuaternion(shinQ), l2 = lower.length();
    want.subVectors(leg.target, joint); const far = Math.min(want.length(), (l1 + l2) * STRETCH);
    axis.crossVectors(upper, lower); if (axis.lengthSq() < 1e-9) axis.set(-1, 0, 0); axis.normalize();
    // iç açı kosinüs teoreminden; fark kadar diz döner
    const bend = Math.PI - Math.acos(clamp((l1 * l1 + l2 * l2 - far * far) / (2 * l1 * l2), -1, 1));
    turn.setFromAxisAngle(axis, bend - upper.angleTo(lower)); shinQ.premultiply(turn); lower.applyQuaternion(turn);
    turn.setFromUnitVectors(axis.addVectors(upper, lower).normalize(), want.normalize());
    thighQ.premultiply(turn); shinQ.premultiply(turn);
    leg.thigh.quaternion.copy(hipQ.invert()).multiply(thighQ);
    leg.shin.quaternion.copy(thighQ.invert()).multiply(shinQ);
    footQ.copy(leg.turn).premultiply(turn.setFromAxisAngle(SIDE, leg.pitch)).premultiply(turn.setFromAxisAngle(FRONT, leg.bank));
    leg.foot.quaternion.copy(shinQ.invert()).multiply(footQ);
  }
}
const SIDE = new Vector3(1, 0, 0), FRONT = new Vector3(0, 0, 1);
const hipQ = new Quaternion(), kneeQ = new Quaternion(), thighQ = new Quaternion(), shinQ = new Quaternion(), footQ = new Quaternion(), turn = new Quaternion();
const tmp = new Vector3(), up = new Vector3(), low = new Vector3(), want = new Vector3(), axis = new Vector3();
