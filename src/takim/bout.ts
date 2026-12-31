/** Takım dövüşünün oyun içi yüzü: hikâyenin kahramanı ve savaşı, sunucunun sözüyle. Kardeşi `src/duel/bout.ts`; burada karşıda ve yanda birden çok beden vardır. */
import { Vector3 } from 'three';
import type { HuntCast } from '../combat/act';
import { ELEMENTS, HEAVY_BLOW, MANA, PLUNGE, SEALS, WEAPONS } from '../combat/balance';
import { mightOf } from '../combat/mastery';
import type { Combatant, Damage, Element, GameContext, System, Weapon } from '../contracts';
import type { Game } from '../core/game';
import type { PhasedSystem } from '../core/systems';
import { FIELDS } from '../duel/arena/fields';
import type { ArenaPlan } from '../duel/arena/plan';
import { HEALTH, HOLD_LEAST, LIMITS, ROWS, SWAP_REST, isPlunge, isReaction, isTop } from '../duel/balance';
import type { Ground } from '../duel/bout';
import { RANK } from '../duel/foeSpells';
import { Herald } from '../duel/herald';
import { SEAL_FROM, topRest } from '../duel/judge';
import type { Triple } from '../duel/protocol';
import { Gestures, poseOf } from '../duel/puppet';
import { Fight } from '../game/fight';
import { Vitals } from '../game/vitals';
import type { Player } from '../player';
import { WING } from '../player/tuning';
import { DYE, Figure, aim, type Tailor } from './bodies';
import type { TeamClient, TeamEvents } from './client';
import { hunts } from './judge';
import { MOST, type Struck } from './protocol';
import { sideOf } from './rules';
import { ARENAS, homeOf, meetOf } from './spots';

type Key = Parameters<ConstructorParameters<typeof Fight>[0]['input']['down']>[0];
/** Aşağıdakiler düellonunkiyle aynıdır; orada dışa açık değildir. Uçuş soluğunun dönüşü ve kalkış için en azı, sn. */
const AIR = { regain: 0.45, takeOff: 1.5 };
/** Sunucu kendi saatiyle sayar; erken basılıp geri çevrilmesin, sn. */
const POLITE = 0.35, RIM = 0.05, DARKEST = 0.55, STUN_STAGGER = 1;
const FLINCH = { least: 0.15, most: HEAVY_BLOW - 0.05, per: 90 };
const triple = (v: Vector3): Triple => [v.x, v.y, v.z];

export class Bout implements System {
  readonly id = 'takim';
  readonly vitals: Vitals;
  readonly fight: Fight;
  /** Benden başka herkes; koltuk sırasıyla dolar. */ readonly figures: readonly Figure[];
  /** Ekranların dinlediği haberler; Bout kendi işini bitirince çağırır. */ hooks: TeamEvents = {};
  /** Kalan sersemlik ya da donma, sn. */ bound = 0;
  readonly topLeft: Record<Element, number> = { fire: 0, frost: 0, wind: 0, storm: 0 };
  private readonly events: TeamEvents;
  private readonly stop: () => void;
  private readonly gestures = new Gestures();
  private readonly herald: Herald;
  /** Takımım ve karşımız, koltuk değişince yeniden dizilir. */ private readonly ours: Combatant[] = [];
  private readonly theirs: Combatant[] = [];
  private rising: { n: number; until: number } | null = null;
  private time = 0;
  private frame = 0;
  private air = Infinity;
  private plungeAt = -Infinity;
  private sealAge = 0;
  private sealed = false;
  private evading = false;
  /** Bitmiş maçtan hazırlığa dönüldü. */ private gathered = false;
  /** Durulan düzen ve son okunan oda. */ private layout = -1;
  private crew: TeamClient['crew'] | null = null;

