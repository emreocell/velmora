/** Basamağın büyüye etkisi, gerçek savaş sistemiyle. */
import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { CombatSystem } from '.';
import type { Combatant, Damage, Element, GameContext } from '../contracts';
import { CombatField } from '../core/combat';
import { ELEMENTS, HOLD_SPELL } from './balance';
import { EXTRA_RANK, MIGHT_PER_RANK, REACTION_AT_TOP, TOP_RANK } from './mastery';
import { stubCanvas, testWorld } from './testkit';

const STEP = 1 / 60;
/** İki kademenin de dolmasına yeten basış, sn */
const LONG = HOLD_SPELL[1] + 0.2;
/** Hedef ve komşusu */
const PAIR = [[0, -6], [5, -6]] as const;

/** Asalı kahraman, önünde vurulunca olay yayan hedefler; her element aynı basamakta. */
const field = (rank: number, foes: readonly (readonly [number, number])[] = [[0, -6]]) => {
  const w = testWorld(), combat = new CombatField(), ctx: GameContext = { ...w.ctx, combat }, held = new Set<string>(), fresh = new Set<string>(), hits: { id: string; damage: Damage }[] = [];
  const unit = (id: string, team: Combatant['team'], x: number, z: number): Combatant => {
    const self: Combatant = { id, team, position: new Vector3(x, 0, z), radius: 0.5, height: 1.8, hp: 1e6, maxHp: 1e6, alive: true, hit: (damage) => { hits.push({ id, damage }); ctx.events.emit('combat:hit', { target: self, damage }); } }; combat.register(self); return self;
  };
  const hero = unit('kahraman', 'player', 0, 0), [foe] = foes.map(([x, z], i) => unit(`hedef-${i}`, 'enemy', x, z)); ctx.camera.position.set(0, 1.4, 0.5); ctx.camera.lookAt(0, 1, -6); ctx.camera.updateMatrixWorld();
  const system = new CombatSystem({ focus: hero.position, mastery: () => rank, input: { down: (a) => held.has(a), pressed: (a) => fresh.has(a) } }); system.init(ctx);
  const pass = (seconds: number): void => { for (let t = 0; t < seconds - STEP / 2; t += STEP) { system.early(STEP); combat.refresh(); fresh.clear(); } };
  const press = (e: Element, seconds: number): void => { held.add(e); fresh.add(e); pass(seconds); };
  const cast = (e: Element, seconds = 0.05, after = 6): void => { press(e, seconds); held.delete(e); pass(after); };
  const strike = (e: Element): void => foe!.hit({ amount: 0, element: e, weapon: 'staff', stagger: 0, source: 'player', point: foe!.position, dir: new Vector3(0, 0, -1) });
  /** Ekin vuruşları silahsızdır: ne tepkime doğurur ne ustalık öğretir. */
  const sum = (extra: boolean): number => hits.reduce((s, { damage: d }) => s + (d.element && !d.weapon === extra ? d.amount : 0), 0);
  return { ...w, system, foe: foe!, hits, pass, press, cast, strike, sum, casts: () => (w.events.get('spell:cast') as { id: string }[] | undefined ?? []).map((c) => c.id) };
};

describe('ustalığın büyüye etkisi', () => {
  beforeAll(stubCanvas);
  it.each([[1, 0], [2, 1], [3, 1], [4, 2], [5, 2]])('%i. basamakta basılı tutmak en çok %i. kademeye dolar', (rank, tier) => {
    const a = field(rank); a.press('fire', LONG); expect(a.system.tier).toBe(tier); expect(a.system.loading!.load.locked).toBe(tier < 2);
    a.cast('fire', STEP); expect(a.casts()).toEqual([tier ? `staff-fire-${tier}` : 'staff-fire']);
  });
  it('kilitli kademe manayla açılmaz', () => { const a = field(1); a.press('frost', LONG * 5); expect(a.system.mana).toBe(100); expect(a.system.tier).toBe(0); });
  it.each(ELEMENTS)('%s: her basamak hasarı büyütür, ek vuruş üçüncüde gelir ve sonra ağırlaşır', (e) => {
    const [one, two, three, five] = [1, 2, EXTRA_RANK, TOP_RANK].map((rank) => { const a = field(rank, PAIR); a.cast(e); return { main: a.sum(false), extra: a.sum(true) }; });
    expect(one!.main).toBeGreaterThan(0); expect(two!.main / one!.main).toBeCloseTo(MIGHT_PER_RANK); expect([one!.extra, two!.extra]).toEqual([0, 0]);
    expect(three!.main).toBeGreaterThanOrEqual(two!.main); expect(three!.extra).toBeGreaterThan(0); expect(five!.extra).toBeGreaterThan(three!.extra * MIGHT_PER_RANK ** 2 * 0.99);
    expect(five!.main + five!.extra).toBeLessThan(one!.main * 2.2);
  });
  it('yıldırımın eki komşuya sıçrar', () => {
    const near = PAIR, reached = (rank: number): boolean => { const a = field(rank, near); a.cast('storm'); return a.hits.some((h) => h.id === 'hedef-1' && !h.damage.weapon); };
    expect(reached(2)).toBe(false); expect(reached(EXTRA_RANK)).toBe(true);
  });
  it('ek vuruş tepkime doğurmaz', () => { const a = field(TOP_RANK); a.cast('fire', 0.05, 0.9); a.pass(6); expect(a.sum(true)).toBeGreaterThan(0); expect(a.events.has('reaction')).toBe(false); });
  it('son basamak elementin tepkimesini dörtte bir güçlendirir', () => {
    const burst = (rank: number): number => { const a = field(rank); a.strike('frost'); a.strike('fire'); a.pass(2); return a.hits.reduce((s, h) => s + h.damage.amount, 0); };
    expect(burst(1)).toBeGreaterThan(0); expect(burst(4)).toBeCloseTo(burst(1)); expect(burst(TOP_RANK) / burst(1)).toBeCloseTo(REACTION_AT_TOP);
  });
});
