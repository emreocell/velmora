import * as T from 'three';
import type { GuardianView } from '../koruyucu/view';
import { SEAL_HP } from './moves';
import { Crown } from './crown';
import { Nebula } from './nebula';

type Place = (out: T.Vector3, x: number, y: number, z: number) => T.Vector3;
/** Dinlenme uzayında boynuzun ve tacın ortası. */
const HORN = [4, 19.5, -4.4] as const, TOP = [0, 21.2, -3.2] as const;

/** Bedenin ışıklı süsleri: kırık altın mühür ve göğsün yıldızlı içi. */
export class Regalia {
  /** Göğsün görünürlüğü. */ show = 0;
  /** Tacın parlaklığı. */ worn = 1;
  private readonly crown: Crown;
  private readonly nebula: Nebula;
  private readonly horns: [T.Vector3, T.Vector3] = [new T.Vector3(), new T.Vector3()];
  private readonly top = new T.Vector3();
  private readonly lean = new T.Quaternion();
  private readonly head: T.Object3D;
  private fresh = true;

  constructor(parent: T.Object3D, view: GuardianView) {
    this.head = view.bone('bas');
    this.crown = new Crown(parent);
    this.nebula = new Nebula(view.bone('gogus'), 0, 2.6, -7);
  }
  reset(crown: boolean): void { this.crown.halo = +crown; this.crown.whole.fill(1); this.show = 0; this.fresh = true; }
  update(dt: number, clock: number, crowned: boolean, seals: Float32Array, place: Place): void {
    const { crown, nebula, horns } = this;
    crown.halo = +crowned;
    for (const i of [0, 1]) crown.whole[i] = crowned ? 1 : (seals[i ? 0 : 2]! + seals[i ? 1 : 3]!) / (2 * SEAL_HP);
    if (this.fresh) { crown.jump(); this.fresh = false; }
    place(horns[0], -HORN[0], HORN[1], HORN[2]); place(horns[1], ...HORN); place(this.top, ...TOP);
    this.head.getWorldQuaternion(this.lean);
    crown.glow = this.worn;
    crown.update(dt, clock, horns, this.top, this.lean);
    nebula.show = this.show;
    nebula.update(dt, clock);
  }
  dispose(): void { this.crown.dispose(); this.nebula.dispose(); }
}
