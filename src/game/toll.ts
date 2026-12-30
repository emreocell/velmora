import type { Combatant, Damage } from '../contracts';
import type { Blow } from '../core/combat';

/** Vuruşun ultiye yazılan canı: Büyük Mührün kendi vuruşu sayılmaz, öldüren vuruş kalan can kadar sayılır. */
export class Toll {
  /** Son görülen can; hiç vurulmamış düşman tamdır. */ private readonly left = new WeakMap<Combatant, number>();

  /** Can düştükten sonra çağrılır (`combat:hit`). */
  count(target: Combatant, damage: Damage): number {
    const { hp } = target, had = this.left.get(target) ?? target.maxHp;
    if (hp > 0) this.left.set(target, hp); else this.left.delete(target);
    if ((damage as Blow).grand) return 0;
    return hp > 0 ? damage.amount : Math.min(damage.amount, had);
  }
}
