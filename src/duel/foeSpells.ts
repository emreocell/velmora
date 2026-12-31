/** Rakibin büyüleri: aynı tanım ve tohumla burada yeniden oynar, hasar vermez. Geç gelen büyü hızlanarak vaktine yetişir. */
import { Color, Vector3 } from 'three';
import type { HuntCast } from '../combat/act';
import { ATTACK_ACTS, CHARGED_ACTS, CHARGING, PLUNGE_ACTS, PLUNGE_FALLS } from '../combat/attacks';
import { ALL, castReaction, isReaction } from '../combat/book';
import { HOLD, HOLD_SPELL } from '../combat/balance';
import { fill, heldCast, type HeldCast } from '../combat/hold';
import { mightOf } from '../combat/mastery';
import { GATHERING, HELD_SPELLS } from '../combat/spells/held';
import { atRank, castEcho } from '../combat/spells/mastery';
import type { CameraFx, Combat, Combatant, Element, GameContext, SpellCast, SpellDef, SpellInstance, Weapon } from '../contracts';
import { createEvents } from '../core/events';
import { ROWS } from './balance';
import type { Cast, Pose } from './protocol';
import type { Puppet } from './puppet';
import type { Track } from './track';

/** İki uçta da herkesin ustalığı ve silah kademesi budur. */
export const RANK = 4;
/** Geç kalan büyü en çok bu hızla oynar. */
const HURRY = 1.5;
/** Rakibin kendi sarsıntısından bana gelen pay. */
const SHARED_SHAKE = 0.5;
const REACH = 9;

/** Uzaktaki büyünün gösterişi: ustalığın çizimi, göğü karartıp karartmadığı ve vuruştan sonra izinin kaç kat hızlı kapandığı. Vuruş anı değişmez. */
export interface Show { rank: number; quiet: boolean; fade: number }
const FULL: Show = { rank: RANK, quiet: false, fade: 1 };
/** Kademe yalnız yüklü vuruşu ve dalışı değiştirir; ötekiler kimliğiyle bulunur. */
const defsOf = (rank: number): Map<string, SpellDef> => new Map<string, SpellDef>([
  ...ATTACK_ACTS.map((d) => [d.id, d] as const),
  ...Object.values(CHARGED_ACTS).flat().map((steps) => [steps[RANK - 1]!.id, steps[rank - 1]!] as const),
  ...Object.values(PLUNGE_ACTS).map((steps) => [steps[RANK - 1]!.id, steps[rank - 1]!] as const),
  ...HELD_SPELLS.map((d) => [d.id, d] as const),
  ...ALL.map((d) => [d.id, d.element ? atRank(d, rank) : d] as const),
]);
const BOOKS = new Map<number, Map<string, SpellDef>>();
const bookOf = (rank: number): Map<string, SpellDef> => { let b = BOOKS.get(rank); if (!b) BOOKS.set(rank, b = defsOf(rank)); return b; };
/** Göğe dokunmayan hava: karartma ve boyama burada kalır, rüzgâr ve saat dünyanınkidir. */
const hush = (air: GameContext['atmosphere']): GameContext['atmosphere'] => Object.create(air, { darken: { value: 0, writable: true }, tint: { value: new Color(1, 1, 1) }, gather: { value: { x: 0, z: 0, amount: 0 } }, flash: { value: 0, writable: true } }) as GameContext['atmosphere'];
interface Playing { /** Rakibin atış sırası; yan sahnelerde yok. */ n?: number; spell: SpellInstance; age: number; lag: number; impactAt: number; trail?: number }

export class FoeSpells {
  private readonly ctx: GameContext;
  private readonly mirror: Combatant;
  private readonly live: Playing[] = [];
  private pledge: { id: string; element: Element; seed: number; dir: Vector3 } | null = null;
  private load: { key: string; cast: HeldCast; spell: SpellInstance; marks: readonly [number, number] } | null = null;
  private fall: { cast: SpellCast; spell: SpellInstance } | null = null;
  private evading = false;
  private readonly way = new Vector3();

