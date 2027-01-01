/** Düellonun oyun içi yüzü: hikâyenin kahramanı ve savaşı, sunucunun sözüyle. Can ve tur sunucudan, his ve görüntü buradan gelir. */
import { Vector3 } from 'three';
import type { HuntCast } from '../combat/act';
import { ELEMENTS, HEAVY_BLOW, MANA, PLUNGE, SEALS, WEAPONS } from '../combat/balance';
import { mightOf } from '../combat/mastery';
import type { Damage, Element, GameContext, System, Weapon } from '../contracts';
import type { Game } from '../core/game';
import type { PhasedSystem } from '../core/systems';
import { Fight } from '../game/fight';
import { Vitals } from '../game/vitals';
import type { Player } from '../player';
import { CARRY, PLUNGE as BODY_PLUNGE, WING } from '../player/tuning';
import { refuge } from './arena/isles';
import type { ArenaPlan } from './arena/plan';
import { FIELDS, type Spot } from './arena/fields';
import { HOLD_LEAST, LEAP_PLUNGE, LIMITS, ROWS, SWAP_REST, isPlunge, isReaction, isTop } from './balance';
import type { DuelClient, DuelEvents } from './client';
import { FoeSpells, RANK } from './foeSpells';
import { Herald } from './herald';
import { SEAL_FROM, topRest } from './judge';
import { Ledger } from './ledger';
import type { Gear, Triple } from './protocol';
import { Gestures, Puppet, poseOf } from './puppet';
import { Ring, type Tailor } from './ring';
import { other, type Seat } from './rules';
import { fullHealth, kitOf, type ArenaId } from './terms';

type Key = Parameters<ConstructorParameters<typeof Fight>[0]['input']['down']>[0];
/** Üstünde durulan arena; oda kuralı değişince yenisi yerine geçer. */
export interface Ground { readonly plan: ArenaPlan; move(id: ArenaId): void }
/** Uçuş soluğu yerde ve rüzgârda bu hızla geri gelir; kalkış için en az, sn. */
const AIR = { regain: 0.45, /** Rüzgâr sütununda. */ wind: 6, takeOff: 1.5 };
/** Sunucu mührü ve ikinci kademeyi kendi saatiyle sayar; erken basılıp geri çevrilmesin, sn. */
const POLITE = 0.35;
/** Kenarda bedeni içeri çeviren pay, m. */
const RIM = 0.05;
/** İki kişinin fırtınası üst üste binince göğü bundan çok karartmaz: rakip hep seçilir. */
const DARKEST = 0.55;
/** İzlerken görünmeyen kahramanın dövüşçülerden kameraya doğru payı, 0..1. */
const HAUNT = 0.45;
/** Sersemletmeyen vuruşun irkilme payı: `poise` bununla ölçülür. */
const FLINCH = { least: 0.15, most: HEAVY_BLOW - 0.05, per: 90 };
const STUN_STAGGER = 1;
/** Bulutun geri bıraktığı oyuncu ayağa kalkana dek savunmasızdır, sn. */
const GROGGY = 0.5;
const triple = (v: Vector3): Triple => [v.x, v.y, v.z];

export class Bout implements System {
  readonly id = 'duello';
  readonly vitals: Vitals;
  readonly fight: Fight;
  readonly foe: Puppet;
  readonly spells: FoeSpells;
  /** Maç izlerken iki oyuncunun sahnesi. */ ring: Ring | null = null;
  /** İzlenen ilk oyuncunun gövdesini kurar; çizmeyen uçta boş. */ tailor: Tailor | null = null;
  /** Ekranların dinlediği haberler; Bout kendi işini bitirince çağırır. */ hooks: DuelEvents = {};
  /** Kalan sersemlik ya da donma, sn. */ bound = 0;
  /** İkinci kademenin yeniden açılmasına kalan, sn: biri atılınca hepsi dinlenir, baş element daha kısa. */ readonly topLeft: Record<Element, number> = { fire: 0, frost: 0, wind: 0, storm: 0 };
  private readonly events: DuelEvents;
  private readonly leave: () => void;
  private readonly stop: () => void;
  private readonly ledger = new Ledger();
  private readonly gestures = new Gestures();
  private readonly herald: Herald;
  /** Son atışım ve inmesine dek kaçışla bozulabildiği an. */ private rising: { n: number; until: number } | null = null;
  private time = 0;
  private air = Infinity;
  private plungeAt = -Infinity;
  private sealAge = 0;
  private sealed = false;
  private evading = false;
  private kit: readonly Weapon[] = WEAPONS;
  /** Bitmiş maçtan hazırlığa dönüldü: ikisi de ayakta. */ private gathered = false;
  /** Durulan düzen: hazırlık mı, hangi koltuk, rakip var mı. */ private layout = -1;
  private readonly world: GameContext;

