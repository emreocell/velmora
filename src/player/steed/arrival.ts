/** Atın gelişi: çağrıya engel olan, belireceği yer ve kahramana koşusu. Kahraman havadaysa at altına yetişir. */
import { Vector3 } from 'three';
import type { GameContext } from '../../contracts';
import type { PlayerHost } from '../index';
import { clamp, ease, lerp, lerpAngle } from '../maths';
import type { HeroMotion } from '../motion';
import type { Gallop, Reins, Track } from './gallop';
import { entrance, landing, roofed } from './track';
import { CALL, GALLOP, POWERS, SHORE, SWOOP, TIERS } from './tuning';

export type Refusal = 'air' | 'roof' | 'arena' | 'level';
interface World { ctx: GameContext; host: PlayerHost; motion: HeroMotion; track: Track; gallop: Gallop; eye(): number }

const door = new Vector3(), goal = new Vector3();

export class Arrival {
  /** Düşen kahramanın altına koşuyor. */ swooping = false;
  private age = 0;

  constructor(private readonly on: World) {}

  /** Atın neden gelemeyeceği; gelebiliyorsa belireceği yeri de seçer. */
  refusal(barred: boolean): Refusal | null {
    const { ctx, host, motion, track, eye } = this.on;
    if (!motion.grounded) return this.reachable() ? barred ? 'arena' : landing(ctx, host, track, motion.pos, eye(), door) ? null : 'air' : 'air';
    if (barred) return 'arena';
    if (roofed(host, motion.pos)) return 'roof';
    return entrance(ctx, host, track, motion.pos, eye(), door) ? null : 'level';
  }
  /** Seçilen yere koyar ve kahramana doğru koşturur. */
  enter(): void {
    const { motion, gallop: g } = this.on, pace = motion.grounded ? CALL.approach : Math.max(SWOOP.pace, motion.flatSpeed);
    g.place(door.x, door.y, door.z, Math.atan2(door.x - motion.pos.x, door.z - motion.pos.z));
    g.speed = pace; g.vel.set(-Math.sin(g.yaw) * pace, 0, -Math.cos(g.yaw) * pace);
    this.hail();
  }
  /** Zaten burada olan at yeniden kahramana yönelir; havadaysa altına. */
  hail(): void {
    const { motion } = this.on;
    this.rejoin(); this.swooping = !motion.grounded && this.reachable();
    if (this.swooping && motion.mode === 'ride') motion.dismount();
  }
  /** Dörtnaldan inilen at dönüp yanına gelir. */
  rejoin(): void { this.age = 0; this.swooping = false; }
  /** Kahraman, 3. basamaktaki atın yetişebileceği kadar alçakta düşüyor ya da uçuyor. */
  private reachable(): boolean {
    const { host, motion: { pos, carried, plunging }, track, gallop } = this.on;
    if (gallop.stage < POWERS.swoop || carried || plunging) return false;
    const floor = Math.max(track.floorAt(pos.x, pos.z, pos.y), track.waterAt(pos.x, pos.z));
    return pos.y - floor < SWOOP.high && floor > host.nature.cloudAt(pos.x, pos.z);
  }

  /** Sabit adım; kahramanın yanına vardıysa doğru döner. */
  approach(dt: number, r: Reins): boolean {
    this.age += dt;
    if (this.swooping) { this.under(dt, r); return false; }
    const { ctx, host, motion: { pos, vel, flatSpeed }, track, gallop: g, eye } = this.on, dx = pos.x - g.pos.x, dz = pos.z - g.pos.z, far = Math.hypot(dx, dz) || 1;
    // Kahraman atın solunda kalır: binilen yan odur.
    goal.set(pos.x - (dz / far) * CALL.side, pos.y, pos.z + (dx / far) * CALL.side).sub(g.pos);
    const left = Math.hypot(goal.x, goal.z);
    // Koşan kahramana dörtnala yetişir ve önünü keser.
    r.hurry = flatSpeed > CALL.chase; r.jump = r.jumpHeld = false;
    if (r.hurry) goal.addScaledVector(vel, Math.min(CALL.lead, left / CALL.approach));
    const want = flatSpeed + Math.sqrt(Math.max(0, left - CALL.stop * 0.6) * CALL.ease);
    r.moveX = 0; r.moveY = clamp(want / (r.hurry ? TIERS.gallop : TIERS.canter)[g.stage - 1]!, 0.2, 1); r.yaw = Math.atan2(-goal.x, -goal.z);
    if (this.age > CALL.patience) { this.age = 0; if (entrance(ctx, host, track, pos, eye(), door)) g.pos.copy(door); }
    return (left < CALL.stop || far < CALL.stop) && g.speed < CALL.halt;
  }
  /** Binicisiz at kıyıya dörtnala dalmaz: suyun yüzünde koşamıyorsa durabileceği yerden dizginlenir. */
  shy(r: Reins): void {
    const { track, gallop: g } = this.on;
    if (this.swooping || g.airborne || g.wet > 0 || g.speed < SHORE.pace || g.stage >= POWERS.waterRun) return;
    const reach = (g.speed * g.speed) / (2 * GALLOP.brake) + SHORE.spare, sin = Math.sin(g.yaw), cos = Math.cos(g.yaw);
    for (let i = 1; i <= SHORE.looks; i++) {
      const far = (reach * i) / SHORE.looks, x = g.pos.x - sin * far, z = g.pos.z - cos * far, water = track.waterAt(x, z);
      if (water === -Infinity || water - track.floorAt(x, z, g.pos.y) < GALLOP.wadeFrom) continue;
      r.moveX = 0; r.moveY = -1; r.yaw = g.yaw; r.hurry = false;
      return;
    }
  }
  /** Düşüşün gölgesini izler: uzakken yetişir, altındayken onunla aynı yöne koşar. */
  private under(dt: number, r: Reins): void {
    const { motion: { pos, vel, yaw, flatSpeed, grounded }, gallop: g } = this.on, lead = SWOOP.lead * clamp((pos.y - g.pos.y) / SWOOP.high, 0, 1);
    goal.set(pos.x + vel.x * lead - g.pos.x, 0, pos.z + vel.z * lead - g.pos.z);
    const far = goal.length(), along = flatSpeed > 2 ? Math.atan2(-vel.x, -vel.z) : yaw;
    r.moveX = 0; r.moveY = 1; r.hurry = true; r.jump = r.jumpHeld = false;
    r.yaw = lerpAngle(along, Math.atan2(-goal.x, -goal.z), clamp(far / 4 - 0.25, 0, 1));
    g.yaw = lerpAngle(g.yaw, r.yaw, ease(SWOOP.turn, dt));
    g.speed = lerp(g.speed, Math.min(SWOOP.top, flatSpeed + far * SWOOP.close), ease(SWOOP.gain, dt));
    if (grounded || this.age > SWOOP.lost) this.swooping = false;
  }
  /** Kahraman eyere düşecek kadar yakın. */
  get below(): boolean {
    const { motion: { pos, vel }, gallop: g } = this.on, high = pos.y - g.pos.y;
    return this.swooping && high < SWOOP.near && high > -0.5 && vel.y < 1 && Math.hypot(pos.x - g.pos.x, pos.z - g.pos.z) < SWOOP.near * 0.6;
  }
}
