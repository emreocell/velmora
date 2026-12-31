import { MathUtils as M, Quaternion, Vector3, type Object3D } from 'three';
import type { Stride } from './gait';

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), add = new Quaternion();
const TAU = 2 * Math.PI, ACCEL = 12, TURN = 1.2, RISE = 0.06;
const follow = (value: number, target: number, rate: number, dt: number) => M.lerp(value, target, 1 - Math.exp(-rate * dt));

class Joint {
  readonly base = new Quaternion();
  constructor(readonly bone: Object3D) {}

  turn(yaw: number, pitch = 0): void {
    this.base.copy(this.bone.quaternion);
    this.bone.quaternion.premultiply(add.setFromAxisAngle(Y, yaw));
    if (pitch) this.bone.quaternion.premultiply(add.setFromAxisAngle(X, pitch));
  }
}

/** Klibin üstüne eklenen hareket. Mikser sabit kanalı yeniden yazmayabilir. */
export class Life {
  private readonly joints: Joint[] = [];
  private readonly back: Joint[];
  private readonly neck: Joint[];
  private readonly head: Joint;
  private readonly ears: Joint[];
  private readonly mane: Joint[];
  private readonly tail: Joint[];
  private readonly grip: Vector3[];
  private turn = 0;
  private speed = 0;
  private accel = 0;
  private ear = 0;
  private readonly trail = new Float64Array(6);
  private readonly wave = new Float64Array(3);

  constructor(bone: (name: string) => Object3D, private readonly reins: readonly Object3D[]) {
    const joint = (name: string) => { const j = new Joint(bone(name)); this.joints.push(j); return j; };
    this.back = ['bel', 'sirt', 'gogus'].map(joint);
    this.neck = ['boyun1', 'boyun2', 'boyun3', 'boyun4', 'boyun5'].map(joint);
    this.head = joint('bas');
    this.ears = ['kulak.L', 'kulak.R'].map(joint);
    this.mane = ['yele1.L', 'yele1.R', 'yele2.L', 'yele2.R', 'yele3.L', 'yele3.R'].map(joint);
    this.tail = ['kuyruk1', 'kuyruk2', 'kuyruk3', 'kuyruk4', 'kuyruk5', 'kuyruk6'].map(joint);
    this.grip = reins.map(o => o.position.clone());
  }

  reset(): void {
    this.turn = this.speed = this.accel = this.ear = 0;
    this.trail.fill(0); this.wave.fill(0);
  }

  restore(): void {
    for (const j of this.joints) j.bone.quaternion.copy(j.base);
    for (let i = 0; i < 2; i++) this.reins[i]!.position.copy(this.grip[i]!);
  }

  /** Dönüşü önden başlat, tepkiyi uçlara doğru geciktir. Çıkış gövdenin uçuş yüksekliği, m. */
  pose(dt: number, speed: number, turn: number, stride: Stride, share: number): number {
    const p = TAU * stride.phase, rush = M.smoothstep(speed, 2, 16);
    if (dt > 0) {
      this.accel = follow(this.accel, M.clamp((speed - this.speed) / (dt * ACCEL), -1, 1), 10, dt);
      this.speed = speed;
    }
    this.turn = follow(this.turn, M.clamp(turn / TURN, -1, 1), 10, dt);
    const bend = this.turn * share;
    const beat = Math.sin(p - 0.6), nod = share * (0.024 * beat + 0.012 * stride.variation - 0.056 * this.accel);
    for (const j of this.back) j.turn(0.019 * bend);
    for (const j of this.neck) j.turn(0.044 * bend, nod * 0.16);
    this.head.turn(0.046 * bend, nod);
    this.ear = follow(this.ear, this.turn + 0.38 * beat, 12, dt);
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      this.ears[i]!.turn(share * (0.12 * this.ear + side * 0.08 * stride.variation), -0.06 * share * this.ear);
      // Dizginin kendisini de oynat. Binicinin el hedefi aynı kemikten okunur.
      const pin = this.reins[i]!.position;
      pin.x -= 0.026 * bend;
      pin.y += 0.18 * nod;
      pin.z += 0.024 * side * bend + 0.22 * nod;
    }
    this.hair(dt, beat, rush, stride.stretch, share);
    const flight = M.smoothstep(stride.phase, 0.65, 0.83) * (1 - M.smoothstep(stride.phase, 0.83, 1));
    return RISE * stride.stretch * share * flight;
  }

  private hair(dt: number, beat: number, rush: number, stretch: number, share: number): void {
    for (let i = 0; i < this.trail.length; i++) {
      const drag = this.trail[i] = follow(this.trail[i]!, i ? this.trail[i - 1]! : this.turn + 0.23 * beat, 11, dt);
      this.tail[i]!.turn(-0.078 * share * drag, -0.012 * share * stretch);
      if (i >= this.wave.length) continue;
      const wave = this.wave[i] = follow(this.wave[i]!, i ? this.wave[i - 1]! : this.turn + 0.6 * beat, 16, dt);
      for (let j = 0; j < 2; j++) this.mane[2 * i + j]!.turn(-0.085 * share * wave, 0.042 * share * rush * wave);
    }
  }
}
