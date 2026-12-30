/** Kın: sol kalçada asılı durur, ağzından döner; kılıç girip çıkarken bıçağın eksenini izler. */
import { Group, Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import { clamp, smooth, Spring } from '../maths';

/** Ağız, kalça kemiğine göre; kının dinlenme ekseni (ağızdan uca). assets-src/kahraman/kilic_klip.py ile aynı. */
const MOUTH = new Vector3(-0.188, 0.015, -0.065), DOWN = new Vector3(-0.2, -0.7, 0.68).normalize();
/** Uzun pelerinin altında daha dik asılır. */
const COVERED = new Vector3(-0.07, -0.9, 0.42).normalize();
/** Kının ağızdan uca boyu, m. */
export const SHEATH_LENGTH = 0.66;
/** Kılıcın tutma noktası, oturmuşken ağzın bu kadar üstündedir. */
const SEATED = 0.08;
/** Koşunun ivmesi kını sallar: m/s² başına radyan, en çok. */
const SWAY = { pitch: 0.012, roll: 0.008, most: 0.3, hertz: 2.1, damping: 0.32 };
/** Hızla geriye yatar, yana açılır: arkadaki bacağa değmez. */
const STREAM = { from: 2, to: 7, back: 0.26, out: -0.11 };
/** Sol uyluk geriye gelince kın yana kaçar. */
const THIGH_AWAY = 0.05;
/** Kalça burulurken kın gidiş yönünde asılı kalır: burulmanın bu kadarını geri alır. */
const HANG = 0.75;
/** El kını en çok bu kadar çevirir, rad. */
const MAX_TURN = 0.62;
/** Kabza bırakılınca kın kendi yerine bu kadar sürede döner, sn. */
const LET_GO = 0.14;

/** Kliplerde kılıcın kınla ilişkisi, sn: [ağza yöneliş başı, sonu], oturuş; çekerken [kabzaya varış], [ağızdan çıkış, elde serbest]. */
const STOW = { aim: 0.2, mouth: 0.33, home: 0.67 };
const DRAWS: Readonly<Record<string, { grab: number; out: number; free: number }>> = { draw: { grab: 0.16, out: 0.3, free: 0.38 }, sword_1_draw: { grab: 0.045, out: 0.105, free: 0.15 } };

export interface Grasp { /** Kında oturuyor. */ home: boolean; /** 0 elde serbest, 1 kının ekseninde. */ held: number }
const grasp: Grasp = { home: false, held: 0 };

/** Oynayan klibin bu anında kılıç nerede; kınla işi olmayan klipte null. */
export function graspAt(clip: string, time: number): Grasp | null {
  const d = DRAWS[clip];
  if (clip === 'sheathe') { grasp.home = time >= STOW.home; grasp.held = smooth(STOW.aim, STOW.mouth, time) * (1 - smooth(STOW.home, STOW.home + LET_GO, time)); return grasp; }
  if (!d) return null;
  grasp.home = time < d.grab; grasp.held = smooth(0, d.grab, time) * (1 - smooth(d.out, d.free, time));
  return grasp;
}
/** Bıçak ağzı bulduktan sonra bırakılan hareket kında biter. */
export const committed = (time: number): boolean => time >= STOW.mouth;

export class Sheath {
  /** Kılıcın kındaki yeri. */ readonly seat = new Group();
  covered = false;
  private readonly pitch = new Spring(0, SWAY.hertz, SWAY.damping);
  private readonly roll = new Spring(0, SWAY.hertz, SWAY.damping);

  constructor(readonly model: Object3D, private readonly hips: Object3D, private readonly thigh: Object3D) {
    model.position.copy(MOUTH); model.quaternion.copy(REST);
    this.seat.position.y = -SEATED; model.add(this.seat); hips.add(model);
  }
  reset(): void { this.pitch.set(0); this.roll.set(0); }

  /** accel kök uzayında (m/s²), speed yere göre; hand sapı tutan el. */
  update(dt: number, accel: Vector3, speed: number, hand: Object3D, held: number): void {
    const fast = smooth(STREAM.from, STREAM.to, speed), behind = Math.max(0, -this.thigh.rotation.x), most = SWAY.most;
    const pitch = this.pitch.step(clamp(-accel.z * SWAY.pitch - accel.y * SWAY.pitch * 0.5, -most, most), dt), roll = this.roll.step(clamp(accel.x * SWAY.roll, -most, most), dt), free = 1 - held;
    axis.copy(this.covered ? COVERED : DOWN).applyQuaternion(turn.setFromAxisAngle(SIDE, -(pitch + STREAM.back * fast) * free)).applyQuaternion(turn.setFromAxisAngle(BACK, (roll - STREAM.out * fast - THIGH_AWAY * behind) * free)).applyQuaternion(turn.setFromAxisAngle(UP, -this.hips.rotation.y * HANG * free));
    if (held > 0) {
      into.setFromMatrixPosition(hand.matrixWorld).applyMatrix4(inverse.copy(this.hips.matrixWorld).invert()).sub(MOUTH).negate().normalize();
      const wide = into.angleTo(DOWN); if (wide > MAX_TURN) into.lerp(DOWN, 1 - MAX_TURN / wide).normalize();
      axis.lerp(into, held).normalize();
    }
    this.model.quaternion.setFromUnitVectors(DOWN, axis).multiply(REST);
    this.model.updateWorldMatrix(false, true);
  }
  /** Eldeki kılıcı kının eksenine yatırır. */
  guide(sword: Object3D, held: number): void {
    if (held <= 0 || !sword.parent) return;
    sword.parent.getWorldQuaternion(turn).invert(); this.model.getWorldQuaternion(along).premultiply(turn);
    sword.quaternion.slerp(along, held);
  }
}
const SIDE = new Vector3(1, 0, 0), BACK = new Vector3(0, 0, 1), UP = new Vector3(0, 1, 0);
/** Kının ekseni y'dir; eni (z) yukarı bakar ki siper kalçaya yaslansın. */
const REST = ((): Quaternion => {
  const z = UP.clone().addScaledVector(DOWN, -UP.dot(DOWN)).normalize();
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(DOWN, z), DOWN, z));
})();
const axis = new Vector3(), into = new Vector3(), turn = new Quaternion(), along = new Quaternion(), inverse = new Matrix4();
