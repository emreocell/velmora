import * as T from 'three';
import type { Combatant, Element } from '../../contracts';

export interface Zone {
  kind: string; readonly at: T.Vector3; readonly v: T.Vector3;
  radius: number; /** Bundan yukarıdaki etkilenmez, m. */ height: number;
  damage: number; element: Element | null;
  /** Can yakmaya başlamadan önceki uyarı süresi, sn. */ warn: number;
  life: number; age: number; tick: number;
  /** Oyuncuyu izleme hızı, m/s². */ seek: number;
}
const EVERY = 0.7, DRAG = 0.7;

/** Bir süre kalan tehlikeli alanlar: hortum, kor, diken. Dövüş bitince hepsi kalkar. */
export class Zones {
  readonly live: Zone[] = [];
  private readonly spare: Zone[] = [];
  constructor(private readonly heightAt: (x: number, z: number) => number, private readonly strike: (z: Zone, p: Combatant) => void) {}

  add(kind: string, x: number, z: number, o: { radius: number; damage: number; element?: Element | null; life: number; warn?: number; height?: number; seek?: number; vx?: number; vz?: number }): Zone {
    const n = this.spare.pop() ?? { kind, at: new T.Vector3(), v: new T.Vector3(), radius: 0, height: 0, damage: 0, element: null, warn: 0, life: 0, age: 0, tick: 0, seek: 0 };
    n.at.set(x, this.heightAt(x, z), z);
    n.v.set(o.vx ?? 0, 0, o.vz ?? 0);
    Object.assign(n, { kind, radius: o.radius, height: o.height ?? 2.2, damage: o.damage, element: o.element ?? null, warn: o.warn ?? 0.6, life: o.life, age: 0, tick: 0, seek: o.seek ?? 0 });
    this.live.push(n);
    return n;
  }
  /** Boyu: açılır, durur, kapanır; 0..1. */
  static size(z: Zone): number { return T.MathUtils.smoothstep(z.age, 0, Math.max(0.2, z.warn)) * (1 - T.MathUtils.smoothstep(z.age, z.life - 0.8, z.life)); }

  /** `foe` izlenen, `prey` yaralanan; tek kişide aynıdır. */
  update(dt: number, foe: Combatant | undefined, prey = foe): void {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const z = this.live[i]!;
      z.age += dt;
      z.tick -= dt;
      if (z.seek && foe) {
        const dx = foe.position.x - z.at.x, dz = foe.position.z - z.at.z, d = Math.hypot(dx, dz) || 1;
        z.v.x += (dx / d * z.seek - z.v.x * DRAG) * dt;
        z.v.z += (dz / d * z.seek - z.v.z * DRAG) * dt;
      }
      z.at.x += z.v.x * dt; z.at.z += z.v.z * dt;
      if (z.v.x || z.v.z) z.at.y = this.heightAt(z.at.x, z.at.z);
      if (prey && z.damage > 0 && z.age > z.warn && z.tick <= 0 && z.age < z.life - 0.5 && prey.position.y < z.at.y + z.height && Math.hypot(prey.position.x - z.at.x, prey.position.z - z.at.z) < z.radius + prey.radius) {
        z.tick = EVERY;
        this.strike(z, prey);
      }
      if (z.age >= z.life) { this.live.splice(i, 1); this.spare.push(z); }
    }
  }
  /** Yumuşakça sönsünler. */
  hush(): void { for (const z of this.live) { z.damage = 0; z.life = Math.min(z.life, z.age + 0.8); } }
  clear(): void { this.spare.push(...this.live); this.live.length = 0; }
}
