/** Yarığa uzanan el: kol klibin üstünde bir an yarığa gider, silahı alıp ya da bırakıp kendi duruşuna döner. Bacaklar ve gövde işine devam eder. */
import { Vector3, type Object3D } from 'three';
import type { Weapon } from '../../contracts';
import { smooth } from '../maths';
import { Lift, type Pose } from './stance';

export type Taken = Exclude<Weapon, 'staff'>;
/** Uzanış, bekleyiş ve dönüş anları, sn: çeken el hemen döner, iten el silah gidene dek yarıktadır. */
interface Reach { out: number; hold: number; back: number }
const PULL: Reach = { out: 0.055, hold: 0.075, back: 0.26 }, PUSH: Reach = { out: 0.055, hold: 0.115, back: 0.28 };
/** Hareket sürerken elin yarığa uyduğu pay. */
const MOST = 0.94;
/** Kılıcın yarığı sağ kalçanın dışında, yayınki sol yanda açılır. Kahraman uzayı: sağ +x, ön -z. */
const AT: Record<Taken, Pose> = {
  sword: { at: new Vector3(0.36, -0.3, -0.16), up: new Vector3(0.8, -0.42, 0.3).normalize(), elbow: new Vector3(0.6, -0.5, 1) },
  bow: { at: new Vector3(-0.4, -0.2, -0.2), up: new Vector3(-0.22, 0.95, 0.1).normalize(), front: new Vector3(-0.85, -0.2, 0.45), elbow: new Vector3(-0.6, -0.6, 0.9) },
};

interface Arm { readonly lift: Lift; age: number; reach: Reach }

export class Pluck {
  private readonly arms: Record<Taken, Arm>;
  constructor(model: Object3D) { const arm = (s: 'r' | 'l'): Arm => ({ lift: new Lift(model.getObjectByName(`arm_${s}`)!, s), age: Infinity, reach: PULL }); this.arms = { sword: arm('r'), bow: arm('l') }; }

  start(w: Taken, push: boolean): void { this.release(); this.arms[w].age = 0; this.arms[w].reach = push ? PUSH : PULL; }
  /** Vuruş kolu geri alır. */
  drop(): void { this.release(); for (const w of HANDS) this.arms[w].age = Infinity; }
  /** Mikserden önce: elin yazdığı geri alınır, mikserin yazmadığı eklem kaymaz. */
  release(): void { for (const w of HANDS) { const { lift, age, reach } = this.arms[w]; if (age > 0 && age < reach.back) for (const j of lift.joints) j.bone.quaternion.copy(j.played); } }
  /** Öteki duruşlardan sonra. */
  apply(dt: number): void {
    for (const w of HANDS) {
      const arm = this.arms[w], { lift, reach: { out, hold, back } } = arm; if (arm.age >= back) continue;
      arm.age += dt; const share = smooth(0, out, arm.age) * (1 - smooth(hold, back, arm.age)) * MOST;
      for (const j of lift.joints) j.read(); lift.aim(AT[w], share);
    }
  }
}
const HANDS: readonly Taken[] = ['sword', 'bow'];