  /** `target`: bu ekranın oyuncusu; rakibin büyüsü ona yönelir ama dokunmaz. */
  constructor(world: GameContext, private readonly foe: Puppet, private readonly target: Combatant, private readonly own?: Track, private readonly look: Show = FULL) {
    bookOf(look.rank); // İlk vuruşta bütün tanımları kurma.
    const mirror: Combatant = this.mirror = { id: 'ayna', team: 'enemy', radius: target.radius, height: target.height, position: target.position.clone(), hp: 1, maxHp: 1, get alive() { return target.alive; }, hit() {} };
    Object.assign(mirror, { rooted: true });
    const ghost: Combatant = { id: 'iz', team: 'player', radius: foe.radius, height: foe.height, position: new Vector3(), hp: 1, maxHp: 1, alive: true, hit() {} };
    const near = (c: Combatant, at: Vector3, r: number): boolean => { const y = Math.min(c.position.y + c.height, Math.max(c.position.y, at.y)); return Math.hypot(c.position.x - at.x, y - at.y, c.position.z - at.z) <= r + c.radius; };
    const combat: Combat = {
      query: (at, r, team, out) => { out.length = 0; if (team === 'enemy' && mirror.alive && near(mirror, at, r)) out.push(mirror); else if (team === 'player') { ghost.position.copy(foe.position); if (near(ghost, at, r)) out.push(ghost); } return out; },
      blast() {}, register: () => () => undefined,
    };
    const quiet: CameraFx = { shake: (a, s) => world.cameraFx.shake(a * SHARED_SHAKE, s), punch() {}, slowmo() {}, desaturate() {} }, events = createEvents();
    this.ctx = Object.create(world, { combat: { value: combat }, cameraFx: { value: quiet }, events: { value: events }, ...(look.quiet && { atmosphere: { value: hush(world.atmosphere) } }) }) as GameContext;
    events.on('spell:impact', ({ id, point }) => this.answer(id, point));
  }

  /** Büyüyü başlatır; bu ekranda vuruş anının kaç sn geriden geleceğini döner. */
  begin(c: Cast, age: number): number {
    const row = ROWS[c.id], point = new Vector3(...c.a), dir = new Vector3(...c.d); if (!row) return 0;
    const lag = Math.max(0, age); let spell: SpellInstance;
    const hunt = row.weapon === 'staff' && row.element;
    const trail = hunt ? c.t - (c.lag ?? 0) : undefined;
    this.locate(trail);
    if (isReaction(c.id)) spell = castReaction(this.ctx, c.id, point, dir, c.seed, c.pw);
    else {
      const def = bookOf(this.look.rank).get(c.id); if (!def) return 0; this.unload(); this.land();
      const cast: HuntCast = { origin: new Vector3(...c.o), target: point, dir, seed: c.seed, power: c.pw };
      if (hunt && !c.free) cast.prey = this.mirror;
      spell = def.cast(this.ctx, cast);
      this.pledge = row.element && !isReaction(c.id) ? { id: c.id, element: row.element, seed: c.seed, dir } : null;
    }
    this.live.push({ n: c.n, spell, age: 0, lag, impactAt: row.impactAt, ...(trail !== undefined && { trail }) });
    return Math.max(0, lag - row.impactAt * (1 - 1 / HURRY));
  }
  /** Rakip inmemiş atışını bozdu. */
  drop(n: number): void { for (const p of this.live) if (p.n === n && p.age < p.impactAt) p.spell.cancel(); }

  /** Çemberin saati yetişirken av da aynı yoldan geçer. */
  private locate(t?: number): void {
    const at = this.mirror.position.copy(this.target.position);
    if (t !== undefined) this.own?.positionAt(t, at);
  }

