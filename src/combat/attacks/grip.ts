/** Silahın gerçek yeri: kahramanın elindeki modelin ucu. Beden sahnede yoksa duruşa göre kestirilir. */
import * as THREE from 'three';
import type { Weapon } from '../../contracts';
import type { Act } from '../act';

/** Bedenin ve silah ucunun sahnedeki adları (`src/player/hero`). */
export const HERO_NAMES = { body: 'kahraman', tip: 'uc', hands: ['hand_r', 'hand_l'] } as const;
/** Sağa, ileri, yukarı; m */
type Stance = readonly [number, number, number];
const STANCE: Record<Weapon, { hand: Stance; tip: Stance }> = {
  sword: { hand: [0.45, 0.2, 1.05], tip: [0.69, 1.0, 1.65] }, staff: { hand: [0.42, 0.26, 1.1], tip: [0.42, 0.26, 1.95] }, bow: { hand: [0.3, 0.45, 1.3], tip: [0.3, 0.6, 1.35] },
};
/** Silah kınından yükleme sürerken çıkabilir: bulunana dek bu arayla bakılır, sn */
const LOOK_AGAIN = 0.1;

export class Grip {
  readonly hand = new THREE.Vector3();
  readonly tip = new THREE.Vector3();
  private held: THREE.Object3D | null = null;
  private palm: THREE.Object3D | null = null;
  private wait = 0;
  constructor(private readonly a: Act, private readonly weapon: Weapon) {}

  private find(): void {
    const { hands, tip, body } = HERO_NAMES, hero = this.a.ctx.scene.getObjectByName(body); this.held = this.palm = null;
    for (const name of hands) { const palm = hero?.getObjectByName(name), held = palm?.getObjectByName(tip); if (palm && held) { this.palm = palm; this.held = held; return; } }
  }
  private stand([side, ahead, high]: Stance, out: THREE.Vector3): void { const { a } = this; out.copy(a.cast.origin).addScaledVector(a.right, side).addScaledVector(a.dir, ahead); out.y += high; }
  /** `a.dir` ve `a.right` güncel olmalı. */
  update(dt: number): void {
    this.wait -= dt; if (this.wait <= 0) { this.wait = LOOK_AGAIN; this.find(); }
    if (this.held && this.palm) { this.held.getWorldPosition(this.tip); this.palm.getWorldPosition(this.hand); return; }
    const { hand, tip } = STANCE[this.weapon]; this.stand(hand, this.hand); this.stand(tip, this.tip);
  }
}