  constructor(private readonly game: Game, readonly player: Player, readonly client: DuelClient, private readonly place: Ground, private readonly clock: () => number) {
    const { ctx } = game; this.vitals = new Vitals(player); for (const w of WEAPONS) this.vitals.worn[w] = this.vitals.tiers[w] = RANK;
    game.fx.slowmo = () => undefined; player.call = () => undefined;
    const dive = player.plunge.start; player.plunge.start = (prey) => { if (this.time - this.plungeAt < LIMITS.plungeRest || !dive(prey)) return false; this.plungeAt = this.time; return true; };
    const lift = player.motion.carry.bind(player.motion); player.motion.carry = (to) => { const { sky } = place.plan.field, { x, z } = player.motion.pos; lift(sky ? to.copy(refuge(sky, x, z)) : to); this.bound = Math.max(this.bound, CARRY.seconds + GROGGY); };
    const world = this.world = Object.create(ctx, { terrain: { get: () => place.plan.surface } }) as GameContext;
    this.foe = new Puppet(ctx); this.foe.struck = (d) => this.claim(d); this.leave = ctx.combat.register(this.foe);
    this.spells = new FoeSpells(world, this.foe, player, client.own);
    this.herald = new Herald(world, (id, seed, point, dir, power) => this.send(id, seed, point, point, dir, power));
    this.fight = new Fight({ ctx: this.herald.ctx, input: this.limited(), player, vitals: this.vitals, allowed: () => true, kit: () => this.kit, swapRest: SWAP_REST, least: () => (client.terms.fly ? PLUNGE.from : LEAP_PLUNGE), mastery: (e) => this.mastery(e), tether: 1 });
    this.stop = ctx.events.on('spell:cast', ({ id, cast }) => this.report(id, cast));
    this.events = client.events = {
      room: () => { this.player.hp = client.hp; this.hooks.room?.(); }, peer: (r, seat) => { if (client.watching) { this.settle(); this.ring!.dress(seat ?? 1); } else this.outfit(r.gear, r.present); this.hooks.peer?.(r, seat); },
      match: (view, was) => { if (view.phase === 'count' && (was.phase !== 'count' || was.round !== view.round)) this.begin(was.phase === 'pause' && was.round === view.round); if (client.watching) this.ring?.health(view.hp); else if (!this.gathered) { this.foe.hp = client.foeHp; this.player.hp = client.hp; } this.hooks.match?.(view, was); },
      cast: (c, seat) => { if (client.watching) { this.ring?.cast(seat ?? 1, c); return; } client.seen(c.n, this.spells.begin(c, client.server - c.t)); this.hooks.cast?.(c); }, drop: (n, seat) => { if (client.watching) this.ring?.drop(seat ?? 1, n); else this.spells.drop(n); },
      struck: (m) => { if (client.watching) this.ring?.health(client.view.hp); else if (m.seat === client.seat) this.suffer(m); else this.foe.hp = m.hp; this.hooks.struck?.(m); },
      fell: (m) => { if (client.watching) this.ring?.health(client.view.hp); else (m.seat === client.seat ? player : this.foe).hp = m.hp; this.hooks.fell?.(m); }, dodged: (m) => this.hooks.dodged?.(m), deny: (n, mana) => { this.vitals.mana = Math.min(this.vitals.mana, mana); this.hooks.deny?.(n, mana); }, swap: (seat, weapon) => { if (client.watching) this.ring?.hold(seat, weapon); else if (seat === client.seat) this.wield(weapon); else this.arm(weapon); this.hooks.swap?.(seat, weapon); },
      terms: (terms) => { this.agree(); this.hooks.terms?.(terms); }, no: (why) => this.hooks.no?.(why), lost: () => this.hooks.lost?.(),
    };
  }
  /** Maça götürülen silahlar. */ get arms(): readonly Weapon[] { return this.kit; }
  get fighting(): boolean { return this.client.view.phase === 'fight'; }
  /** İki kahraman yan yana, hazırlıkta. */ get meeting(): boolean { return this.client.view.phase === 'lobby' || this.gathered; }
  /** Uçuş soluğu, 0..1. */ get breath(): number { const { breath } = this.place.plan.field; return Math.min(this.air, breath) / breath; }
  /** Oynanan arena. */ get plan(): ArenaPlan { return this.place.plan; }

