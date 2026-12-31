/** Birlikte dövüşün oyun içi yüzü: hikâyenin kahramanı ve koruyucusu, odanın sözüyle. Bana gelen darbeyi bu ekran karara bağlar; koruyucunun canı odanındır. */
import { Vector3 } from 'three';
import type { HuntCast } from '../combat/act';
import { REACTIONS, WEAPONS, type ReactionId } from '../combat/balance';
import { reactionMight, mightOf } from '../combat/mastery';
import type { Combatant, Damage, GameContext, System } from '../contracts';
import type { Game } from '../core/game';
import type { PhasedSystem } from '../core/systems';
import { LIMITS, ROWS, isPlunge } from '../duel/balance';
import { RANK } from '../duel/foeSpells';
import { Herald } from '../duel/herald';
import { Gestures, poseOf } from '../duel/puppet';
import type { Triple } from '../duel/protocol';
import { Fight } from '../game/fight';
import { ARENA } from '../game/tuning';
import { Toll } from '../game/toll';
import { Vitals } from '../game/vitals';
import type { Player } from '../player';
import { PARTY, TOGETHER } from './balance';
import type { CoopClient, CoopEvents } from './client';
import { Keeper } from './keeper';
import type { Lair } from './lair';
import { Mates, type Tailor } from './mates';
import { Mirror } from './mirror';
import { SEATS, type Kind, type Seat } from './protocol';

/** Alanın kenarı ve tavanı, m; kenara yaklaşan yumuşakça geri itilir. */
const EDGE = { far: ARENA.radius * 1.6, soft: 8, push: 60, ceiling: 55 };
/** Oda saatini kare kare değil akarak izler: bu farktan sonra atlar, sn; yoksa bu hızla kapanır, 1/sn. */
const CLOCK = { skip: 0.12, pull: 4 };
/** Koruyucu çökmüşken soluklanılır: saniyede can. Hikâyeyle aynı. */
const RESPITE = 8;
const triple = (v: Vector3): Triple => [v.x, v.y, v.z];

export class Bout implements System {
  readonly id = 'birlikte';
  readonly vitals: Vitals;
  readonly fight: Fight;
  readonly mates: Mates;
  readonly keeper: Keeper;
  readonly mirror: Mirror;
  /** Koltuk sırasıyla kahramanlar. */ readonly crowd: (Combatant | undefined)[] = [];
  /** Ekranların dinlediği haberler; Bout kendi işini bitirince çağırır. */ hooks: CoopEvents = {};
  /** Kaldırılabilecek kadar yakındaki düşen. */ near: Seat | -1 = -1;
  private travelling = false;
  get loading(): boolean { return this.client.busy || this.travelling; }
  private readonly herald: Herald;
  private readonly gestures = new Gestures();
  private readonly toll = new Toll();
  private readonly offs: (() => void)[];
  private readonly way = new Vector3();
  private lifting: Seat | -1 = -1;
  private room = 0;
  /** Gerçek saat ve son atışımın kaçışla bozulabildiği an. */ private now = 0;
  private rising = 0;
  private last = 0;
  private met = false;
  /** Kahramanların dizildiği oda ve koltuğum. */ private code = '';
  private seat = -1;
  /** Gidilen koruyucu. */ private bound: Kind | null = null;

