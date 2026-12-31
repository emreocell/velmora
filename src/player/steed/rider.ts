/** Binicinin duruşu: kalça eyerde, tabanlar üzengide, eller dizginde. Klibin ve öteki duruşların üstüne yazar. */
import { Quaternion, Vector3, type Object3D } from 'three';
import type { SaddleView } from '../figure';
import { clamp, ease, lerp } from '../maths';
import type { PostureFacts } from '../hero/posture';
import type { Skeleton } from '../hero/skeleton';
import { facing, Joint, Stance } from '../hero/stance';
import { WHISTLE } from './tuning';
import { lips } from './voice';

/** Hangi eller dizginde: `cast` sağı, `bow` ikisini de alır. */
export type Busy = 'none' | 'cast' | 'bow';

/** Kalça bağlanma yüksekliği, m; `HeroFigure` gövdeyi eyere bu noktadan asar. */
const HIP = 0.79;
const STRETCH = 0.99, HAND_RATE = 9;
/** Öne yatış, rad: yürürken, dörtnalda ve en çok bu eğimde; omurga ve göğse bölünür, boyun ufka döner. */
const LEAN = { calm: 0.05, rush: 0.5, steep: 0.3, spine: 0.55, chest: 0.45, neck: 0.42, head: 0.4 };
/** Silahını kaldıran doğrulur; öne yatışın bu payı silinir. */
const UPRIGHT = 0.8;
/** Dörtnalda üzengide kalkış, m; eyerin sarsıntısını bel ve diz emer. */
const RISE = 0.07, SOAK = 0.55, ROCK = 0.32, NOD = 1.1;
/** Binişte öne eğilmenin leğene düşen payı. */
const STOOP = 0.4;
/** Diz öne ve dışa, dirsek geri ve dışa bakar. Kahraman uzayı: sağ +x, ön -z. */
const KNEE = new Vector3(0.62, 0.25, -1), ELBOW = new Vector3(0.75, -0.8, 0.55);
/** Taban üzenginin bu kadar üstünde; topuk aşağıda, burun dışa. */
const ANKLE = 0.1, HEEL = 0.16, TOES = 0.32;
/** Bilek dizginin bu kadar gerisinde ve üstünde durur, m. */
const WRIST = { back: 0.055, up: 0.03 };
/** Ağzın baş kemiğine, bileğin ağza göre yeri, m; ıslık çalarken göğüs bu kadar açılır, rad. */
const LIPS = { aside: 0.012, up: -0.012, ahead: 0.125, wrist: { out: 0.115, down: 0.075, ahead: 0.05 }, arch: 0.09 }, OFF = 1e-3;

interface Limb { upper: Object3D; lower: Object3D; end: Object3D; side: 1 | -1 }

export class Rider extends Stance {
  saddle: SaddleView | null = null;
  busy: Busy = 'none';
  private legs: Limb[] | null = null;
  private arms: Limb[] = [];
  private fores: Joint[] = [];
  private wrists: Joint[] = [];
  private loose: Joint[] = [];
  /** 0..1 el ağızda, ıslık çalıyor. */ private blow = 0;
  /** 0..1 silah kalkık. */ private raised = 0;
  /** 0..1 elin dizgini tutuşu, [sol, sağ]. */ private readonly grip = [1, 1];

  constructor(private readonly root: Object3D) { super(); }

  override update(dt: number, f: PostureFacts): void {
    const own = this.salute;
    if (this.saddle) this.salute = this.saddle.raise ?? own;
    super.update(dt, f);
    this.salute = own;
    this.blow = lerp(this.blow, lips.left > 0 ? 1 : 0, ease(WHISTLE.rate, dt));
    this.raised = lerp(this.raised, this.saddle?.raise ? 1 : 0, ease(HAND_RATE, dt));
    this.grip[0] = lerp(this.grip[0]!, this.busy === 'bow' ? 0 : 1, ease(HAND_RATE, dt));
    this.grip[1] = lerp(this.grip[1]!, this.busy === 'none' ? 1 : 0, ease(HAND_RATE, dt));
  }

