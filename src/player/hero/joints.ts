/** Eklemler: dönüşü basamaklara bölen yardımcı kemikler, parmaklar ve omuzla kalkan köprücük. Kemikler assets-src/kahraman2/kemik.py'dedir. */
import { Quaternion, Vector3, type Object3D } from 'three';
import { clamp, smooth } from '../maths';
import { SIDES } from './skeleton';
import { Fingers } from './fingers';

/** Yardımcı kemik, izlediği kemik ve dönüşünden aldığı pay. */
const SHARES: readonly (readonly [string, string, number])[] = [['fore_a', 'fore', 1 / 3], ['fore_b', 'fore', 2 / 3], ['shin_a', 'shin', 1 / 3], ['shin_b', 'shin', 2 / 3], ['arm_a', 'arm', 1 / 3], ['arm_b', 'arm', 2 / 3], ['leg_a', 'leg', 1 / 3], ['leg_b', 'leg', 2 / 3], ['wrist_a', 'wrist', 1 / 2], ['foot_a', 'foot', 1 / 2]];
/** Kol yataydan yukarı çıkınca köprücüğün kalkışı, rad; kolun gidiş yönüne (öne) dönüşü. */
const CLAVICLE = { from: -0.55, to: 0.95, lift: 0.42, reach: 0.20 };

export class Joints {
  private readonly shared: { helper: Object3D; from: Object3D; share: number }[] = [];
  private readonly shoulders: { clav: Object3D; arm: Object3D; reach: Vector3; side: number }[] = [];
  /** Sağ ve sol el. */ readonly hands: readonly [Fingers, Fingers];

  constructor(root: Object3D) {
    const bone = (name: string): Object3D => root.getObjectByName(name)!;
    for (const [k, s] of SIDES.entries()) {
      for (const [helper, from, share] of SHARES) this.shared.push({ helper: bone(`${helper}_${s}`), from: bone(`${from}_${s}`), share });
      this.shoulders.push({ clav: bone(`clav_${s}`), arm: bone(`arm_${s}`), reach: bone(`fore_${s}`).position.clone().normalize(), side: k ? -1 : 1 });
    }
    this.hands = [new Fingers(bone, 'r', 0), new Fingers(bone, 'l', 2)];
  }
  /** Kol kalkınca köprücük de kalkar. Kliplerden, duruş eklerinden ve ayak yerleşiminden sonra. */
  raise(): void {
    for (const { clav, arm, reach, side } of this.shoulders) {
      dir.copy(reach).applyQuaternion(arm.quaternion); const up = smooth(CLAVICLE.from, CLAVICLE.to, dir.y) * CLAVICLE.lift, ahead = clamp(-dir.z, -0.6, 1) * CLAVICLE.reach;
      q.setFromAxisAngle(FRONT, up * side).multiply(r.setFromAxisAngle(UP, ahead * side)); clav.quaternion.multiply(q); arm.quaternion.premultiply(q.invert());
    }
  }
  /** Kol ve bacakların son hâlinden sonra; dünya matrislerinden önce. */
  update(dt: number, time: number): void {
    for (const { helper, from, share } of this.shared) helper.quaternion.identity().slerp(from.quaternion, share);
    for (const h of this.hands) h.update(dt, time);
  }
}
const UP = new Vector3(0, 1, 0), FRONT = new Vector3(0, 0, 1), dir = new Vector3(), q = new Quaternion(), r = new Quaternion();