  constructor(private readonly game: Game, readonly player: Player, readonly client: CoopClient, readonly lair: Lair, private readonly clock: () => number, /** Odanın hakemi bu sekmede mi. */ private readonly hosting: () => boolean, tailor?: Tailor) {
    const { ctx } = game, struck = (d: Damage): void => this.report(d);
    this.vitals = new Vitals(player); for (const w of WEAPONS) this.vitals.worn[w] = this.vitals.tiers[w] = RANK;
    game.fx.slowmo = () => undefined; player.call = () => undefined;
    this.keeper = new Keeper(this.crowd, ctx.rng.fork('hedef'), clock, struck, () => lair.raise()); this.mirror = new Mirror(this.crowd, struck);
    this.mates = new Mates(ctx, client, this.crowd, player, tailor);
    this.herald = new Herald(ctx, (id, seed, point, dir, power) => this.send(id, seed, point, point, dir, power));
    this.fight = new Fight({ ctx: this.herald.ctx, input: game.input, player, vitals: this.vitals, allowed: () => true, mastery: () => RANK });
    this.offs = [
      ctx.events.on('spell:cast', ({ id, cast }) => this.shot(id, cast)),
      ctx.events.on('combat:hit', ({ target, damage }) => { if (target === player) this.vitals.stir(); else if (damage.source === 'player') { this.herald.blow.copy(damage.dir); this.vitals.dealt(this.toll.count(target, damage)); } }),
      ctx.events.on('combat:death', ({ target }) => { if (target === player) this.fall(); }),
    ];
    client.events = {
      room: () => { this.player.dyed = client.seat; this.hooks.room?.(); }, crew: () => { if (!client.busy) { this.mates.muster(); void this.travel(client.kind); } this.hooks.crew?.(); },
      match: (phase, was) => { if (!client.busy) { this.turn(phase, was); this.hooks.match?.(phase, was); } }, tally: () => this.hooks.tally?.(),
      cast: (seat, c) => { this.mates.at(seat).spells?.begin(c, client.server - c.t); this.hooks.cast?.(seat, c); }, drop: (seat, n) => this.mates.at(seat).spells?.drop(n),
      react: (m) => { if (m.seat === client.seat) this.answer(m.id, new Vector3(...m.p), new Vector3(...m.d)); this.hooks.react?.(m); },
      guard: (g) => this.mirror.hear(g, client.server), act: (a) => this.mirror.act(a), erupt: (e) => this.mirror.erupt(e),
      fell: (seat) => { this.mates.at(seat).spells?.clear(); this.hooks.fell?.(seat); }, rose: (seat, by) => { if (seat === client.seat) this.rise(); this.hooks.rose?.(seat, by); }, out: (seat) => this.hooks.out?.(seat),
      no: (why) => this.hooks.no?.(why), lost: () => this.hooks.lost?.(),
    };
  }
  /** Kahramanlar yan yana, hazırlıkta. */ get meeting(): boolean { return this.client.busy || this.client.phase === 'lobby'; }
  get fighting(): boolean { return !this.client.busy && this.client.phase === 'fight'; }
  /** Koruyucunun baktığı koltuk. */ get watched(): number { return !this.fighting ? -1 : this.hosting() ? this.keeper.heed.who : this.mirror.who; }

  get world(): GameContext { return this.game.ctx; }

  init(): void {}
  enter(): void { const { weapon, outfit } = this.client.gear; this.player.carry(WEAPONS); this.wield(weapon); void this.player.dress(outfit, true); }
  /** Seçilen silah ve kıyafet. */
  wear(quiet = false): void { const { weapon, outfit } = this.client.gear; this.wield(weapon); void this.player.dress(outfit, quiet); }
  private wield(weapon: (typeof WEAPONS)[number]): void { this.vitals.weapon = this.fight.combat.weapon = weapon; this.player.hold(weapon); }

  /** Yolculuğu perde örter; yeni yerin yapıları yerleşince söz biter. */
  moving: (go: () => void) => Promise<void> = (go) => { go(); return Promise.resolve(); };
  /** İlk yerleşim ve ısınma sırasında değişmiş olabilecek son oda. */
  arrange(fallback: Kind): Promise<void> {
    this.mates.muster();
    return this.journey(this.client.code ? this.client.kind : fallback);
  }
  /** Isınma sırasında duyulan son evreyi bir kez işle. */
  beginScene(): void {
    const { client } = this;
    client.building(false);
    if (client.phase === 'lobby') return;
    if (this.fighting) this.begin();
    this.turn(client.phase, 'lobby'); this.hooks.match?.(client.phase, 'lobby');
  }
  travel(kind: Kind): Promise<void> { return this.client.busy ? Promise.resolve() : this.journey(kind); }
  private async journey(kind: Kind): Promise<void> {
    const { lair, client } = this; if (this.bound === kind) return;
    this.bound = kind; this.travelling = true; client.departing();
    await this.moving(() => { this.mates.face(null); lair.go(kind); this.gather(); }); if (this.bound !== kind) return;
    const pack = await lair.call(); if (!pack || this.bound !== kind) return;
    this.travelling = false; this.mates.face(pack.foe); this.gather();
    // Sürmekte olan dövüşe gelen konuk izleyerek katılır.
    if (!client.busy && !this.hosting() && client.playing) this.mirror.own(lair.raise());
    client.loaded(kind);
  }
  /** Herkes yayda, kameraya dönük. */
  private gather(): void { this.stand(true); this.player.hp = this.player.maxHp; }
  private stand(meet: boolean): void {
    const { client, lair, player, game: { ctx: { terrain, solids } } } = this; if (!lair.kind) return;
    for (const s of SEATS) { const { x, z, yaw } = lair.stand(s, meet); if (s === client.seat) player.spawn(x, z, yaw); else { const { puppet } = this.mates.at(s), here = client.crew[s] != null, y = terrain.heightAt(x, z); puppet.place(x, Math.max(y, solids.topAt(x, z, y)), z, yaw); puppet.show(here); } }
  }

