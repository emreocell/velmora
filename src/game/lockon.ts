/** Hedefe kilit: basılı tutunca işarete en yakın düşman tutulur; kamera, kahraman ve atışlar onu izler. */
import { Vector3 } from 'three';
import { gazedAt } from '../combat/aim';
import type { Combatant, GameContext } from '../contracts';
import type { Player } from '../player';
import { LOCK } from './tuning';

export interface LockHost { ctx: GameContext; player: Player; input: { readonly look?: { readonly x: number; readonly y: number } } }
const at = new Vector3();
const eye = new Vector3();

export class LockOn {
  foe: Combatant | null = null;
  /** Hedefin ekrandaki yeri, -1..1. */ readonly mark = { x: 0, y: 0 };
  private flick = 0;
  private wait = 0;

  constructor(private readonly host: LockHost) {}

  release(): void { this.foe = null; this.flick = this.wait = 0; }

  update(dt: number, held: boolean): void {
    if (!held) { this.release(); return; }
    const { ctx, player, input } = this.host, { position } = player;
    this.wait -= dt;
    if (this.foe && (!this.foe.alive || this.foe.position.distanceTo(position) > LOCK.lose)) this.foe = null;
    this.foe ??= gazedAt(ctx, position, LOCK.reach, LOCK.wide);
    if (!this.foe) return;
    // Fareyi yana savurmak o yandaki düşmana geçirir.
    this.flick = this.flick * Math.exp(-LOCK.calm * dt) + (input.look?.x ?? 0);
    if (Math.abs(this.flick) > LOCK.flick && this.wait <= 0) {
      this.foe = gazedAt(ctx, position, LOCK.reach, LOCK.wide, { from: this.foe, side: Math.sign(this.flick) }) ?? this.foe;
      this.flick = 0; this.wait = LOCK.wait;
    }
    this.follow(this.foe, dt);
  }

  private follow(foe: Combatant, dt: number): void {
    const { ctx: { camera }, player: { rig, position, motion } } = this.host;
    at.copy(foe.position); at.y += foe.height * LOCK.chest;
    camera.getWorldPosition(eye);
    const near = Math.hypot(at.x - position.x, at.z - position.z), from = near > LOCK.close ? eye : position;
    rig.focus(foe);
    // Uçarken hedefin içinden geçince yön savrulmasın.
    if (motion.mode !== 'ride' || near > LOCK.pass) rig.turnTo(Math.atan2(from.x - at.x, from.z - at.z), Math.atan2(at.y - eye.y, Math.max(LOCK.close, Math.hypot(at.x - eye.x, at.z - eye.z))), LOCK.rate, dt);
    at.project(camera);
    if (at.z < 1) { this.mark.x = at.x; this.mark.y = at.y; }
  }
}
