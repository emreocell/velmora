import * as T from 'three';
import type { Skeleton } from '../koruyucu/skeleton';

type Vec = readonly [number, number, number];
/** Elin yeri ve parmakların yönü, koruyucunun uzayında; `grip` 0 açık, 1 yumruk. Sağ el x'te aynalanır. */
export interface Grip { at: Vec; to: Vec; grip?: number }
/** Üst çift ve alt çift; tek değer iki yana aynalanır, ikili [sol, sağ] ayrı ayrıdır ve aynalanmadan okunur. */
export interface Hold { up: Grip | readonly [Grip, Grip]; low?: Grip | readonly [Grip, Grip] }
interface Arm {
  readonly shoulder: T.Bone; readonly elbow: T.Bone; readonly wrist: T.Bone; readonly knuckle: T.Bone;
  readonly a: T.Vector3; readonly b: T.Vector3; readonly upper: T.Quaternion; readonly lower: T.Quaternion; readonly palm: T.Quaternion; readonly curl: T.Vector3;
  /** Yay: el yeri, parmak yönü, kavrayış. */ readonly now: Float32Array; readonly speed: Float32Array; readonly goal: Float32Array;
  readonly pull: T.Vector3; pulled: number; side: number; heavy: number;
}
const HANDS = [['_n', 0], ['_p', 0], ['b_n', 1], ['b_p', 1]] as const;
/** Heykelde elin yönü ve avucun baktığı yer (artı x yanı). */
const REST: readonly (readonly [Vec, Vec])[] = [[[0.52, 0.75, -0.25], [-0.55, 0.1, -0.8]], [[0.3, -0.75, -0.45], [-0.75, -0.35, 0.35]]];
const VALUES = 7, DAMPING = 0.74, STEP = 0.35;
/** Kök uzar: kolun boyu en çok bu katına çıkar. */
const STRETCH = 1.75, FULL = 0.985, FIST = 1.35, SHORT = 0.35;
const POLE: readonly Vec[] = [[0.75, 1, 0.35], [1, 0.45, 0.2]];
const PALM: Vec = [0, -1, -0.55];

/** Dört kök kol: eller hedefe gider, dirsek kendiliğinden bükülür, yetmeyen kol uzar. */
export class Arms {
  readonly hands = HANDS.map(() => new T.Vector3());
  snap = 5;
  private readonly arms: Arm[];
  private readonly m = new T.Matrix4();
  private readonly inv = new T.Matrix4();
  private readonly basis = new T.Matrix4();
  private readonly to = new T.Vector3();
  private readonly dir = new T.Vector3();
  private readonly n = new T.Vector3();
  private readonly u = new T.Vector3();
  private readonly y = new T.Vector3();
  private readonly q = new T.Quaternion();
  private readonly turn = new T.Quaternion();

  constructor(private readonly view: Skeleton, private readonly holds: Readonly<Record<string, Hold>>, private readonly fallback: string) {
    this.arms = HANDS.map(([tail, pair], i) => {
      const s = i % 2 ? 1 : -1, a = view.rest(`dirsek${tail}`).clone(), b = view.rest(`el${tail}`).clone(), n = new T.Vector3().crossVectors(b, a).normalize(), [d, p] = REST[pair]!;
      const hand = new T.Vector3(d[0] * s, d[1], d[2]).normalize(), palm = new T.Vector3(p[0] * s, p[1], p[2]), curl = new T.Vector3().crossVectors(hand, palm).normalize();
      const [shoulder, elbow, wrist, knuckle] = [`kol${tail}`, `dirsek${tail}`, `el${tail}`, `par${tail}`].map((name) => view.bone(name)) as [T.Bone, T.Bone, T.Bone, T.Bone];
      return { shoulder, elbow, wrist, knuckle, a, b, curl, upper: this.frame(a, n, new T.Quaternion()).invert(), lower: this.frame(b, n, new T.Quaternion()).invert(), palm: this.frame(hand, curl, new T.Quaternion()).invert(), now: new Float32Array(VALUES), speed: new Float32Array(VALUES), goal: new Float32Array(VALUES), pull: new T.Vector3(), pulled: 0, side: s, heavy: pair ? 1.12 : 0.92 };
    });
    this.aim(fallback);
    this.jump();
  }
  aim(name: string): void {
    const { up, low } = this.holds[name] ?? this.holds[this.fallback]!, lower = low ?? this.holds[this.fallback]!.low!;
    this.arms.forEach((arm, i) => {
      const pair = i < 2 ? up : lower, [g, s] = 'to' in pair ? [pair, arm.side] as const : [pair[i % 2]!, 1] as const;
      arm.goal.set([g.at[0] * s, g.at[1], g.at[2], g.to[0] * s, g.to[1], g.to[2], g.grip ?? 0.15]);
    });
  }
  jump(): void { for (const a of this.arms) { a.now.set(a.goal); a.speed.fill(0); a.pulled = 0; } }
  /** Bu karede eli dünyadaki yere çeker. */
  reach(i: number, at: T.Vector3, k: number): void { const a = this.arms[i]!; a.pull.copy(at); a.pulled = k; }
  /** Ek salınım: poz üstüne nefes. */
  sway(i: number, x: number, y: number, z: number): void { const { goal } = this.arms[i]!; goal[0]! += x; goal[1]! += y; goal[2]! += z; }
  kick(i: number, x: number, y: number, z: number): void { const { speed } = this.arms[i]!; speed[0]! += x; speed[1]! += y; speed[2]! += z; }