  private turn(phase: CoopClient['phase'], was: CoopClient['phase']): void {
    const { events } = this.game.ctx, { kind } = this.client;
    if (phase === 'count') this.begin();
    if (phase === 'fight') { if (this.lair.pack && this.hosting()) this.lair.pack.model.started = false; this.met = true; events.emit('guardian:start', { kind }); }
    if (was === 'fight') this.finish(kind, phase === 'won');
    if (phase === 'lobby') this.settle();
  }
  private finish(kind: Kind, won: boolean): void { this.met = false; this.game.ctx.events.emit('guardian:end', { kind, won }); this.fight.clear(); this.lifting = -1; }
  /** Hazırlığın düzeni: koruyucu yatar, herkes yerine geçer. */
  private settle(): void {
    const { client, lair } = this; this.code = client.code; this.seat = client.seat; if (!lair.kind) return;
    if (this.met) this.finish(lair.kind, false); this.reset(); lair.rest(); this.gather();
  }
  /** Sayım: herkes koruyucuya döner, o da uyanır. */
  private begin(): void {
    const { lair, player } = this; this.reset(); player.hp = player.maxHp; this.stand(false); this.wear(true);
    if (!this.hosting() && lair.pack) this.mirror.own(lair.raise());
  }
  private reset(): void { this.game.marks.restore('[]'); this.fight.reset(); this.herald.clear(); this.mates.clear(); this.vitals.revive(); this.vitals.grand = 0; this.lifting = this.near = -1; this.player.motion.lungs.reset(); }

  early(real: number): void {
    const { client, player, fight } = this; client.update(this.clock(), real); if (this.meeting && (client.code !== this.code || client.seat !== this.seat)) this.settle();
    const free = client.phase !== 'count' && !this.meeting && player.alive && client.stand === 'up'; player.held = !free;
    if (!this.fighting) player.immune = Math.max(player.immune, 0.2);
    this.now += real; if (this.now < this.rising && this.game.input.pressed('dash')) { this.rising = 0; client.drop(this.last); }
    this.lift(free && this.fighting); fight.early(real, free && this.fighting && this.lifting === -1); this.mates.early(real, this.meeting);
  }
  fixed(dt: number, time: number): void {
    const { lair: { pack }, client, player, vitals } = this, gap = client.server - this.room - dt; this.room += dt + (Math.abs(gap) > CLOCK.skip ? gap : gap * CLOCK.pull * dt);
    if (this.fighting && client.stand !== 'up') player.hp = 0; else vitals.step(dt); if (!pack) return;
    const host = this.hosting(); if (!host && !this.meeting) this.mirror.step(dt, this.room);
    pack.foe.step(dt, time, this.fighting); if (host && !this.meeting && client.phase !== 'count') this.keeper.watch(dt); // yatışması da bir hamledir
    if (this.fighting && pack.foe.alive) player.rig.focus(pack.foe); if (this.fighting && player.alive && pack.foe.faltering) player.hp = Math.min(player.maxHp, player.hp + RESPITE * dt);
  }
  /** Oyuncudan sonra: alanın kenarı ve tavanı. */
  keep(dt: number): void {
    const { motion } = this.player, { pos, vel } = motion, { home, kind } = this.lair; this.gestures.watch(this.player.anim); if (!kind) return;
    const dx = pos.x - home.x, dz = pos.z - home.z, far = Math.hypot(dx, dz), over = far - EDGE.far, top = home.y + EDGE.ceiling;
    if (over > -EDGE.soft) { const nx = dx / far, nz = dz / far, k = Math.min(1, 1 + over / EDGE.soft), out = Math.max(0, vel.x * nx + vel.z * nz), cut = Math.min(out, out * k + EDGE.push * k * dt); vel.x -= nx * cut; vel.z -= nz * cut; if (over > 0) { pos.x = home.x + nx * EDGE.far; pos.z = home.z + nz * EDGE.far; } }
    if (pos.y > top) { pos.y = top; vel.y = Math.min(0, vel.y); }
  }
  update(dt: number, time: number): void { this.mates.draw(dt, time); }
  /** Bu karenin son hâli ötekilere gider. */
  tell(): void { const { client, player } = this; if (client.due) client.pose({ ...poseOf(player, this.gestures, this.fight.combat.loading, LIMITS.hold + 1), hp: Math.max(0, player.hp / player.maxHp), w: WEAPONS.indexOf(this.vitals.weapon) }); }
  dispose(): void { for (const off of this.offs) off(); this.herald.dispose(); this.fight.dispose(); this.mates.dispose(); this.lair.leave(); }