  constructor(private readonly game: Game, readonly player: Player, readonly client: TeamClient, private readonly place: Ground, private readonly clock: () => number, private readonly tailor?: Tailor) {
    const { ctx } = game; this.vitals = new Vitals(player); for (const w of WEAPONS) this.vitals.worn[w] = this.vitals.tiers[w] = RANK;
    game.fx.slowmo = () => undefined; player.call = () => undefined; player.maxHp = HEALTH;
    const dive = player.plunge.start; player.plunge.start = (prey) => { if (this.time - this.plungeAt < LIMITS.plungeRest || !dive(prey)) return false; this.plungeAt = this.time; return true; };
    const world = Object.create(ctx, { terrain: { get: () => place.plan.surface } }) as GameContext;
    this.figures = Array.from({ length: MOST - 1 }, (_, i) => { const f = new Figure(ctx, world, i); f.puppet.struck = (d) => this.claim(f, d); return f; });
    this.herald = new Herald(world, (id, seed, point, dir, power) => this.send(id, seed, point, point, dir, power));
    this.fight = new Fight({ ctx: this.herald.ctx, input: this.limited(), player, vitals: this.vitals, allowed: () => true, kit: () => WEAPONS, swapRest: SWAP_REST, least: () => PLUNGE.from, mastery: (e) => this.mastery(e), tether: 1 });
    this.stop = ctx.events.on('spell:cast', ({ id, cast }) => this.report(id, cast));
    this.events = client.events = {
      room: () => this.hooks.room?.(), crew: () => this.hooks.crew?.(), tally: () => this.hooks.tally?.(), no: (why) => this.hooks.no?.(why), lost: () => this.hooks.lost?.(),
      match: (view, was) => { if (view.phase === 'count' && was.phase !== 'count') { this.gathered = false; this.layout = -1; this.settle(); } else if (view.phase === 'fight' && was.phase === 'count') this.refill(); this.hooks.match?.(view, was); },
      cast: (seat, to, c) => { const f = this.at(seat); if (f) { const late = f.cast(to < 0 && hunts(c.id) ? { ...c, free: true } : c, client.server - c.t, this.whom(to), client.tracks[to]); if (!f.mate) client.seen(seat, c.n, late); } this.hooks.cast?.(seat, to, c); },
      drop: (seat, n) => { this.at(seat)?.drop(n); this.hooks.drop?.(seat, n); }, dodged: (seat, from, n) => this.hooks.dodged?.(seat, from, n),
      struck: (m) => { if (m.seat === client.seat) this.suffer(m); this.hooks.struck?.(m); },
      deny: (n, mana) => { this.vitals.mana = Math.min(this.vitals.mana, mana); this.hooks.deny?.(n, mana); },
      swap: (seat, weapon) => { if (seat === client.seat) this.wield(weapon); else this.at(seat)?.hold(weapon); this.hooks.swap?.(seat, weapon); },
      down: (seat, by, back) => this.hooks.down?.(seat, by, back), rise: (seat, safe) => { this.rise(seat); this.hooks.rise?.(seat, safe); },
    };
  }
  get fighting(): boolean { return this.client.view.phase === 'fight'; }
  /** Takımlar hazırlıkta karşılıklı durur. */ get meeting(): boolean { return this.client.view.phase === 'lobby' || this.gathered; }
  get breath(): number { const { breath } = this.plan.field; return Math.min(this.air, breath) / breath; }
  get plan(): ArenaPlan { return this.place.plan; }
  /** Gövdesi daha kurulmamış koltuk var: hazır denmez. */ get short(): boolean { if (!this.tailor) return false; for (let i = this.client.plan.people - 1; i--;) if (!this.figures[i]!.puppet.body) return true; return false; }
  /** Koltuktaki beden; benimkinde ve boşta tanımsız. */
  at(seat: number): Figure | undefined { for (const f of this.figures) if (f.seat === seat) return f; return undefined; }
  /** Koltuktakinin yeri ve canı. */
  whom(seat: number): Combatant | null { return seat < 0 ? null : seat === this.client.seat ? this.player : this.at(seat)?.puppet ?? null; }

