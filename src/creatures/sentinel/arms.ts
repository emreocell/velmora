import * as T from 'three';
import type { Skeleton } from '../koruyucu/skeleton';

type Vec = readonly [number, number, number];
/** Yumruğun yeri, nöbetçinin uzayında; `pole` dirseğin baktığı yan. Sağ kol için yazılır, sol x'te aynalanır. */
export interface Fist { at: Vec; pole?: Vec }
/** Tek değer iki yana aynalanır; ikili [sol, sağ] ayrı ayrıdır, solu aynalanmadan okunur. */
export type Hold = Fist | readonly [Fist, Fist];
interface Arm {
  readonly shoulder: T.Bone; readonly elbow: T.Bone; readonly wrist: T.Bone; readonly band: T.Bone;
  readonly a: T.Vector3; readonly b: T.Vector3; readonly c: T.Vector3; readonly upper: T.Quaternion; readonly lower: T.Quaternion;
  readonly now: Float32Array; readonly speed: Float32Array; readonly goal: Float32Array;
  readonly pull: T.Vector3; pulled: number; loose: number; side: number; l0: number; l1: number; heavy: number;
}
const POLE: Vec = [0.75, 0, 0.75], REST_POLE: Vec = [0.25, 0, 1];
const VALUES = 6, DAMPING = 0.72, STEP = 0.35;
/** Bilekten yumruğun ortasına, m. */
export const KNUCKLE = 1.38;
/** Eklemler aralanır: kolun boyu en çok bu katına çıkar. Kopuk yumruk bilekten en az `GAP` m açıkta durur. */
const STRETCH = 1.3, FULL = 0.985, SHORT = 0.42, GAP = 1.5;

/** İki kule kol: yumruk hedefe gider, dirsek kendiliğinden bükülür. Bileği kırılan yumruk koldan kopar, tek başına uçar. */
export class Arms {
  /** Yumrukların dünyadaki ortası. */ readonly hands = [new T.Vector3(), new T.Vector3()];
  snap = 5;
  private readonly arms: Arm[];
  private readonly m = new T.Matrix4();
  private readonly inv = new T.Matrix4();
  private readonly basis = new T.Matrix4();
  private readonly to = new T.Vector3();
  private readonly dir = new T.Vector3();
  private readonly n = new T.Vector3();
  private readonly u = new T.Vector3();
  private readonly q = new T.Quaternion();
  private readonly turn = new T.Quaternion();

  constructor(view: Skeleton, private readonly holds: Readonly<Record<string, Hold>>, private readonly fallback: string) {
    this.arms = ['_n', '_p'].map((tail, i) => {
      const side = i ? 1 : -1, a = view.rest(`dirsek${tail}`).clone(), b = view.rest(`el${tail}`).clone(), c = view.rest(`muhur${tail}`).clone(), pole = new T.Vector3(REST_POLE[0] * side, REST_POLE[1], REST_POLE[2]);
      const [shoulder, elbow, wrist, band] = [`kol${tail}`, `dirsek${tail}`, `el${tail}`, `muhur${tail}`].map((n) => view.bone(n)) as [T.Bone, T.Bone, T.Bone, T.Bone];
      const inverse = (v: T.Vector3): T.Quaternion => this.frame(v, new T.Vector3().crossVectors(v, pole).normalize(), new T.Quaternion()).invert();
      return { shoulder, elbow, wrist, band, a, b, c, upper: inverse(a), lower: inverse(b), now: new Float32Array(VALUES), speed: new Float32Array(VALUES), goal: new Float32Array(VALUES), pull: new T.Vector3(), pulled: 0, loose: 0, side, l0: a.length(), l1: b.length() + KNUCKLE, heavy: i ? 1 : 0.94 };
    });
    this.aim(fallback);
    this.jump();
  }
  aim(name: string): void {
    const hold = this.holds[name] ?? this.holds[this.fallback]!;
    this.arms.forEach((arm, i) => {
      const [f, s] = 'length' in hold ? [hold[i]!, 1] as const : [hold, arm.side] as const, p = f.pole;
      arm.goal.set([f.at[0] * s, f.at[1], f.at[2], p ? p[0] * s : POLE[0] * arm.side, (p ?? POLE)[1], (p ?? POLE)[2]]);
    });
  }
  jump(): void { for (const a of this.arms) { a.now.set(a.goal); a.speed.fill(0); a.pulled = 0; } }
  /** Bu karede yumruğu dünyadaki yere çeker. */
  reach(i: number, at: T.Vector3, k = 1): void { const a = this.arms[i]!; a.pull.copy(at); a.pulled = k; }
  /** Bilek kırıldı: 1 yumruk kopuk. */
  free(i: number, k: number): void { this.arms[i]!.loose = k; }
  sway(i: number, x: number, y: number, z: number): void { const { goal } = this.arms[i]!; goal[0]! += x; goal[1]! += y; goal[2]! += z; }
  kick(i: number, x: number, y: number, z: number): void { const { speed } = this.arms[i]!; speed[0]! += x; speed[1]! += y; speed[2]! += z; }

