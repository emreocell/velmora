/** Yönle yazılmış duruşu iskelete geçirir. Her uzvun kendi yayı vardır: gövde önce varır, eller ve ayaklar savrulup oturur. */
import { Euler, Quaternion, Vector3, type Object3D } from 'three';
import { clamp, lerp, Spring } from '../maths';
import type { Pose, Triple } from './flightPoses';
import type { Skeleton } from './skeleton';

/** Yayların [sıklık (Hz), sönüm] değeri: kalça ağır, el hafif; sönüm düştükçe taşma büyür. */
const FEEL = { body: [2.5, 0.78], trunk: [3, 0.7], head: [3.8, 0.8], arm: [2.6, 0.6], hand: [2.1, 0.5], leg: [2.1, 0.62], foot: [1.7, 0.5] } as const;
type Part = keyof typeof FEEL;
const TRIPLES = ['body', 'spine', 'chest', 'neck', 'head', 'armR', 'foreR', 'armL', 'foreL', 'staff', 'legR', 'shinR', 'legL', 'shinL'] as const;
type Slot = (typeof TRIPLES)[number];
const PART: Record<Slot, Part> = { body: 'body', spine: 'trunk', chest: 'trunk', neck: 'head', head: 'head', armR: 'arm', foreR: 'hand', armL: 'arm', foreL: 'hand', staff: 'hand', legR: 'leg', shinR: 'foot', legL: 'leg', shinL: 'foot' };
const sprung = (part: Part): Spring => new Spring(0, FEEL[part][0], FEEL[part][1]);
/** Bilek silahı doğrultmak için en çok bu kadar bükülür, radyan. */
const WRIST_MOST = 1.5;
/** Omuz, kol başın üstüne çıkınca köprücükle birlikte yükselir. */
const SHRUG = 0.42;

const mutable = (): Record<Slot, [number, number, number]> & { lift: number; feet: [number, number] } =>
  ({ ...Object.fromEntries(TRIPLES.map((s) => [s, [0, 0, 0]])), lift: 0, feet: [0, 0] }) as never;

/** Karışan duruş: ağırlıkla üst üste biner, yaylar onu kovalar. */
export class PoseMix {
  readonly goal = mutable();
  start(p: Pose): void { for (const s of TRIPLES) for (let i = 0; i < 3; i++) this.goal[s][i] = p[s][i]!; this.goal.lift = p.lift; this.goal.feet[0] = p.feet[0]; this.goal.feet[1] = p.feet[1]; }
  over(p: Pose, k: number): void {
    if (k <= 0) return;
    for (const s of TRIPLES) { const g = this.goal[s], q = p[s]; for (let i = 0; i < 3; i++) g[i] = lerp(g[i]!, q[i]!, k); }
    this.goal.lift = lerp(this.goal.lift, p.lift, k); this.goal.feet[0] = lerp(this.goal.feet[0], p.feet[0], k); this.goal.feet[1] = lerp(this.goal.feet[1], p.feet[1], k);
  }
}

export class Puppet {
  readonly mix = new PoseMix();
  readonly now = mutable();
  private readonly springs = Object.fromEntries(TRIPLES.map((s) => [s, [0, 1, 2].map(() => sprung(PART[s]))])) as Record<Slot, Spring[]>;
  private readonly lift = sprung('body');
  private readonly feet = [sprung('foot'), sprung('foot')];
  private readonly limbs: { arm: Object3D; clav: Object3D; fore: Object3D; wrist: Object3D; hand: Object3D; armRest: Vector3; foreRest: Vector3 }[];
  private readonly legs: { leg: Object3D; shin: Object3D; foot: Object3D; legRest: Vector3; shinRest: Vector3 }[];
  private readonly saved: { bone: Object3D; q: Quaternion }[];
  private touched = false;

  constructor(private readonly body: Skeleton) {
    const root = body.bone.hips, find = (n: string): Object3D => root.getObjectByName(n)!;
    this.limbs = (['r', 'l'] as const).map((s) => { const fore = find(`fore_${s}`), wrist = find(`wrist_${s}`); return { arm: body.bone[`arm_${s}`], clav: body.bone[`clav_${s}`], fore, wrist, hand: find(`hand_${s}`), armRest: fore.position.clone().normalize(), foreRest: wrist.position.clone().normalize() }; });
    this.legs = (['r', 'l'] as const).map((s) => { const shin = body.bone[`shin_${s}`], foot = body.bone[`foot_${s}`]; return { leg: body.bone[`leg_${s}`], shin, foot, legRest: shin.position.clone().normalize(), shinRest: foot.position.clone().normalize() }; });
    this.saved = this.limbs.flatMap(({ fore, wrist }) => [fore, wrist]).map((bone) => ({ bone, q: bone.quaternion.clone() }));
  }