  update(dt: number, group: T.Object3D): void {
    this.view.bone('gogus').updateWorldMatrix(true, false);
    this.inv.copy(group.matrixWorld).invert();
    this.m.copy(this.view.bone('gogus').matrixWorld).invert().multiply(group.matrixWorld);
    this.turn.setFromRotationMatrix(this.basis.extractRotation(this.m));
    for (const arm of this.arms) {
      if (arm.pulled) { this.to.copy(arm.pull).applyMatrix4(this.inv); for (let k = 0; k < 3; k++) arm.goal[k]! += (this.to.getComponent(k) - arm.goal[k]!) * arm.pulled; arm.pulled = 0; }
      const w = this.snap * arm.heavy, parts = Math.max(1, Math.ceil(dt * w / STEP)), h = dt / parts, { now, speed, goal } = arm;
      for (let n = 0; n < parts; n++) for (let k = 0; k < VALUES; k++) { speed[k]! += ((goal[k]! - now[k]!) * w * w - 2 * DAMPING * w * speed[k]!) * h; now[k]! += speed[k]! * h; }
      this.solve(arm);
    }
    // Eller pozdan sonra okunur: vuruş tam elin indiği yerdedir.
    this.arms.forEach((a, i) => { a.knuckle.updateWorldMatrix(true, false); this.hands[i]!.setFromMatrixPosition(a.knuckle.matrixWorld); });
  }
  /** Hepsi göğsün uzayında: omuz, dirsek ve el için birer çatı kurulur. */
  private solve(arm: Arm): void {
    const { to, dir, u, n, q } = this, { now, a, b } = arm, pole = POLE[+(arm.heavy > 1)]!;
    to.fromArray(now).applyMatrix4(this.m).sub(arm.shoulder.position);
    const l0 = a.length(), l1 = b.length(), long = to.length(), grow = T.MathUtils.clamp(long / ((l0 + l1) * FULL), 1, STRETCH), la = l0 * grow, lb = l1 * grow, d = T.MathUtils.clamp(long, (la + lb) * SHORT, (la + lb) * 0.999);
    dir.copy(to).normalize();
    to.copy(dir).multiplyScalar(d);
    u.set(pole[0] * arm.side, pole[1], pole[2]).applyQuaternion(this.turn);
    u.addScaledVector(dir, -u.dot(dir)).normalize();
    n.crossVectors(dir, u).normalize();
    const cos = T.MathUtils.clamp((la * la + d * d - lb * lb) / (2 * la * d), -1, 1), sin = Math.sqrt(1 - cos * cos);
    u.multiplyScalar(sin).addScaledVector(dir, cos);
    this.frame(u, n, arm.shoulder.quaternion).multiply(arm.upper);
    to.addScaledVector(u, -la).normalize();
    this.frame(to, n, q).multiply(arm.lower);
    arm.elbow.quaternion.copy(arm.shoulder.quaternion).invert().multiply(q);
    arm.elbow.position.copy(a).multiplyScalar(grow);
    arm.wrist.position.copy(b).multiplyScalar(grow);
    dir.set(now[3]!, now[4]!, now[5]!).normalize().applyQuaternion(this.turn);
    u.set(...PALM).applyQuaternion(this.turn);
    n.crossVectors(dir, u);
    if (n.lengthSq() < 1e-4) n.set(1, 0, 0);
    this.frame(dir, n.normalize(), arm.wrist.quaternion).multiply(arm.palm).premultiply(q.invert());
    arm.knuckle.quaternion.setFromAxisAngle(arm.curl, now[6]! * FIST);
  }
  /** x ekseni `x` yönünde, z ekseni `z` yönünde olan dönüş. */
  private frame(x: T.Vector3, z: T.Vector3, out: T.Quaternion): T.Quaternion {
    F.copy(x).normalize();
    return out.setFromRotationMatrix(BASIS.makeBasis(F, this.y.crossVectors(z, F).normalize(), z));
  }
}
const F = new T.Vector3(), BASIS = new T.Matrix4();
