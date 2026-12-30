import { Vector3, type Camera, type Object3D } from 'three';
import { Ribbons } from '../fx/flight/ribbons';
import { ease, lerp, smooth } from './maths';
import type { HeroMotion } from './motion';

const WRISTS = ['wrist_l', 'wrist_r'] as const, /** İzin bilekten ötesi, m. */ REACH = 0.24;
/** Kemiksiz gövdede uçların bedenden uzaklığı ve göğsün yüksekliği, m. */
const SPAN = 0.8, CHEST = 0.9;
/** İzin belirdiği yatış (rad) ve hız (m/s); içteki uç dıştakinin bu payını çizer. */
const BANKED = [0.55, 0.95] as const, FAST = [12, 20] as const, INNER = 0.45;
/** Zamanı bu oranla akar: elden kalan izden uzun yaşar, dönüşün yayı gökte okunur. */
const LINGER = 0.42;
const RISE = 9, FADE = 3.5;

/** Dik dönüşte ve çekişte iki kanat ucundan kalan uzun buhar izi. */
export class WingTips {
  private readonly ribbons = new Ribbons(WRISTS.length);
  private readonly tips = WRISTS.map(() => new Vector3());
  private readonly powers = WRISTS.map(() => 0);
  private readonly bones: (Object3D | undefined)[] = [];
  private body: Object3D | null = null;

  constructor(private readonly camera: Camera) {}
  get mesh(): Ribbons['mesh'] { return this.ribbons.mesh; }

  update(dt: number, body: Object3D, m: HeroMotion, riding: boolean): void {
    if (this.body !== body) { this.body = body; WRISTS.forEach((name, i) => { this.bones[i] = body.getObjectByName(name); }); }
    const flying = riding && m.spinLeft === 0 ? smooth(...FAST, m.speed) : 0, turn = smooth(...BANKED, Math.abs(m.roll)) * flying, pull = smooth(0.1, 0.6, m.pull) * flying;
    for (let i = 0; i < WRISTS.length; i++) {
      const side = i * 2 - 1, outer = side * m.roll > 0 ? 1 : INNER, want = Math.max(turn * outer, pull);
      this.powers[i] = lerp(this.powers[i]!, want, ease(want > this.powers[i]! ? RISE : FADE, dt));
      this.place(this.tips[i]!, this.bones[i], body.position, m, side);
    }
    this.ribbons.update(dt * LINGER, this.tips, this.powers, this.camera.position, 0);
  }
  reset(): void { this.powers.fill(0); this.ribbons.reset(); }
  dispose(): void { this.ribbons.mesh.removeFromParent(); this.ribbons.dispose(); }

  private place(tip: Vector3, bone: Object3D | undefined, at: Vector3, m: HeroMotion, side: number): void {
    if (bone) { bone.updateWorldMatrix(true, false); tip.set(0, -REACH, 0).applyMatrix4(bone.matrixWorld); return; }
    const out = side * SPAN * Math.cos(m.roll);
    tip.set(at.x + Math.cos(m.yaw) * out, at.y + CHEST + side * SPAN * Math.sin(m.roll), at.z - Math.sin(m.yaw) * out);
  }
}
