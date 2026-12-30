/** Klibin üstüne duruş ekleyenlerin ortak iskeleti. Kök uzayında çalışır; dünya matrisine dokunmaz. */
import { Quaternion, Vector3, type Object3D } from 'three';

export const SIDES = ['r', 'l'] as const;
const NAMES = ['hips', 'spine', 'chest', 'neck', 'head', 'clav_r', 'clav_l', 'arm_r', 'arm_l', 'leg_r', 'leg_l', 'shin_r', 'shin_l', 'foot_r', 'foot_l', 'toe_r', 'toe_l'] as const;
export type BoneName = (typeof NAMES)[number];

export class Skeleton {
  readonly bone = {} as Record<BoneName, Object3D>;
  private readonly played: { bone: Object3D; q: Quaternion }[];
  private readonly hipsAt = new Vector3();
  private kept = false;

  constructor(root: Object3D) {
    this.played = NAMES.map((name) => { const bone = this.bone[name] = root.getObjectByName(name)!; return { bone, q: bone.quaternion.clone() }; });
  }
  /** Mikserden önce: değişmeyen izi yeniden yazmadığından klibin duruşu geri konur. */
  release(): void {
    if (!this.kept) return;
    for (const { bone, q } of this.played) bone.quaternion.copy(q);
    this.bone.hips.position.copy(this.hipsAt);
  }
  /** Mikserden sonra: eklerden önceki duruş saklanır. */
  keep(): void {
    for (const { bone, q } of this.played) q.copy(bone.quaternion);
    this.hipsAt.copy(this.bone.hips.position); this.kept = true;
  }
  /** Kemiği üst kemiğinin ekseninde döndürür; bağlanma duruşu düz olduğundan eksenler gövdeninkilerdir. */
  turn(name: BoneName, x: number, y: number, z: number): void {
    const { quaternion } = this.bone[name];
    if (y) quaternion.premultiply(q.setFromAxisAngle(UP, y));
    if (x) quaternion.multiply(q.setFromAxisAngle(SIDE, x));
    if (z) quaternion.multiply(q.setFromAxisAngle(FRONT, z));
  }
}
const UP = new Vector3(0, 1, 0), SIDE = new Vector3(1, 0, 0), FRONT = new Vector3(0, 0, 1), q = new Quaternion();
