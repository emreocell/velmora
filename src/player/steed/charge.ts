/** Hücum: dörtnaldaki at önündeki küçük yaratığı savurur, eyerdeki vuruş hızla güçlenir. Koruyucuya ve iri gövdeye çarpmaz. */
import { Vector3 } from 'three';
import type { Combatant, GameContext } from '../../contracts';
import type { Body } from '../../core/combat';
import { lerp, smooth } from '../maths';
import type { Gallop } from './gallop';
import { CHARGE, TRAMPLE as T } from './tuning';

interface Shove { unit: Combatant | null; readonly vel: Vector3; left: number }
export interface PushOut { pushOut(p: Vector3, v: Vector3, r: number, h: number): boolean }

/** Aynı anda savrulan en çok yaratık. */
const MOST = 8;
const front = new Vector3();

/** Hızın vuruşa kattığı güç, 1..CHARGE.most. */
export const rushMight = (speed: number): number => lerp(1, CHARGE.most, smooth(CHARGE.from, CHARGE.to, speed));

export class Trample {
  private readonly found: Combatant[] = [];
  private readonly shoves: Shove[] = Array.from({ length: MOST }, () => ({ unit: null, vel: new Vector3(), left: 0 }));
  private readonly spared = new Map<string, number>();
  private now = 0;

  constructor(private readonly ctx: GameContext, private readonly solids: PushOut, private readonly struck: (at: Vector3) => void) {}

  /** Sabit adım; `charging` binici eyerdeyse doğrudur. */
  fixed(dt: number, g: Gallop, charging: boolean): void {
    this.now += dt;
    this.fling(dt);
    if (!charging || g.speed < T.from) return;
    const sin = -Math.sin(g.yaw), cos = -Math.cos(g.yaw);
    front.set(g.pos.x + sin * T.ahead, g.pos.y + 0.6, g.pos.z + cos * T.ahead);
    for (const unit of this.ctx.combat.query(front, T.reach, 'enemy', this.found)) {
      if ((unit as Body).rooted || unit.height > T.tall || (this.spared.get(unit.id) ?? 0) > this.now) continue;
      this.spared.set(unit.id, this.now + T.every);
      this.run(g, unit, sin, cos);
    }
  }
  reset(): void { this.found.length = 0; this.spared.clear(); for (const s of this.shoves) s.unit = null; }

  /** Atın geldiği yandan dışa ve ileri savurur. */
  private run(g: Gallop, unit: Combatant, sin: number, cos: number): void {
    const dx = unit.position.x - g.pos.x, dz = unit.position.z - g.pos.z, side = Math.sign(dx * -cos + dz * sin) || 1;
    const dir = new Vector3(sin + -cos * side * 0.7, 0.3, cos + sin * side * 0.7).normalize(), point = unit.position.clone();
    point.y += unit.height * 0.5;
    unit.hit({ amount: T.damage[g.stage - 1]! * rushMight(g.speed), element: null, weapon: null, stagger: T.stagger, source: 'player', point, dir });
    g.speed *= T.keep;
    const free = this.shoves.find((s) => !s.unit);
    if (free) { free.unit = unit; free.left = T.seconds; free.vel.copy(dir).setY(0).normalize().multiplyScalar(T.push + g.speed * 0.25); }
    this.struck(point);
  }
  private fling(dt: number): void {
    for (const s of this.shoves) {
      if (!s.unit) continue;
      s.left -= dt;
      s.unit.position.addScaledVector(s.vel, dt * Math.max(0, s.left / T.seconds) * 2);
      this.solids.pushOut(s.unit.position, s.vel, s.unit.radius, s.unit.height);
      if (s.left <= 0) s.unit = null;
    }
  }
}