  update(dt: number, pose: Pose | null): void {
    this.locate();
    if (pose) this.follow(dt, pose);
    for (const p of this.live) {
      this.locate(p.trail === undefined ? undefined : p.trail + p.age);
      const hurry = Math.min(p.lag, dt * (HURRY - 1)), step = p.age > p.impactAt ? dt * this.look.fade + hurry : dt + hurry; p.lag -= hurry; p.age += step; p.spell.update(step);
    }
    for (let i = this.live.length; i--;) if (this.live[i]!.spell.done) this.live.splice(i, 1);
  }
  clear(): void { for (const p of this.live) p.spell.dispose(); this.live.length = 0; this.load?.spell.dispose(); this.fall?.spell.dispose(); this.load = this.fall = this.pledge = null; }

  /** Dolum ve düşüş sahneleri rakibin durumundan yürür; kaçınması onları söndürür. */
  private follow(dt: number, pose: Pose): void {
    const { foe } = this, evading = (pose.f & 3) > 0; if (evading && !this.evading && this.weapon !== 'staff') { this.unload(); this.land(); } this.evading = evading;
    const weapon = this.weapon; if (pose.load !== (this.load?.key ?? '')) { this.unload(); if (pose.load) this.gather(weapon, pose.load); }
    if (this.load) { const { cast, spell, marks } = this.load; this.point(cast, weapon === 'bow' || pose.load === 'attack'); fill(cast.load, pose.lt, marks); spell.update(dt); }
    const falling = pose.act === 'plunge_start' || pose.act === 'plunge_fall'; if (!falling) this.land(); else if (!this.fall) { const cast = this.point(this.blank(), false); this.fall = { cast, spell: PLUNGE_FALLS[weapon][this.look.rank - 1]!.cast(this.ctx, cast) }; }
    if (this.fall) { this.fall.cast.origin.copy(foe.position); this.fall.spell.update(dt); }
  }
  weapon: Weapon = 'staff';
  private gather(weapon: Weapon, key: string): void {
    const element = key === 'attack' ? null : (key as Element), scene = element ? GATHERING[`${weapon}-${element}`] : CHARGING[weapon][this.look.rank - 1]!, cast = heldCast(this.point(this.blank(), true)); this.load = { key, cast, marks: element ? HOLD_SPELL : HOLD.tiers[weapon], spell: scene.cast(this.ctx, cast) };
  }
  private blank(): SpellCast { return { origin: new Vector3(), target: new Vector3(), dir: new Vector3(), seed: 1, power: 1 }; }
  private point(cast: SpellCast, high: boolean): SpellCast {
    const { foe, target, way } = this; cast.origin.copy(foe.position); foe.facing(cast.dir); way.subVectors(target.position, foe.position); const far = Math.hypot(way.x, way.z), ahead = far > 0 && (way.x * cast.dir.x + way.z * cast.dir.z) / far > 0.8;
    if (ahead) cast.target.copy(target.position).setY(target.position.y + (high ? target.height * 0.55 : 0)); else { cast.target.copy(foe.position).addScaledVector(cast.dir, REACH); cast.target.y = this.ctx.terrain.heightAt(cast.target.x, cast.target.z) + (high ? 1 : 0); } return cast;
  }
  private unload(): void { if (!this.load) return; this.load.spell.cancel(); this.live.push({ spell: this.load.spell, age: 0, lag: 0, impactAt: 0 }); this.load = null; }
  private land(): void { if (!this.fall) return; this.fall.spell.cancel(); this.live.push({ spell: this.fall.spell, age: 0, lag: 0, impactAt: 0 }); this.fall = null; }
  /** Ustalığın eki de aynı tohumla açılır. */
  private answer(id: string, point: Vector3): void {
    const p = this.pledge; if (p?.id !== id) return; this.pledge = null; if (this.look.rank < RANK) return;
    this.live.push({ spell: castEcho(this.ctx, p.element, RANK, point.clone(), p.dir, ROWS[id]!.radius, p.seed, mightOf(RANK)), age: 0, lag: 0, impactAt: 0 });
  }
}
