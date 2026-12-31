/** Parmaklar: boş elde gevşek durur, sapı kalınlığına göre sarar. Her boğum sapa değene dek kapanır; kemikler assets-src/kahraman2/kemik.py'dedir. */
import { Quaternion, Vector3, type Object3D } from 'three';
import { ease, lerp } from '../maths';

/** Parmakların kapanışa katılma payı ve gevşek elde kendi eğimi (rad): serçe daha kapalı durur. */
const FINGERS = [{ name: 'isaret', share: 0.94, loose: -0.05 }, { name: 'orta', share: 1, loose: 0.05 }, { name: 'yuzuk', share: 1.04, loose: 0.13 }, { name: 'serce', share: 1.06, loose: 0.2 }] as const;
/** Klipteki iki eklemin üç boğuma dağılan payı. */
const KNUCKLE = [0.92, 0.88, 0.62], GRIP_RATE = 16;
/** Parmağın yarı kalınlığı ve sap ekseninin avuca uzaklığı (m); uç boğumun boy payı, boğumun en çok bükülüşü ve arama adımı (rad). */
const FLESH = 0.0075, PALM = 0.021, TIP = 0.85, BEND_MOST = 1.75, BEND_STEP = 0.02;
/** Boş elde parmakların yavaş kıpırtısı. */
const STIR = { size: 0.05, rate: 0.9 };

export class Fingers {
  /** Tutulan sapın yarıçapı, m; 0 boş el. */ radius = 0;
  private readonly bones: Object3D[]; private readonly fing: Object3D; private readonly fing2: Object3D; private readonly thumb: Object3D; private readonly thumb2: Object3D; private readonly hold: Object3D;
  private readonly axis: Vector3; private readonly inward: Vector3; private readonly seat: Vector3; private readonly curl: number[];
  private grip = 0; private wrapped = 0; private shift = 0;

  constructor(bone: (name: string) => Object3D, s: string, private readonly phase: number) {
    this.bones = FINGERS.flatMap((f) => [1, 2, 3].map((i) => bone(`${f.name}${i}_${s}`))); this.curl = this.bones.map(() => 0);
    this.fing = bone(`fing_${s}`); this.fing2 = bone(`fing2_${s}`); this.thumb = bone(`thumb_${s}`); this.thumb2 = bone(`bas2_${s}`); this.hold = bone(`hand_${s}`); this.seat = this.hold.position.clone();
    this.axis = new Vector3().subVectors(this.bones[0]!.position, this.bones[9]!.position).normalize().multiplyScalar(s === 'r' ? 1 : -1);
    this.inward = new Vector3().crossVectors(this.axis, this.bones[4]!.position).normalize();
  }
  update(dt: number, time: number): void {
    if (this.radius && this.radius !== this.wrapped) this.wrap(this.radius);
    const k = ease(GRIP_RATE, dt); this.grip = lerp(this.grip, this.radius ? 1 : 0, k); this.shift = lerp(this.shift, Math.max(0, this.radius - PALM), k);
    this.hold.position.copy(this.seat).addScaledVector(this.inward, this.shift);
    for (let i = 0; i < FINGERS.length; i++) {
      const f = FINGERS[i]!, stir = STIR.size * Math.sin(time * STIR.rate + i * 0.8 + this.phase);
      for (let j = 0; j < 3; j++) {
        const n = i * 3 + j, loose = (f.loose + stir) * (j ? 0.7 : 1);
        this.bones[n]!.quaternion.identity().slerp((j ? this.fing2 : this.fing).quaternion, Math.min(1, KNUCKLE[j]! * f.share)).multiply(q.setFromAxisAngle(this.axis, loose)).slerp(q.setFromAxisAngle(this.axis, this.curl[n]!), this.grip);
      }
    }
    this.thumb2.quaternion.identity().slerp(this.thumb.quaternion, 0.35 + 0.35 * this.grip);
  }
  /** Kökten uca her boğumu, ortası ya da ucu sapa değene dek kapatır. */
  private wrap(radius: number): void {
    this.wrapped = radius; centre.copy(this.seat).addScaledVector(this.inward, Math.max(0, radius - PALM));
    const clear = radius + FLESH, gap = (at: Vector3): number => { from.subVectors(at, centre); return from.addScaledVector(this.axis, -from.dot(this.axis)).length(); };
    for (let i = 0; i < this.bones.length; i += 3) {
      joint.copy(this.bones[i]!.position); let turned = 0;
      for (let j = 0; j < 3; j++) {
        const rest = this.bones[i + Math.min(j + 1, 2)]!.position, size = j < 2 ? 1 : TIP; let bend = 0;
        const place = (angle: number): void => { end.copy(rest).multiplyScalar(size).applyAxisAngle(this.axis, turned + angle).add(joint); mid.lerpVectors(joint, end, 0.5); };
        while (bend < BEND_MOST) { place(bend + BEND_STEP); if (Math.min(gap(mid), gap(end)) < clear) break; bend += BEND_STEP; }
        place(bend); turned += bend; joint.copy(end); this.curl[i + j] = bend;
      }
    }
  }
}
const centre = new Vector3(), joint = new Vector3(), end = new Vector3(), mid = new Vector3(), from = new Vector3(), q = new Quaternion();
