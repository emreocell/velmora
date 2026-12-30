/** Yay çekişi: kiriş parmakların boğumuna oturur, iki el birlikte yanağın yanına kayar; ok yüzün önünden geçmez, nişan doğrultusu bozulmaz. */
import { Quaternion, Vector3, type Object3D } from 'three';
import { clamp, ease, lerp, smooth } from '../maths';

/** Çekili kirişin başa göre yeri: sağ yanak, ağız hizası. */
const CHEEK = new Vector3(0.082, 0.028, -0.02), SHIFT_MOST = 0.13;
/** Yayın kabzasından ölçülür, m: ellerin yanağa kaymaya başladığı ve bitirdiği çekiş, kirişin en gerisi. */
const SLIDE_FROM = 0.2, SLIDE_TO = 0.44, FULL_DRAW = 0.54;
/** Parmak kirişe bu kadar yaklaşınca tutar, m. */
const HOOK_NEAR = 0.09, HOOK_FAR = 0.17;
const RATE = 14, STRETCH = 0.997, IDLE = 1e-3;

interface Arm { upper: Object3D; lower: Object3D; wrist: Object3D }

export class Archery {
  private readonly right: Arm; private readonly left: Arm; private readonly bow: Object3D; private readonly head: Object3D; private readonly hook: Object3D;
  private readonly slide = new Vector3(); private readonly hold = new Vector3(); private weight = 0;

  constructor(root: Object3D) {
    const bone = (name: string): Object3D => root.getObjectByName(name)!, arm = (s: string): Arm => ({ upper: bone(`arm_${s}`), lower: bone(`fore_${s}`), wrist: bone(`wrist_${s}`) });
    this.right = arm('r'); this.left = arm('l'); this.bow = bone('hand_l'); this.head = bone('head'); this.hook = bone('orta2_r');
  }
  reset(): void { this.weight = 0; }
  /** Omuzlardan sonra, yardımcı eklemlerden önce. `root` dünyaya yerleşmiş kahramandır. */
  apply(dt: number, drawing: boolean, root: Object3D): void {
    this.weight = lerp(this.weight, drawing ? 1 : 0, ease(RATE, dt)); if (this.weight < IDLE) return;
    root.updateWorldMatrix(true, true); this.bow.getWorldQuaternion(turn);
    if (drawing) {
      this.bow.worldToLocal(this.hook.getWorldPosition(at)); this.bow.worldToLocal(this.head.localToWorld(cheek.copy(CHEEK))); cheek.z = 0;
      this.slide.copy(cheek).clampLength(0, SHIFT_MOST).multiplyScalar(smooth(SLIDE_FROM, SLIDE_TO, at.z));
      const near = 1 - smooth(HOOK_NEAR, HOOK_FAR, Math.hypot(at.x, at.y)); this.hold.set(-at.x * near, -at.y * near, Math.min(0, FULL_DRAW - at.z)).add(this.slide);
    }
    reach(this.left, step.copy(this.slide).multiplyScalar(this.weight).applyQuaternion(turn));
    reach(this.right, step.copy(this.hold).multiplyScalar(this.weight).applyQuaternion(turn));
  }
}

/** İki kemikli ters kinematik: bilek dünyada `by` kadar kayar, dirsek kendi ekseninde açılır, elin yönü değişmez. */
function reach({ upper, lower, wrist }: Arm, by: Vector3): void {
  upper.getWorldPosition(shoulder); lower.getWorldPosition(elbow); wrist.getWorldPosition(want).add(by).sub(shoulder);
  upper.parent!.getWorldQuaternion(baseQ); upper.getWorldQuaternion(upperQ); lower.getWorldQuaternion(lowerQ); wrist.getWorldQuaternion(wristQ);
  a.subVectors(elbow, shoulder); wrist.getWorldPosition(b).sub(elbow); const l1 = a.length(), l2 = b.length(), far = Math.min(want.length(), (l1 + l2) * STRETCH);
  axis.crossVectors(a, b).normalize(); const bend = Math.PI - Math.acos(clamp((l1 * l1 + l2 * l2 - far * far) / (2 * l1 * l2), -1, 1));
  spin.setFromAxisAngle(axis, bend - a.angleTo(b)); lowerQ.premultiply(spin); b.applyQuaternion(spin);
  spin.setFromUnitVectors(a.add(b).normalize(), want.normalize()); upperQ.premultiply(spin); lowerQ.premultiply(spin);
  upper.quaternion.copy(baseQ.invert()).multiply(upperQ); lower.quaternion.copy(upperQ.invert()).multiply(lowerQ); wrist.quaternion.copy(lowerQ.invert()).multiply(wristQ);
}
const at = new Vector3(), cheek = new Vector3(), step = new Vector3(), shoulder = new Vector3(), elbow = new Vector3(), want = new Vector3(), a = new Vector3(), b = new Vector3(), axis = new Vector3();
const turn = new Quaternion(), baseQ = new Quaternion(), upperQ = new Quaternion(), lowerQ = new Quaternion(), wristQ = new Quaternion(), spin = new Quaternion();