  init(): void {}
  /** Oyuncu kurulduktan sonra: donanım ve başlangıç yeri. */
  enter(): void { this.wear(); this.settle(); }
  /** Seçilen silah ve kıyafet. Dövüşte seçilen, bir sonraki doğuşta ele gelir. */
  wear(quiet = true): void { const { client: { gear }, player } = this; player.carry(WEAPONS); this.wield(gear.weapon); void player.dress(gear.outfit, quiet); }
  private wield(weapon: Weapon): void { this.vitals.weapon = this.fight.combat.weapon = weapon; this.player.hold(weapon); }
  /** Maç bitti, yenisinden önce donanım seçilecek. */
  gather(): void { this.gathered = this.client.view.phase === 'done'; }
  /** Altı kişilik odanın gövdeleri de istenir. */
  cloak(): void { const { client, tailor } = this; if (tailor) for (let i = 0; i < client.plan.people - 1; i++) { const f = this.figures[i]!; f.tailor(tailor, client.crew[f.seat]?.gear.outfit ?? 'cirak'); } }

  early(real: number): void {
    this.time += real; const { client, player, vitals, fight, meeting } = this; client.update(this.clock(), real); this.settle();
    this.bound = Math.max(0, this.bound - real); for (const e in this.topLeft) this.topLeft[e as Element] = Math.max(0, this.topLeft[e as Element] - real);
    player.hp = meeting ? HEALTH : client.hp(client.seat); const free = this.fighting && player.alive && this.bound === 0; player.held = !free;
    if (this.fighting && player.alive) this.sealAge += real; vitals.grand = this.sealed ? 0 : Math.min(1, this.sealAge / (SEAL_FROM + POLITE));
    for (const { seat, puppet } of this.figures) { if (seat < 0) continue; puppet.hp = meeting ? HEALTH : client.hp(seat); if (meeting) puppet.rest(real); else puppet.follow(client.tracks[seat]!, client.server, real); }
    fight.early(real, free); this.trade(); for (const f of this.figures) if (f.seat >= 0) f.update(real, meeting ? null : client.tracks[f.seat]!.latest, f.mate ? this.theirs : this.ours);
    const { atmosphere } = this.game.ctx; atmosphere.darken = Math.min(DARKEST, atmosphere.darken);
    const { motion } = player, evading = motion.dashLeft > 0 || motion.rollLeft > 0; if (evading && !this.evading && free) client.dodge(motion.rollLeft > 0); this.evading = evading;
  }
  /** Oyuncudan sonra: sahanın kenarı, tavan ve soluk. */
  keep(dt: number): void {
    const { motion } = this.player, { pos, vel, lungs } = motion, { radius, ceiling, breath, regain = AIR.regain } = this.plan.field, far = Math.hypot(pos.x, pos.z), edge = radius - RIM;
    if (far > edge) { const nx = pos.x / far, nz = pos.z / far, out = Math.max(0, vel.x * nx + vel.z * nz); pos.x = nx * edge; pos.z = nz * edge; vel.x -= nx * out; vel.z -= nz * out; }
    if (pos.y > ceiling) { pos.y = ceiling; vel.y = Math.min(0, vel.y); }
    const riding = motion.mode === 'ride'; this.air = Math.min(breath, riding ? Math.max(0, Math.min(breath, this.air) - dt) : this.air + dt * regain); motion.canFly = riding || this.air > AIR.takeOff;
    lungs.value = Math.min(lungs.value, this.breath); if (riding && this.air === 0 && !lungs.winded) lungs.bite(lungs.depth);
    this.gestures.watch(this.player.anim);
  }
  update(dt: number, time: number): void { aim(this.game.ctx); this.frame++; this.figures.forEach((f, i) => f.draw(dt, time, (this.frame + i) % 2 === 0)); }
  /** Bu karenin son hâli odaya gider; yerde yatan bir şey söylemez. */
  tell(): void { const { client, player } = this; if (client.playing && client.up(client.seat) && client.due) client.pose(poseOf(player, this.gestures, this.fight.combat.loading, LIMITS.hold + 1)); }
  dispose(): void { if (this.client.events === this.events) this.client.events = {}; this.stop(); this.hooks = {}; this.herald.dispose(); for (const f of this.figures) f.dispose(); this.fight.dispose(); }

