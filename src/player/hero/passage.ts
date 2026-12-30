/** Silahın boşluğa gidişi ve boşluktan gelişi: yarık düzlemi silahın boyunca yürür, öte yanda kalan hiç çizilmez. */
import { Matrix4, Vector3, type Object3D } from 'three';
import { clamp, smooth } from '../maths';
import type { Slit } from './gear';
import type { Gate } from './rift';

/** Yarığın açılması; silahın çıkması; girmeden önceki an ve girmesi; ağzın kapanması, sn. `calm`: hareketi azaltan için. */
export const PACE = { open: 0.05, come: 0.12, brace: 0.03, leave: 0.105, close: 0.13, calm: 0.07 } as const;
/** Vuruş gelince kalan yol bu kat hızlı biter. */
const HURRY = 5;
/** Kesik uç yarığın ağzında bu kadar gömülü başlar, m. */
const DEEP = 0.02;
/** Kesmeyen düzlem. */
export const OPEN = 1e3;

/** Silahın kendi uzayında: önce çıkan uçtan son çıkana, yarığın baktığı eksen boyunca, m. `along`: yarığın boyu, yoksa bakana dik. */
export interface Span { from: number; to: number; into: Vector3; along: Vector3 | null }

export class Passage {
  /** Çizilen pay: 0 boşlukta, 1 bütün. */ share = 0;
  /** 1 geliyor, -1 gidiyor, 0 duruyor. */ way: 1 | -1 | 0 = 0;
  private wait = 0; private age = 0; private shut = 1; private gated = false; private rate = 1; private calm = false;
  /** Yarığın kahramana göre son yeri: silah geçince el onu sürüklemez. */ private readonly spot = { at: new Vector3(), into: new Vector3(), along: new Vector3() };

  constructor(private readonly span: Span, private readonly slit: Slit, private readonly gate: Gate | null = null) {}

  /** Kesik: gölge düşürmez. */ get partial(): boolean { return this.way !== 0; }

  /** `gated` değilse yarıksız, yalnız kor çizgisiyle geçer. */
  start(way: 1 | -1, gated: boolean, calm: boolean): void {
    if (this.share === (way > 0 ? 1 : 0)) { this.way = 0; return; }
    this.gated = gated; this.calm = calm; this.rate = 1;
    // Yarı yolda geri çağrılan silah açık yarığı kullanır.
    if (this.way === 0) { this.age = this.shut = 0; this.wait = gated && !calm ? (way > 0 ? PACE.open : PACE.brace) : 0; }
    this.way = way;
  }
  /** Vuruş beklemez: kalan yol birkaç karede biter. */
  hurry(): void { if (this.way) { this.wait = 0; this.rate = HURRY; } }
  snap(here: boolean): void { this.share = here ? 1 : 0; this.way = 0; this.shut = 1; this.age = 0; this.slit.value.w = OPEN; this.slit.value.setX(0).setY(0).setZ(0); if (this.gate) this.gate.at.w = 0; }

  /** Boşluğa vardığı karede doğrudur. */
  step(dt: number): boolean {
    this.age += dt;
    if (this.way === 0) { this.shut = Math.min(1, this.shut + dt / (this.calm ? PACE.calm : PACE.close)); return false; }
    this.wait -= dt; if (this.wait > 0) return false;
    this.share = clamp(this.share + (this.way * this.rate * dt) / (this.calm ? PACE.calm : this.way > 0 ? PACE.come : PACE.leave), 0, 1);
    if (this.share !== (this.way > 0 ? 1 : 0)) return false;
    this.way = 0; return this.share === 0;
  }
  /** Düzlemi ve yarığı silahın son yerine yazar; `root` kahramandır. */
  write(model: Object3D, root: Object3D): void {
    const { span: { from, to, into, along }, spot, slit: { value: plane }, gate, way } = this;
    if (way) {
      model.updateWorldMatrix(true, false); normal.copy(into).transformDirection(model.matrixWorld);
      at.copy(into).multiplyScalar(from - DEEP + (to - from + DEEP) * smooth(0, 1, this.share)).applyMatrix4(model.matrixWorld); plane.set(normal.x, normal.y, normal.z, normal.dot(at));
    } else plane.set(0, 0, 0, OPEN);
    if (!gate) return;
    const open = this.gated && (way || this.shut < 1) ? smooth(0, PACE.open, this.age) : 0; gate.at.w = open; if (!open) return;
    if (way) {
      back.copy(root.matrixWorld).invert(); spot.at.copy(at).applyMatrix4(back); spot.into.copy(normal).transformDirection(back);
      if (along) spot.along.copy(along).transformDirection(model.matrixWorld).transformDirection(back);
    }
    at.copy(spot.at).applyMatrix4(root.matrixWorld); gate.at.set(at.x, at.y, at.z, open);
    normal.copy(spot.into).transformDirection(root.matrixWorld); gate.into.set(normal.x, normal.y, normal.z, this.age);
    if (along) side.copy(spot.along).transformDirection(root.matrixWorld); else side.set(0, 0, 0); gate.along.set(side.x, side.y, side.z, this.shut);
  }
}
const normal = new Vector3(), at = new Vector3(), side = new Vector3(), back = new Matrix4();
