/** Ödül duruşu: dururken sağ kol silahı kaldırır, gövde kendi hâlinde nefes alır. Kol iki kemikli ters kinematikle kurulur; bilek ve dirsek kavrayan elden geriye döner. */
import { Matrix4, Quaternion, Vector3, type Object3D } from 'three';
import type { Weapon } from '../../contracts';
import { clamp, ease } from '../maths';
import { Posture, type PostureFacts } from './posture';
import type { Skeleton } from './skeleton';

/** Kahraman uzayında bir el. */
export interface Pose { /** Elin omuza göre yeri, m. */ at: Vector3; /** Silahın yönü. */ up: Vector3; /** Silahın z'si. */ front?: Vector3; /** Dirseğin baktığı yan. */ elbow: Vector3 }
interface Salute extends Pose { /** Göğüs ve baş silaha döner, rad. */ turn: number; tip: number }
/** Kahraman uzayında: sağ +x, ön -z. Kılıç başın sağında göğe uzanır, asa yanda dimdik durur. */
const SALUTES: Record<'sword' | 'staff', Salute> = {
  sword: { at: new Vector3(0.17, 0.33, -0.17), up: new Vector3(0.2, 0.96, -0.16).normalize(), elbow: new Vector3(1, -0.35, 0.1), turn: 0.16, tip: 0.1 },
  staff: { at: new Vector3(0.27, 0.05, -0.27), up: new Vector3(0.05, 1, -0.04).normalize(), elbow: new Vector3(0.7, -1, 0.35), turn: 0.1, tip: 0.05 },
};
const RATE = 9, OFF = 1e-3, STRETCH = 0.985;

/** Mikser değişmeyen izi yeniden yazmaz: eklemin klipteki duruşu burada saklanır. */
export class Joint {
  readonly played = new Quaternion(); private readonly posed = new Quaternion(NaN); readonly turn = new Quaternion();
  constructor(readonly bone: Object3D) {}
  read(): void { const { quaternion } = this.bone; if (!quaternion.equals(this.posed)) this.played.copy(quaternion); }
  write(share: number): void { this.bone.quaternion.copy(this.posed.slerpQuaternions(this.played, this.turn, share)); }
}

/** İki kemikli kol: eli omza göre bir yere, tuttuğunu bir yöne götürür. */
export class Lift {
  readonly joints: readonly [upper: Joint, fore: Joint, wrist: Joint]; private readonly hand: Object3D;
  constructor(seat: Object3D, side: 'r' | 'l') { const find = (name: string): Object3D => seat.getObjectByName(`${name}_${side}`)!; this.joints = [new Joint(seat), new Joint(find('fore')), new Joint(find('wrist'))]; this.hand = find('hand'); }
  /** Önce `Joint.read`. `up` tutulanın y'si; `front` z'si, yoksa parmaklar ön kolun gittiği yere bakar. */
  aim({ at, up, elbow, front }: Pose, share: number): void {
    const { hand, joints: [upper, fore, wrist] } = this;
    heldBy(upper.bone, root);
    const l1 = fore.bone.position.length(), l2 = wrist.bone.position.length(), far = Math.min(at.length(), (l1 + l2) * STRETCH);
    to.copy(at).normalize();
    const along = (l1 * l1 - l2 * l2 + far * far) / (2 * far), out = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    side.copy(elbow).addScaledVector(to, -elbow.dot(to)).normalize();
    first.copy(to).multiplyScalar(along).addScaledVector(side, out); second.copy(to).multiplyScalar(far).sub(first).normalize(); first.normalize();
    // Kavrama ekseni silahın yönüne, parmaklar ön kolun gittiği yere bakar.
    grip.set(0, 1, 0).applyQuaternion(hand.quaternion); reach.copy(hand.position); if (front) reach.set(0, 0, 1).applyQuaternion(hand.quaternion);
    facing(up, front ?? second, world); facing(grip, reach, local);
    wrist.turn.copy(world).multiply(local.invert());
    swing(fore.turn.copy(wrist.turn).multiply(local.copy(wrist.played).invert()), wrist.bone, second);
    swing(upper.turn.copy(fore.turn).multiply(local.copy(fore.played).invert()), fore.bone, first);
    wrist.turn.premultiply(local.copy(fore.turn).invert()); fore.turn.premultiply(local.copy(upper.turn).invert()); upper.turn.premultiply(root.invert());
    for (const j of this.joints) j.write(clamp(share, 0, 1));
  }
}
/** Kemiği, ucu `towards` yönüne bakana dek en kısa yoldan çevirir. */
const swing = (q: Quaternion, end: Object3D, towards: Vector3): void => { q.premultiply(local.setFromUnitVectors(bone.copy(end.position).normalize().applyQuaternion(q), towards)); };

export class Stance extends Posture {
  /** Kaldırılan silah. */ salute: Weapon | null = null;
  private pose: Salute = SALUTES.sword;
  private share = 0;
  private arm: Lift | null = null;

  override update(dt: number, f: PostureFacts): void {
    super.update(dt, f);
    const { salute } = this; if (salute && salute !== 'bow') this.pose = SALUTES[salute];
    this.share += ((salute && salute !== 'bow' ? 1 : 0) - this.share) * ease(RATE, dt);
  }
  override reset(f: PostureFacts): void { super.reset(f); this.share = 0; }

  override apply(body: Skeleton): void {
    super.apply(body);
    if (this.share < OFF && !this.arm) return;
    const arm = this.arm ??= new Lift(body.bone.arm_r, 'r'), { pose, share } = this, [, fore, wrist] = arm.joints;
    for (const j of arm.joints) j.read();
    if (share < OFF) { for (const j of [fore, wrist]) j.write(0); return; }
    body.turn('chest', pose.tip * share, -pose.turn * share, 0); body.turn('head', pose.tip * share, -pose.turn * share, 0);
    arm.aim(pose, share);
  }
}

/** Kemiğin üstündekilerin toplam dönüşü, kahraman uzayında. */
const heldBy = (from: Object3D, out: Quaternion): void => { out.identity(); for (let o = from.parent; o && (o as { isBone?: boolean }).isBone; o = o.parent) out.premultiply(o.quaternion); };
/** y'si `up`, z'si `front`un ona dik payı olan dönüş. */
export const facing = (up: Vector3, front: Vector3, out: Quaternion): void => { ay.copy(up).normalize(); ax.crossVectors(ay, front).normalize(); az.crossVectors(ax, ay); out.setFromRotationMatrix(frame.makeBasis(ax, ay, az)); };

const root = new Quaternion(), world = new Quaternion(), local = new Quaternion(), frame = new Matrix4();
const to = new Vector3(), side = new Vector3(), first = new Vector3(), second = new Vector3(), grip = new Vector3(), reach = new Vector3(), bone = new Vector3(), ax = new Vector3(), ay = new Vector3(), az = new Vector3();