  override apply(body: Skeleton): void {
    // Mikserin yazmadığı ön kol, benim yazdığımda kalmasın.
    for (const j of this.loose) { j.read(); j.bone.quaternion.copy(j.played); }
    super.apply(body);
    const { saddle } = this;
    if (this.blow > OFF) { this.legs ??= this.find(body); this.whistle(body); }
    if (!saddle || saddle.share <= 0) return;
    this.legs ??= this.find(body);
    this.sit(body, saddle);
    this.root.updateWorldMatrix(true, false);
    for (const limb of this.legs) this.leg(limb, saddle);
    for (let i = 0; i < this.arms.length; i++) this.hold(this.arms[i]!, i, saddle);
  }

  private find(body: Skeleton): Limb[] {
    const { bone } = body, under = (o: Object3D, name: string): Object3D => o.getObjectByName(name)!;
    this.arms = (['l', 'r'] as const).map((s) => ({ upper: bone[`arm_${s}`], lower: under(bone[`arm_${s}`], `fore_${s}`), end: under(bone[`arm_${s}`], `wrist_${s}`), side: s === 'r' ? 1 : -1 }));
    this.fores = this.arms.map((a) => new Joint(a.lower)); this.wrists = this.arms.map((a) => new Joint(a.end));
    this.loose = [...this.fores, ...this.wrists];
    return (['l', 'r'] as const).map((s) => ({ upper: bone[`leg_${s}`], lower: bone[`shin_${s}`], end: bone[`foot_${s}`], side: s === 'r' ? 1 : -1 }));
  }

  private sit(body: Skeleton, s: SaddleView): void {
    const k = clamp(s.share, 0, 1), { hips } = body.bone, { vault } = s, seated = vault ? vault.seated : 1, bent = vault ? vault.lean : 0;
    const soak = clamp(-s.bounce * SOAK, -0.06, 0.06) * seated, rush = s.rush * seated;
    hips.position.lerp(at.set(0, HIP + RISE * rush + soak, 0.02 - (0.07 + ROCK * soak) * rush), k);
    hips.quaternion.slerp(turn.setFromAxisAngle(SIDE, -(LEAN.calm + LEAN.rush * 0.35 * rush + bent * STOOP)), k);
    const lean = ((LEAN.calm + LEAN.rush * rush * (1 - UPRIGHT * this.raised) + s.bounce * NOD + clamp(s.pitch, 0, LEAN.steep) * 0.5) * seated + bent * (1 - STOOP)) * k;
    body.turn('spine', -lean * LEAN.spine, s.twist * 0.45 * k, 0);
    body.turn('chest', -lean * LEAN.chest, s.twist * 0.55 * k, 0);
    body.turn('neck', lean * LEAN.neck, 0, 0);
    body.turn('head', lean * LEAN.head, 0, 0);
  }

  private leg(limb: Limb, s: SaddleView): void {
    const i = limb.side === 1 ? 1 : 0, { vault } = s, k = vault ? s.share * vault.feetShare[i] : s.share;
    if (k <= 0) return;
    this.local(vault ? vault.feet[i] : s.stirrups[i], goal).y += ANKLE;
    if (!this.bend(limb, goal, pole.set(KNEE.x * limb.side, KNEE.y, KNEE.z))) return;
    const { upper, lower, end } = limb;
    // Bağlanma duruşu düzdür: y kemiğin tersine, z diz ekseninin arkasına bakar.
    facing(axis.copy(first).negate(), back.copy(pole).negate(), upperQ); aim(upperQ, lower, first);
    facing(axis.copy(second).negate(), back, lowerQ); aim(lowerQ, end, second);
    facing(axis.set(0, 1, HEEL), back.set(-TOES * limb.side, 0, 1), endQ);
    end.quaternion.slerp(turn.copy(lowerQ).invert().multiply(endQ), k);
    lower.quaternion.slerp(turn.copy(upperQ).invert().multiply(lowerQ), k);
    upper.quaternion.slerp(held.invert().multiply(upperQ), k);
  }