  // --- düşme ve kaldırma ---

  private fall(): void {
    this.fight.clear(); const { motion } = this.player; if (motion.mode === 'ride') motion.dismount(); this.game.ctx.cameraFx.desaturate(0.6, 1.2);
    if (this.met) this.client.fell();
  }
  private rise(): void { const { player } = this; player.hp = player.maxHp * PARTY.risen; player.immune = PARTY.safe; player.anim.reset(); }
  /** En yakın düşen; yanında basılı tutulunca kaldırılır. */
  private lift(free: boolean): void {
    const { client, player, way } = this; let near: Seat | -1 = -1, best: number = PARTY.reach;
    if (free) for (const s of SEATS) { if (s === client.seat || client.stands[s]?.s !== 'down') continue; const gap = way.subVectors(this.mates.at(s).puppet.position, player.position).length(); if (gap < best) { best = gap; near = s; } }
    this.near = near; const want = near !== -1 && this.game.input.down('interact') ? near : -1; if (want === this.lifting) return;
    this.lifting = want; client.lift(want);
  }

  // --- atışlarım ---

  private report(d: Damage): void { if (this.fighting) this.client.hurt({ a: d.amount, e: d.element, w: d.weapon, s: d.stagger, p: triple(d.point), d: triple(d.dir) }); }
  /** Ortak tepkimeyi tamamlayan atar; ötekiler onu bir atış olarak görür. */
  private answer(id: ReactionId, point: Vector3, dir: Vector3): void { const power = TOGETHER.power * reactionMight(RANK, RANK); this.herald.foresee(id, point, dir, power); this.fight.combat.react(id, point, dir, power); }
  private shot(id: string, cast: HuntCast): void {
    const row = ROWS[id]; if (!row || !this.fighting) return; if (row.element) this.herald.learn(row.element, cast.seed);
    this.send(id, cast.seed, cast.origin, cast.target, cast.dir, isPlunge(id) ? cast.power : row.element ? mightOf(RANK) : 1, !cast.prey);
    this.rising = row.weapon === 'staff' ? 0 : this.now + row.impactAt;
  }
  private send(id: string, seed: number, from: Vector3, to: Vector3, dir: Vector3, pw: number, free = false): void {
    const row = ROWS[id]!, hunt = row.weapon === 'staff' && row.element && !(id in REACTIONS); if (this.fighting) this.last = this.client.cast({ id, seed, o: triple(from), a: triple(to), d: triple(dir), pw, ...(hunt && { lag: 0, free }) });
  }
}

/** Kenarın bekçisi oyuncudan sonra yürür; `Bout` ise oyuncudan önce. */
export const fence = (bout: Bout): PhasedSystem => ({ id: 'birlikte-kenar', init: () => bout.enter(), fixed: (dt) => bout.keep(dt), late: () => bout.tell() });