  init(): void {}
  /** Oyuncu kurulduktan sonra: donanım ve başlangıç yeri. */
  enter(): void { this.agree(); this.wear(this.client.gear); const { rival } = this.client; this.settle(); if (rival) this.outfit(rival.gear, rival.present); }
  /** Seçilen silah ve kıyafet; el değiştirmek yalnız hazırlıkta olur. */
  wear(gear: Gear, quiet = true): void { this.kit = kitOf(gear, this.client.terms); this.player.carry(this.kit); this.wield(gear.weapon); void this.player.dress(gear.outfit, quiet); }
  private wield(weapon: Weapon): void { this.vitals.weapon = this.fight.combat.weapon = weapon; this.player.hold(weapon); }
  /** Rakibin elindeki: bedeni yarıktan çeker, büyüsü ondan dolar. */
  private arm(weapon: Weapon): void { this.spells.weapon = weapon; this.foe.hold(weapon); }
  /** Odanın kuralları iki bedene işler. */
  private agree(): void {
    const { client, client: { terms, gear, rival }, player, foe, place } = this; if (terms.arena !== place.plan.field.id) { place.move(terms.arena); if (this.layout >= 0) { this.layout = -1; this.settle(); } }
    const { motion } = player; motion.lungs.depth = WING.depth[motion.wing - 1]! * (place.plan.field.breath / FIELDS.halka.breath);
    player.maxHp = foe.maxHp = fullHealth(terms); player.motion.plungeLeast = terms.fly ? BODY_PLUNGE.least : LEAP_PLUNGE;
    if (!this.meeting) return; player.hp = foe.hp = player.maxHp; this.wear(gear); if (client.watching) { for (const s of [0, 1] as const) this.ring?.dress(s); return; } if (rival) this.outfit(rival.gear, rival.present);
  }
  /** Maç bitti, yenisinden önce donanım seçilecek. */
  gather(): void { this.gathered = this.client.view.phase === 'done'; }

  early(real: number): void {
    this.time += real; const { client, player, vitals, fight } = this; client.update(this.clock(), real); this.settle();
    this.bound = Math.max(0, this.bound - real); for (const e in this.topLeft) this.topLeft[e as Element] = Math.max(0, this.topLeft[e as Element] - real);
    const free = this.fighting && !client.watching && player.alive && this.bound === 0; player.held = !free;
    if (this.fighting) this.sealAge += real; vitals.grand = this.sealed ? 0 : Math.min(1, this.sealAge / (SEAL_FROM + POLITE));
    if (client.watching) { this.ring?.step(real, this.meeting); this.haunt(); }
    else { if (this.meeting) this.foe.rest(real); else this.foe.follow(client.track, client.server, real); }
    fight.early(real, free); if (!client.watching) { this.trade(); this.spells.update(real, this.foe.alive ? client.track.latest : null); }
    const { atmosphere } = this.game.ctx; atmosphere.darken = Math.min(DARKEST, atmosphere.darken);
    const { motion } = player, evading = motion.dashLeft > 0 || motion.rollLeft > 0; if (evading && !this.evading && this.fighting) client.dodge(motion.rollLeft > 0); this.evading = evading;
  }
  /** Görünmeyen kahramanım iki dövüşçüyle kamera arasında durur: gölge, ses ve büyülerin kameraya yakın sönüşü ona bakar. */
  private haunt(): void {
    const { ring, player: { motion } } = this, { position } = this.game.ctx.camera; if (!ring) return;
    motion.pos.addVectors(ring.first.position, ring.second.position).multiplyScalar(0.5); const { y } = motion.pos; motion.pos.lerp(position, HAUNT).setY(y); motion.vel.set(0, 0, 0);
  }
  /** Oyuncudan sonra: halka, tavan ve soluk. */
  keep(dt: number): void {
    const { motion } = this.player, { pos, vel, lungs } = motion, { radius, ceiling, breath, regain = AIR.regain } = this.place.plan.field, far = Math.hypot(pos.x, pos.z), edge = radius - RIM;
    if (far > edge) { const nx = pos.x / far, nz = pos.z / far, out = Math.max(0, vel.x * nx + vel.z * nz); pos.x = nx * edge; pos.z = nz * edge; vel.x -= nx * out; vel.z -= nz * out; }
    if (pos.y > ceiling) { pos.y = ceiling; vel.y = Math.min(0, vel.y); }
    const riding = motion.mode === 'ride'; this.air = Math.min(breath, riding && motion.draft === 0 ? Math.max(0, Math.min(breath, this.air) - dt) : this.air + dt * (riding ? AIR.wind : regain)); motion.canFly = this.client.terms.fly && (riding || this.air > AIR.takeOff);
    lungs.value = Math.min(lungs.value, this.breath); if (riding && this.air === 0 && !lungs.winded) lungs.bite(lungs.depth);
    this.gestures.watch(this.player.anim);
  }
  update(dt: number, time: number): void { this.foe.draw(dt, time); this.ring?.first.draw(dt, time); }
  /** Bu karenin son hâli karşıya gider. */
  tell(): void {
    const { client, player } = this; if (client.due && !client.watching) client.pose(poseOf(player, this.gestures, this.fight.combat.loading, LIMITS.hold + 1));
  }
  dispose(): void {
    if (this.client.events === this.events) this.client.events = {};
    this.stop(); this.leave(); this.foe.struck = null; this.hooks = {};
    this.ring?.dispose(); this.herald.dispose(); this.spells.clear(); this.fight.dispose(); this.foe.dispose();
  }

