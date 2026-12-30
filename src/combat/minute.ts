/** Bir dakikalık dövüş: gerçek savaş sistemini betikli bir oyuncu sürer, verdiği hasarı sayar. Yalnız sınama ve ölçüm kullanır. */
import { Vector3 } from 'three';
import { CombatSystem } from '.';
import type { Combatant, Element, GameContext, Weapon } from '../contracts';
import { CombatField, type Body } from '../core/combat';
import { ELEMENTS, HELD, HOLD, HOLD_SPELL, SPELLS, heldId } from './balance';
import { HOLD_RANK } from './mastery';
import { testWorld } from './testkit';

const STEP = 1 / 30;
export const MINUTE = 60;
/** Oyuncunun duracağı uzaklık, m */
const GAP: Record<Weapon, number> = { sword: 2, staff: 10, bow: 16 };
/** Kalabalık: hedefin çevresindekiler, m */
const CROWD = [[2.6, 0.8], [-2.4, 1], [1.4, -2.6], [-1.6, -2.4]] as const;
/** İtilen düşman yerine bu hızla döner, m/sn */
const RETURNS = 5;
/** Kademe dolduktan sonra tuşun bırakıldığı pay, sn */
const SURE = 0.05;
/** Kılıç atılışından sonra oyuncunun yerine döndüğü süre, sn */
const BACK = 0.5;

export type Grade = 0 | 1 | 2;
export interface Bout {
  weapon: Weapon; elements: readonly Element[]; rank: number;
  /** Büyünün ve sol tıkın basılı tutulduğu kademe; `spell` null ise büyü atılmaz */ spell: Grade | null; blow: Grade;
  crowd?: boolean;
  /** Hedefin yana kayma hızı, m/sn */ strafe?: number;
  /** Oyuncu bu aralıkla atılır, sn */ dash?: number;
}

/** Saniyedeki hasar, bütün hedeflerin toplamı. */
export const minute = (bout: Bout, seconds = MINUTE): number => {
  const { weapon, elements, rank, spell, blow, crowd = false, strafe = 0, dash = 0 } = bout, w = testWorld(), field = new CombatField(), ctx: GameContext = { ...w.ctx, combat: field }, held = new Set<string>(), fresh = new Set<string>(); let total = 0, now = 0, castAt = -BACK;
  const unit = (id: string, team: Combatant['team'], x: number, z: number): { unit: Body; home: Vector3 } => {
    const self: Body = { id, team, position: new Vector3(x, 0, z), radius: 0.5, height: 1.8, hp: 1e9, maxHp: 1e9, alive: true, rooted: !crowd, hit: (damage) => { if (team === 'enemy') total += damage.amount; ctx.events.emit('combat:hit', { target: self, damage }); } }; field.register(self); return { unit: self, home: self.position.clone() };
  };
  const gap = GAP[weapon], hero = unit('kahraman', 'player', 0, 0).unit, foes = [unit('hedef', 'enemy', 0, -gap), ...(crowd ? CROWD.map(([x, z], i) => unit(`komşu-${i}`, 'enemy', x, z - gap)) : [])];
  const system = new CombatSystem({ focus: hero.position, mastery: () => rank, input: { down: (a) => held.has(a), pressed: (a) => fresh.has(a) } }); system.init(ctx); system.weapon = weapon; ctx.events.on('spell:cast', () => { castAt = now; });
  /** Süren basış */ const grip = { key: '', until: Infinity }; let dashAt = dash, turn = 0; const spot = new Vector3();
  const press = (key: string, long: number): void => { fresh.add(key); held.add(key); grip.key = key; grip.until = now + long; };
  const wanted = (): Element | null => {
    if (spell === null) return null; const tier = spell && rank >= HOLD_RANK[spell] ? spell : 0;
    for (let i = 0; i < elements.length; i++) { const e = elements[(turn + i) % elements.length]!, id = `${weapon}-${e}` as const, mana = tier ? HELD[heldId(id, tier)].mana : SPELLS[id].mana; if (system.ready(id) >= 1 && system.mana >= mana) { turn += i + 1; return e; } } return null;
  };
  const blowFor = weapon === 'bow' ? HOLD.tiers.bow[blow ? blow - 1 : 0]! + SURE : blow ? HOLD.tiers[weapon][blow - 1]! + SURE : STEP;
  while (now < seconds) {
    const freed = now >= grip.until; if (freed) { held.delete(grip.key); grip.until = Infinity; }
    if (dash && now >= dashAt) { dashAt += dash; fresh.add('dash'); }
    if (grip.until === Infinity && !freed && !system.busy) { const e = wanted(); if (e) press(e, spell ? HOLD_SPELL[spell - 1]! + SURE : STEP); else press('attack', blowFor); }
    for (const f of foes) { spot.copy(f.home); spot.x += strafe ? (Math.abs(((now * strafe) % 24) - 12) - 6) : 0; const step = (strafe + RETURNS) * STEP; if (f.unit.position.distanceTo(spot) <= step) f.unit.position.copy(spot); else f.unit.position.add(spot.sub(f.unit.position).setLength(step)); }
    if (now - castAt > BACK) hero.position.set(0, 0, 0); ctx.camera.position.set(0, 1.4, 0.5); const { x, y, z } = foes[0]!.unit.position; ctx.camera.lookAt(x, y + 1, z); ctx.camera.updateMatrixWorld(); field.refresh();
    system.early(STEP); fresh.clear(); now += STEP;
  }
  system.dispose(); return total / seconds;
};

const GRADES = [0, 1, 2] as const;
/** Aynı ustalıktaki oyuncunun bulabileceği en iyi döngü. */
export const best = (bout: Omit<Bout, 'spell' | 'blow'>, seconds = MINUTE): { rate: number; spell: Grade; blow: Grade } => {
  const blows = GRADES.map((blow) => ({ blow, rate: minute({ ...bout, spell: null, blow }, seconds / 3) })).sort((a, b) => b.rate - a.rate), { blow } = blows[0]!;
  return GRADES.filter((s) => !s || bout.rank >= HOLD_RANK[s]).map((spell) => ({ spell, blow, rate: minute({ ...bout, spell, blow }, seconds) })).sort((a, b) => b.rate - a.rate)[0]!;
};
export const ALONE: readonly (readonly Element[])[] = [...ELEMENTS.map((e) => [e]), ELEMENTS];