  private hold(limb: Limb, i: number, s: SaddleView): void {
    const { upper, lower, end } = limb, joint = this.fores[i]!, { vault } = s, k = s.share * this.grip[i]! * (vault ? vault.handShare[i as 0 | 1] : 1);
    if (k <= 0) return;
    joint.read();
    this.local(vault ? vault.hands[i]! : s.reins[i]!, goal); goal.z += WRIST.back; goal.y += WRIST.up;
    if (!this.bend(limb, goal, pole.set(ELBOW.x * limb.side, ELBOW.y, ELBOW.z))) return;
    aim(upperQ.copy(held).multiply(upper.quaternion), lower, first);
    aim(lowerQ.copy(upperQ).multiply(joint.played), end, second);
    joint.turn.copy(upperQ).invert().multiply(lowerQ); joint.write(k);
    upper.quaternion.slerp(held.invert().multiply(upperQ), k);
  }

  /** Boştaki elin parmakları ağızda, dirsek yanda; bacaklar kendi adımında kalır. */
  private whistle(body: Skeleton): void {
    const i = lips.right ? 1 : 0, limb = this.arms[i]!, { upper, lower, end, side } = limb, hand = this.wrists[i]!, fore = this.fores[i]!, k = this.blow, { head } = body.bone;
    body.turn('chest', LIPS.arch * k, 0, 0); body.turn('head', LIPS.arch * k, 0, 0);
    this.root.updateWorldMatrix(true, false); head.updateWorldMatrix(true, false);
    mouth.set(LIPS.aside * side, LIPS.up, -LIPS.ahead); this.local(head.localToWorld(mouth), mouth);
    goal.set(mouth.x + LIPS.wrist.out * side, mouth.y - LIPS.wrist.down, mouth.z - LIPS.wrist.ahead);
    fore.read(); hand.read();
    if (!this.bend(limb, goal, pole.set(side, -0.55, 0.1))) return;
    aim(upperQ.copy(held).multiply(upper.quaternion), lower, first);
    aim(lowerQ.copy(upperQ).multiply(fore.played), end, second);
    aim(endQ.copy(lowerQ).multiply(hand.played), end.getObjectByName(side === 1 ? 'hand_r' : 'hand_l')!, back.subVectors(mouth, goal).normalize());
    hand.turn.copy(lowerQ).invert().multiply(endQ); hand.write(k);
    fore.turn.copy(upperQ).invert().multiply(lowerQ); fore.write(k);
    upper.quaternion.slerp(held.invert().multiply(upperQ), k);
  }

  private local(world: Vector3, out: Vector3): Vector3 { return this.root.worldToLocal(out.copy(world)); }

  /** İki kemiğin yönlerini `first` ve `second`a, üst kemiğin taşıyıcısını `held`e yazar. */
  private bend({ upper, lower, end }: Limb, target: Vector3, towards: Vector3): boolean {
    held.identity(); at.copy(upper.position);
    for (let o = upper.parent; o && (o as { isBone?: boolean }).isBone; o = o.parent) { at.applyQuaternion(o.quaternion).add(o.position); held.premultiply(o.quaternion); }
    const l1 = lower.position.length(), l2 = end.position.length();
    reach.subVectors(target, at);
    const far = clamp(reach.length(), Math.abs(l1 - l2) + 0.02, (l1 + l2) * STRETCH);
    if (reach.lengthSq() < 1e-6) return false;
    reach.normalize();
    const along = (l1 * l1 - l2 * l2 + far * far) / (2 * far), out = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    towards.addScaledVector(reach, -towards.dot(reach)).normalize();
    first.copy(reach).multiplyScalar(along).addScaledVector(towards, out);
    second.copy(reach).multiplyScalar(far).sub(first).normalize(); first.normalize();
    return true;
  }
}

/** Kemiği, ucu `towards` yönüne bakana dek en kısa yoldan çevirir. */
const aim = (q: Quaternion, end: Object3D, towards: Vector3): void => { q.premultiply(arc.setFromUnitVectors(axis.copy(end.position).normalize().applyQuaternion(q), towards)); };
const SIDE = new Vector3(1, 0, 0);
const held = new Quaternion(), upperQ = new Quaternion(), lowerQ = new Quaternion(), endQ = new Quaternion(), turn = new Quaternion(), arc = new Quaternion();
const at = new Vector3(), goal = new Vector3(), pole = new Vector3(), reach = new Vector3(), first = new Vector3(), second = new Vector3(), mouth = new Vector3(), axis = new Vector3(), back = new Vector3();