  // --- raunt ---

  private outfit(gear: Gear, present: boolean): void { const { client } = this; this.foe.dress(gear, kitOf(gear, client.terms), client.foeArmed); this.spells.weapon = client.foeArmed; this.settle(); this.foe.show(present); }
  /** Düzen değiştiyse iki beden yeni yerine geçer; rakip donanım değiştirirken kimse kımıldamaz. */
  private settle(): void {
    const { client, client: { rival, seat, watching }, meeting, player, foe } = this, layout = Number(watching && client.first !== null) * 16 + Number(watching) * 8 + Number(meeting) * 4 + seat * 2 + Number(rival !== null); if (layout === this.layout) return;
    const mine = player.body?.object; if (mine) mine.visible = !watching; if (watching) this.stalls(); else this.ring?.leave();
    if (meeting) { this.game.marks.restore('[]'); this.fight.reset(); this.spells.clear(); player.hp = foe.hp = player.maxHp; } if (!rival) foe.show(false); this.layout = layout; this.stand();
  }
  /** İzleme sahnesi önceden kurulur: maç açılırken soldaki dövüşçü geç belirmez. */
  prepare(): void { if (!this.ring) this.stalls().sew('cirak'); }
  private stalls(): Ring { return (this.ring ??= new Ring(this.game.ctx, this.world, this.foe, this.client, this.tailor)); }
  private stand(): void {
    if (this.client.watching) { this.ring?.stand(this.place.plan, this.meeting); return; }
    const { client, player, foe, meeting } = this, { field, surface } = this.place.plan, spot = (seat: Seat): Spot => (meeting ? field.meet(seat) : field.spawn(seat)), mine = spot(client.seat), his = spot(other(client.seat)); if (!this.fighting) player.spawn(mine.x, mine.z, mine.yaw);
    player.dyed = client.seat === 1; foe.view.dyed = client.seat === 0; // İkinci oyuncu iki ekranda da bordodur.
    if (client.rival) foe.place(his.x, surface.heightAt(his.x, his.z), his.z, his.yaw);
  }
  /** Her raunt temiz taşta başlar: önceki izler döşemenin aralığında parlak kalır. */
  private begin(resumed: boolean): void {
    const { player, vitals, client } = this; if (client.watching) { this.gathered = false; if (!resumed) this.game.marks.restore('[]'); this.agree(); this.stand(); return; }
    if (resumed) { this.fight.clear(); this.spells.clear(); this.ledger.clear(); this.herald.clear(); this.rising = null; this.bound = 0; this.wield(client.armed); this.arm(client.foeArmed); this.stand(); return; }
    this.game.marks.restore('[]'); this.gathered = false; this.fight.reset(); this.spells.clear(); this.ledger.clear(); this.herald.clear(); this.rising = null; player.hp = client.hp; vitals.mana = MANA.max;
    this.bound = this.sealAge = 0; this.sealed = false; this.air = Infinity; this.plungeAt = -Infinity; for (const e in this.topLeft) this.topLeft[e as Element] = 0; player.motion.lungs.reset(); this.agree(); this.wear(client.gear); this.arm(client.foeArmed); this.stand();
  }

