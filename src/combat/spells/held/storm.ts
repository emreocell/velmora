/** Göğün Hükmü'nün kademeleri: büyünün kendisi değişmez, vuruşu kademenin satırıyla ölçeklenir ve yanında ek katman yürür. */
import type { Combat, GameContext, Localized, SpellCast, SpellDef, SpellInstance } from '../../../contracts';
import { Act, type Stage } from '../../act';
import { HELD, HELD_TIERS, heldId, type HeldTier } from '../../balance';
import { STAFF_STORM } from '../staff-storm';
import { plan } from './grand';
import { loose } from './loose';
import { footnote } from './storm/staff';
import { waves } from './waves';

/** Ana çizgi ve ek katman tek büyü gibi yaşar. */
class Duet implements SpellInstance {
  constructor(private readonly parts: readonly SpellInstance[]) {}
  get done(): boolean { return this.parts.every((p) => p.done); }
  update(dt: number): void { for (const p of this.parts) p.update(dt); }
  cancel(): void { for (const p of this.parts) p.cancel(); }
  dispose(): void { for (const p of this.parts) p.dispose(); }
}

/** Büyünün gördüğü dünya: patlaması geniş, duyurusu kademenin adıyla. Kalanı gerçeğinin kendisidir. */
const widened = (ctx: GameContext, id: string, wide: number): GameContext => {
  const combat = Object.create(ctx.combat) as Combat, events = Object.create(ctx.events) as GameContext['events'];
  combat.blast = (center, radius, damage) => ctx.combat.blast(center, radius * wide, damage);
  events.emit = (name, data) => ctx.events.emit(name, name === 'spell:impact' ? { ...data, id } : data);
  return Object.create(ctx, { combat: { value: combat }, events: { value: events } }) as GameContext;
};

export const stormTier = (tier: HeldTier, name: Localized): SpellDef => {
  const id = heldId('staff-storm', tier), num = HELD[id], by = HELD_TIERS[tier - 1]!, crest: Stage = (a) => { const crown = waves(a, plan(a, 'staff-storm', tier)), release = loose(a, 'staff-storm', tier), verse = footnote(a); return (t, dt) => { crown(t); release(t, dt); verse(t, dt); }; };
  const cast = (ctx: GameContext, c: SpellCast): SpellInstance => new Duet([STAFF_STORM.cast(widened(ctx, id, by.radius), { ...c, power: c.power * by.damage }), new Act(ctx, c, id, num, crest)]);
  return { id, name, cast, weapon: num.weapon, element: num.element, mana: num.mana, cooldown: num.cooldown, impactAt: num.impactAt, duration: num.duration };
};
