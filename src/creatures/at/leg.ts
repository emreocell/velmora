import { MathUtils as M, Quaternion, Vector3, type Object3D } from 'three';
import type { Stride } from './gait';

/** Nalın ekleme göre tabanı, m (iskelet.py ve klip.py). */
const SOLE = -40 / 448, CLEAR = 0.028, SLIDE = 0.045, LIFT = 0.075, SWING = 0.22;
const X = new Vector3(1, 0, 0), axis = new Vector3(), foot = new Vector3(), pivot = new Vector3();
const sole = new Vector3(), q = new Quaternion(), parent = new Quaternion(), ankle = new Quaternion();

export class Leg {
  private readonly upper: Object3D;
  private readonly rest: Vector3;
  private readonly front: boolean;
  private readonly played = new Quaternion();
  private readonly tip = new Quaternion();

  constructor(private readonly hoof: Object3D, private readonly index: number) {
    this.front = index < 2;
    let joint = hoof;
    for (let i = 0; i < (this.front ? 5 : 4); i++) joint = joint.parent!;
    this.upper = joint;
    this.rest = joint.position.clone();
  }

  restore(): void {
    this.upper.position.copy(this.rest);
    this.upper.quaternion.copy(this.played);
    this.hoof.quaternion.copy(this.tip);
  }

  /** Gövde uzayında kürek/kalça ve nal. Yalnız bacak zincirini yürüt. */
  private locate(root: Object3D): void {
    foot.copy(this.hoof.position); ankle.identity();
    for (let o = this.hoof.parent!; o !== this.upper.parent; o = o.parent!) {
      foot.applyQuaternion(o.quaternion).add(o.position); ankle.premultiply(o.quaternion);
    }
    pivot.copy(this.rest); parent.identity();
    for (let o = this.upper.parent!; o !== root; o = o.parent!) {
      pivot.applyQuaternion(o.quaternion).add(o.position); parent.premultiply(o.quaternion);
    }
    foot.sub(this.rest).applyQuaternion(parent).add(pivot);
    ankle.premultiply(parent);
  }

  plant(root: Object3D, stride: Stride, share: number): void {
    this.played.copy(this.upper.quaternion);
    this.tip.copy(this.hoof.quaternion);
    this.locate(root);
    const phase = stride.local[this.index]!;
    const travel = phase * stride.length;
    const part = Math.abs(travel) / stride.half;
    const hold = (1 - M.smoothstep(part, 0.91, 1.9)) * (1 - M.smoothstep(Math.abs(phase), 0.32, 0.46));
    const mid = this.front ? -287 / 448 - 0.03 - stride.reach : 349 / 448 - 0.19 - stride.reach * 0.4;
    q.copy(ankle).multiply(this.tip);
    // Ökçe önce değer, uç en son ayrılır. İkisinin arasında taban düzdür.
    const toe = this.front ? -52 / 448 : -49 / 448, heel = this.front ? 25 / 448 : 31 / 448;
    const end = sole.set(0, 0, 1).applyQuaternion(q).y > 0 ? toe : heel;
    sole.set(0, SOLE, end).applyQuaternion(q);
    const error = (mid + travel + end - foot.z - sole.z) * hold;
    // Omuz açılırken nalın eğimini koru. Destek dışında düzeltmeyi bırak.
    const dy = foot.y - pivot.y, dz = foot.z - pivot.z;
    const angle = SWING * Math.tanh(error / (SWING * Math.min(-0.6, dy))) * share;
    const s = Math.sin(angle), c = Math.cos(angle);
    parent.invert(); ankle.invert();
    this.upper.quaternion.premultiply(q.setFromAxisAngle(axis.copy(X).applyQuaternion(parent), angle));
    this.hoof.quaternion.premultiply(q.setFromAxisAngle(axis.copy(X).applyQuaternion(ankle), -angle));
    const height = pivot.y + c * dy - s * dz + sole.y;
    const ground = CLEAR * M.smoothstep(part, 0.95, 1.25);
    const lift = M.clamp((ground - height) * (height < ground ? 1 : hold), -SLIDE, LIFT);
    const slide = M.clamp(error - (s * dy + (c - 1) * dz), -SLIDE, SLIDE);
    this.upper.position.addScaledVector(axis.set(0, lift, slide).applyQuaternion(parent), share);
  }
}