  /** Mikserden önce: ortak iskeletin saklamadığı önkol ve bilek klibin duruşuna döner. */
  release(): void { if (this.touched) for (const { bone, q } of this.saved) bone.quaternion.copy(q); this.touched = false; }

  /** `stiff` 0..1: yaylar yerine doğrudan hedefe yaklaşma payı; vuruşlar bununla keskinleşir. */
  chase(dt: number, stiff = 0): void {
    const { goal } = this.mix;
    for (const s of TRIPLES) for (let i = 0; i < 3; i++) this.now[s][i] = drive(this.springs[s][i]!, goal[s][i]!, dt, stiff);
    this.now.lift = drive(this.lift, goal.lift, dt, stiff);
    for (let i = 0; i < 2; i++) this.now.feet[i] = drive(this.feet[i]!, goal.feet[i]!, dt, stiff);
  }
  /** Beklemeden hedefe oturur. */
  snap(): void {
    const { goal } = this.mix;
    for (const s of TRIPLES) for (let i = 0; i < 3; i++) this.springs[s][i]!.set(goal[s][i]!);
    this.lift.set(goal.lift); this.feet.forEach((f, i) => f.set(goal.feet[i]!));
  }

  /** Duruşu klibin üstüne yazar. `w` bütün beden, `upper` belden yukarısının payı; `armed` sağ elde silah var. */
  apply(w: number, upper: number, armed: boolean): void {
    const { bone } = this.body, n = this.now, up = w * upper;
    for (const s of this.saved) s.q.copy(s.bone.quaternion);
    this.touched = true;
    bone.hips.position.y += n.lift * w;
    for (const name of ['spine', 'chest', 'neck', 'head'] as const) bone[name].quaternion.slerp(euler(n[name]), up);
    this.limbs.forEach((l, i) => {
      const a = unit(i ? n.armL : n.armR, dir), high = SHRUG * clamp(a.y, 0, 1) * (i ? 1 : -1);
      l.clav.quaternion.slerp(shrug.setFromAxisAngle(FRONT, -high), up);
      a.applyQuaternion(inverse.copy(shrug).invert());
      const armQ = aim.setFromUnitVectors(l.armRest, a); l.arm.quaternion.slerp(armQ, up);
      parent.copy(shrug).multiply(armQ);
      const f = unit(i ? n.foreL : n.foreR, dir).applyQuaternion(inverse.copy(parent).invert()), foreQ = fore.setFromUnitVectors(l.foreRest, f);
      l.fore.quaternion.slerp(foreQ, up);
      parent.multiply(foreQ);
      wristQ.identity();
      if (i === 0 && armed) {
        const from = axis.copy(UP).applyQuaternion(l.hand.quaternion), to = unit(n.staff, dir).applyQuaternion(inverse.copy(parent).invert()), angle = from.angleTo(to);
        wristQ.slerp(aim.setFromUnitVectors(from, to), angle > WRIST_MOST ? WRIST_MOST / angle : 1);
      }
      l.wrist.quaternion.slerp(wristQ, up);
    });
    this.legs.forEach((l, i) => {
      const legQ = aim.setFromUnitVectors(l.legRest, unit(i ? n.legL : n.legR, dir)); l.leg.quaternion.slerp(legQ, w);
      const s = unit(i ? n.shinL : n.shinR, dir).applyQuaternion(inverse.copy(legQ).invert()); l.shin.quaternion.slerp(fore.setFromUnitVectors(l.shinRest, s), w);
      l.foot.quaternion.slerp(wristQ.setFromAxisAngle(SIDE, n.feet[i]!), w);
    });
  }
}

const drive = (s: Spring, goal: number, dt: number, stiff: number): number => { s.step(goal, dt); if (stiff > 0) { s.value = lerp(s.value, goal, stiff); s.velocity *= 1 - stiff; } return s.value; };
const unit = (t: Triple, out: Vector3): Vector3 => out.set(t[0], t[1], t[2]).normalize();
const euler = (t: Triple): Quaternion => turnQ.setFromEuler(angles.set(t[0], t[1], t[2], 'YXZ'));
const UP = new Vector3(0, 1, 0), SIDE = new Vector3(1, 0, 0), FRONT = new Vector3(0, 0, 1);
const dir = new Vector3(), axis = new Vector3(), angles = new Euler();
const turnQ = new Quaternion(), aim = new Quaternion(), fore = new Quaternion(), wristQ = new Quaternion(), parent = new Quaternion(), inverse = new Quaternion(), shrug = new Quaternion();