  // --- atışlarım ---

  private limited(): { down(a: Key): boolean; pressed(a: Key): boolean; readonly look: { x: number; y: number } } {
    const { input } = this.game, long = (a: Key): boolean => { const { loading } = this.fight.combat; return loading?.key === a && loading.load.time >= LIMITS.hold; };
    return { down: (a) => input.down(a) && !long(a), pressed: (a) => { const on = input.pressed(a); if (on && a === 'dash') this.recant(); return on; }, look: input.look };
  }
  /** Yalnız kaçışla bozulabilen atışın hesabı sunucuda kapanır. */
  private recant(): void { const { rising } = this; this.rising = null; if (rising && this.time < rising.until) this.client.drop(rising.n); }
  /** Herkes aynı basamaktadır. Dolum başlarken dinlenen ikinci kademe mühürlü görünür; atarken mana düşmüştür, güç değişmez. */
  private mastery(e: Element): number { return this.fight.combat.mana >= this.vitals.mana && this.topLeft[e] > HOLD_LEAST[2] ? RANK - 1 : RANK; }
  /** Yeni silah, onunla atılandan önce bildirilir. */
  private trade(): void { const { weapon } = this.fight.combat; if (this.fighting && weapon !== this.client.armed) this.client.swap(weapon); }
  private report(id: string, cast: HuntCast): void {
    this.trade();
    const { element } = ROWS[id] ?? {}; if (element) this.herald.learn(element, cast.seed);
    if (isTop(id)) for (const e of ELEMENTS) this.topLeft[e] = topRest(this.client.gear, e) + POLITE; if (id in SEALS) this.sealed = true;
    const row = ROWS[id]!, n = this.send(id, cast.seed, cast.origin, cast.target, cast.dir, isPlunge(id) ? cast.power : element ? mightOf(RANK) : 1, cast.prey !== this.foe);
    this.rising = row.weapon === 'staff' ? null : { n, until: this.time + row.impactAt };
  }
  private send(id: string, seed: number, from: Vector3, to: Vector3, dir: Vector3, pw: number, free = false): number {
    const row = ROWS[id]!, hunt = row.weapon === 'staff' && row.element;
    const n = this.client.cast({ id, seed, o: triple(from), a: triple(to), d: triple(dir), pw, ...(hunt && { lag: this.client.track.lag, free }) });
    this.ledger.add(n, id, isReaction(id) || !isPlunge(id) ? pw : 1, this.time); return n;
  }
  private claim(d: Damage): void { this.herald.blow.copy(d.dir); const hit = this.fighting ? this.ledger.match(d, this.time) : null; if (hit) this.client.claim(hit.n, hit.share); }

  // --- yediğim vuruş ---

  private suffer(m: Parameters<NonNullable<DuelEvents['struck']>>[0]): void {
    const { player } = this, row = ROWS[m.id]; if (!row) return; const hard = m.control === 'stun' || m.control === 'freeze', { chill } = player;
    player.hp = Math.max(player.hp, m.hp + m.damage); player.immune = 0; const dir = new Vector3(m.dir[0], 0.15, m.dir[1]), point = player.position.clone().setY(player.position.y + player.height * 0.55);
    player.hit({ amount: m.damage, element: row.element, weapon: row.weapon, stagger: hard ? STUN_STAGGER : Math.min(FLINCH.most, Math.max(FLINCH.least, (m.damage * 3) / FLINCH.per)), source: 'enemy', point, dir });
    player.hp = m.hp; player.immune = 0; player.chill = m.control === 'chill' ? Math.max(chill, m.seconds) : chill; if (hard) this.bound = Math.max(this.bound, m.seconds);
  }
}

/** Halkanın bekçisi oyuncudan sonra yürür; `Bout` ise oyuncudan önce. */
export const fence = (bout: Bout): PhasedSystem => ({ id: 'duello-halka', init: () => bout.enter(), fixed: (dt) => bout.keep(dt), late: () => bout.tell() });