  update(dt: number, group: T.Object3D, time: number): void {
    const trunk = this.arms[0]!.shoulder.parent!;
    trunk.updateWorldMatrix(true, false);
    this.inv.copy(group.matrixWorld).invert();
    this.m.copy(trunk.matrixWorld).invert().multiply(group.matrixWorld);
    this.turn.setFromRotationMatrix(this.basis.extractRotation(this.m));
    this.arms.forEach((arm, i) => {
      if (arm.pulled) { this.to.copy(arm.pull).applyMatrix4(this.inv); for (let k = 0; k < 3; k++) arm.goal[k]! += (this.to.getComponent(k) - arm.goal[k]!) * arm.pulled; arm.pulled = 0; }
      const w = this.snap * arm.heavy, parts = Math.max(1, Math.ceil(dt * w / STEP)), h = dt / parts, { now, speed, goal } = arm;
      for (let n = 0; n < parts; n++) for (let k = 0; k < VALUES; k++) { speed[k]! += ((goal[k]! - now[k]!) * w * w - 2 * DAMPING * w * speed[k]!) * h; now[k]! += speed[k]! * h; }
      this.solve(arm);
      arm.elbow.updateWorldMatrix(true, false);
      if (arm.loose) {
        // Kopuk yumruk yayın kendi yerindedir; kol yalnız ona uzanır.
        this.hands[i]!.fromArray(now).applyMatrix4(group.matrixWorld);
        this.to.copy(this.hands[i]!);
        arm.elbow.worldToLocal(this.to);
        this.q.setFromEuler(TILT.set(0.16 * Math.sin(time * 0.9 + i * 2), time * 0.35 * arm.side, 0.14 * Math.cos(time * 0.7 + i), 'YXZ'));
        arm.wrist.quaternion.copy(this.q);
        arm.wrist.position.copy(this.to).add(this.dir.set(0, KNUCKLE, 0).applyQuaternion(this.q));
      } else { arm.wrist.quaternion.identity(); this.hands[i]!.copy(arm.wrist.position); this.hands[i]!.y -= KNUCKLE; arm.elbow.localToWorld(this.hands[i]!); }
    });
  }
  /** Hepsi kalenin uzayında: omuz ve dirsek için birer çatı kurulur. */
  private solve(arm: Arm): void {
    const { to, dir, u, n, q } = this, { now, l0, l1 } = arm;
    to.fromArray(now).applyMatrix4(this.m).sub(arm.shoulder.position);
    const long = Math.max(0.1, to.length() - arm.loose * GAP), grow = T.MathUtils.clamp(long / ((l0 + l1) * FULL), 1, arm.loose ? 1 : STRETCH), la = l0 * grow, lb = l1 * grow, d = T.MathUtils.clamp(long, (la + lb) * SHORT, (la + lb) * 0.999);
    dir.copy(to).normalize();
    to.copy(dir).multiplyScalar(d);
    u.set(now[3]!, now[4]!, now[5]!).applyQuaternion(this.turn);
    u.addScaledVector(dir, -u.dot(dir));
    if (u.lengthSq() < 1e-4) u.set(0, 0, 1);
    u.normalize();
    n.crossVectors(dir, u).normalize();
    const cos = T.MathUtils.clamp((la * la + d * d - lb * lb) / (2 * la * d), -1, 1), sin = Math.sqrt(1 - cos * cos);
    u.multiplyScalar(sin).addScaledVector(dir, cos);
    this.frame(u, n, arm.shoulder.quaternion).multiply(arm.upper);
    to.addScaledVector(u, -la).normalize();
    this.frame(to, n, q).multiply(arm.lower);
    arm.elbow.quaternion.copy(arm.shoulder.quaternion).invert().multiply(q);
    arm.elbow.position.copy(arm.a).multiplyScalar(grow);
    arm.wrist.position.copy(arm.b).multiplyScalar(grow);
    arm.band.position.copy(arm.c).multiplyScalar(grow);
  }
  /** x ekseni `x`, z ekseni `z` yönünde olan dönüş. */
  private frame(x: T.Vector3, z: T.Vector3, out: T.Quaternion): T.Quaternion {
    X.copy(x).normalize();
    return out.setFromRotationMatrix(BASIS.makeBasis(X, Y.crossVectors(z, X).normalize(), z));
  }
}
const X = new T.Vector3(), Y = new T.Vector3(), BASIS = new T.Matrix4(), TILT = new T.Euler();