  // --- düzen ---

  /** Oda, koltuk ya da evre değiştiyse herkes yeni yerine geçer; yalnız donanım değiştiyse kimse kımıldamaz. */
  private settle(): void {
    const { client, meeting, place } = this, { plan, seat, crew } = client, layout = Number(meeting) + seat * 2 + plan.people * 16 + ARENAS.indexOf(plan.arena) * 128; if (layout === this.layout && crew === this.crew) return;
    if (plan.arena !== place.plan.field.id) place.move(plan.arena); const moved = layout !== this.layout; this.layout = layout; this.crew = crew;
    if (moved) { this.game.marks.restore('[]'); const { motion } = this.player; motion.lungs.depth = WING.depth[motion.wing - 1]! * (place.plan.field.breath / FIELDS.halka.breath); this.player.dyed = DYE[client.side]; this.refill(); }
    this.muster(moved);
  }
  /** Kim nerede oturuyor. Biten maçın robotları sonuç ekranında da görünür. */
  private muster(moved: boolean): void {
    const { client, figures, meeting, ours, theirs } = this, { plan: { people, arena }, crew, side } = client; ours.length = theirs.length = 0; ours.push(this.player); if (moved) for (const f of figures) f.hush();
    let seat = 0; for (const f of figures) {
      if (seat === client.seat) seat++; const at = seat < people ? seat++ : -1; f.sit(at, at >= 0 && sideOf(at) === side); if (at < 0) continue;
      (f.mate ? ours : theirs).push(f.puppet); const member = crew[at]; if (moved) this.stand(f); if (member) f.dress(member.gear, client.arms[at]!); if (member || client.view.phase !== 'done' || meeting) f.puppet.show(!!member);
    }
    if (moved) { const { x, z, yaw } = meeting ? meetOf(arena, client.seat, people) : homeOf(arena, client.seat, people); this.player.spawn(x, z, yaw); this.wear(); }
  }
  private stand({ seat, puppet }: Figure): void { const { client: { plan: { people, arena } }, meeting, plan: { surface } } = this, { x, z, yaw } = meeting ? meetOf(arena, seat, people) : homeOf(arena, seat, people); puppet.place(x, surface.heightAt(x, z), z, yaw); }
  /** Doğan dolu mana ve temiz hesapla başlar; hakem de öyle yapar. */
  private refill(): void {
    this.fight.reset(); for (const f of this.figures) f.ledger.clear(); this.herald.clear(); this.rising = null; this.vitals.mana = MANA.max; this.bound = this.sealAge = 0; this.sealed = false; this.air = Infinity; this.plungeAt = -Infinity;
    for (const e in this.topLeft) this.topLeft[e as Element] = 0; this.player.motion.lungs.reset();
  }
  private rise(seat: number): void {
    const { client, client: { plan } } = this; if (seat !== client.seat) { const f = this.at(seat); if (f) { this.stand(f); f.hold(client.arms[seat]!); f.ledger.clear(); } return; }
    const { x, z, yaw } = homeOf(plan.arena, seat, plan.people); this.refill(); this.player.hp = HEALTH; this.player.spawn(x, z, yaw); this.wear();
  }

  // --- atışlarım ---

  private limited(): { down(a: Key): boolean; pressed(a: Key): boolean; readonly look: { x: number; y: number } } {
    const { input } = this.game, long = (a: Key): boolean => { const { loading } = this.fight.combat; return loading?.key === a && loading.load.time >= LIMITS.hold; };
    return { down: (a) => input.down(a) && !long(a), pressed: (a) => { const on = input.pressed(a); if (on && a === 'dash') this.recant(); return on; }, look: input.look };
  }
  /** Yalnız kaçışla bozulabilen atışın hesabı sunucuda kapanır. */
  private recant(): void { const { rising } = this; this.rising = null; if (rising && this.time < rising.until) this.client.drop(rising.n); }
  /** Dinlenen ikinci kademe mühürlü görünür; atarken mana düşmüştür, güç değişmez. */
  private mastery(e: Element): number { return this.fight.combat.mana >= this.vitals.mana && this.topLeft[e] > HOLD_LEAST[2] ? RANK - 1 : RANK; }
  /** Yeni silah, onunla atılandan önce bildirilir. */
  private trade(): void { const { weapon } = this.fight.combat; if (this.fighting && this.player.alive && weapon !== this.client.armed) this.client.swap(weapon); }
  private report(id: string, cast: HuntCast): void {
    this.trade();
    const { element } = ROWS[id] ?? {}; if (element) this.herald.learn(element, cast.seed);
    if (isTop(id)) for (const e of ELEMENTS) this.topLeft[e] = topRest(this.client.gear, e) + POLITE; if (id in SEALS) this.sealed = true;
    const row = ROWS[id]!, n = this.send(id, cast.seed, cast.origin, cast.target, cast.dir, isPlunge(id) ? cast.power : element ? mightOf(RANK) : 1, cast.prey);
    this.rising = row.weapon === 'staff' ? null : { n, until: this.time + row.impactAt };
  }
  private send(id: string, seed: number, from: Vector3, to: Vector3, dir: Vector3, pw: number, prey?: Combatant | null): number {
    const aimed = this.figures.find((f) => f.puppet === prey && !f.mate), quarry = hunts(id) ? aimed ?? this.closest(to) : undefined;
    const n = this.client.cast({ id, seed, o: triple(from), a: triple(to), d: triple(dir), pw, ...(hunts(id) && { lag: quarry ? this.client.tracks[quarry.seat]!.lag : 0, free: !aimed }) });
    for (const f of this.figures) if (f.seat >= 0 && !f.mate) f.ledger.add(n, id, isReaction(id) || !isPlunge(id) ? pw : 1, this.time); return n;
  }
  /** Nişansız atışta çemberin bulacağı rakip: noktaya en yakın olan. */
  private closest(to: Vector3): Figure | undefined { let best: Figure | undefined, least = Infinity; for (const f of this.figures) { if (f.seat < 0 || f.mate || !f.puppet.alive) continue; const far = f.puppet.position.distanceToSquared(to); if (far < least) { least = far; best = f; } } return best; }
  private claim(f: Figure, d: Damage): void { if (f.mate) return; this.herald.blow.copy(d.dir); const hit = this.fighting ? f.ledger.match(d, this.time) : null; if (hit) this.client.claim(hit.n, f.seat, hit.share); }

  // --- yediğim vuruş ---

  private suffer(m: Struck): void {
    const { player } = this, row = ROWS[m.id]!, hard = m.control === 'stun' || m.control === 'freeze', { chill } = player;
    player.hp = m.hp + m.damage; player.immune = 0; const dir = new Vector3(m.dir[0], 0.15, m.dir[1]), point = player.position.clone().setY(player.position.y + player.height * 0.55);
    player.hit({ amount: m.damage, element: row.element, weapon: row.weapon, stagger: hard ? STUN_STAGGER : Math.min(FLINCH.most, Math.max(FLINCH.least, (m.damage * 3) / FLINCH.per)), source: 'enemy', point, dir });
    player.hp = m.hp; player.immune = 0; player.chill = m.control === 'chill' ? Math.max(chill, m.seconds) : chill; if (hard) this.bound = Math.max(this.bound, m.seconds);
  }
}

/** Sahanın bekçisi oyuncudan sonra yürür; `Bout` ise oyuncudan önce. */
export const fence = (bout: Bout): PhasedSystem => ({ id: 'takim-halka', init: () => bout.enter(), fixed: (dt) => bout.keep(dt), late: () => bout.tell() });
