/**
 * Oyun akışı: hikâye, savaş, kişiler, karşılaşmalar ve kayıt burada birleşir. Görsel parçalar `FlowParts` ile takılır;
 * takılmayanın yerinde sade bir yer tutucu durur.
 */
import { Vector3 } from 'three';
import { MANA, WEAPONS } from '../combat/balance';
import type { GameContext, RegionId } from '../contracts';
import type { PhasedSystem } from '../core/systems';
import type { Save } from '../core/save';
import { SEAL_DIRECTION } from '../core/seal';
import type { Player, PlayerHost } from '../player';
import { LOCKED, type Lock } from '../story/locks';
import { initialState, lastWord, objective } from '../story/machine';
import { migrated } from '../story/migrate';
import type { Gift, GearTier } from '../story/rewards';
import type { StoryState } from '../story/types';
import { Bells } from './bells';
import { Chase } from './chase';
import { Cove, type CoveParts } from './cove';
import { Encounters } from './encounters';
import { Fight, type FightHost } from './fight';
import type { Spawner } from './foe';
import { FoeWatch, STAGES } from './foes';
import { Spoils } from './spoils';
import { powerOf } from './wild';
import { Award } from './award';
import { Gaze } from './gaze';
import { Gear, lookOf, mighty, type GearView, type Look } from './gear';
import { Aim } from './goal';
import { Lamp } from './lamp';
import { withHush } from './hush';
import { SetPieces, type SetPieceMaker } from './setpieces';
import { Traces, type TraceMaker } from './traces';
import { Journey, sealOf, type Need, type Talk } from './journey';
import { LESSONS, Lessons } from './lessons';
import { Craft } from './mastery';
import { Nudge } from './nudge';
import { People, type NpcBodyMaker } from './people';
import { arrival } from '../world/layout/arrival';
import { anchorsOf, flatDistance, realPlaces, safePlaces, standOn, type Place, type Places } from './places';
import { finaleOf, HAVENS, LAND, pack, relocated, unpack, type PlayerSave, type StorySave } from './record';
import { Draw, Match, Tear, type Scene, type Holder } from './scenes';
import { Signs } from './signs';
import { ELEMENTS, manaOf, spellKey } from './spellbook';
import { standInBody } from './standin/people';
import { standInProp } from './standin/props';
import { Strides } from './strides';
import { Focus } from './focus';
import { Toll } from './toll';
import { ICE_FISH, Thaw } from './thaw';
import { Things, PROMPTS, type PropMaker, type Spot } from './things';
import { CHAT, DOWN, SCENE } from './tuning';
import { Vitals } from './vitals';
import { createView, type GameView, type GuardianView, type Settings } from './view';

export type { NpcBody, NpcBodyMaker, NpcView } from './people';
export type { Foe, Spawner, SpawnOrder } from './foe';
export type { Place, Places } from './places';
export type { Prop, PropMaker, Spot } from './things';
export { createView, type GameView } from './view';

export interface FlowParts {
  /** `world/layout`. */ places?: Places;
  /** `creatures`. */ spawner?: Spawner;
  /** Kişi modelleri. */ body?: NpcBodyMaker;
  /** Eşya ve keşif modelleri. */ prop?: PropMaker;
  /** Camsırt, Suskun ve fenerin ışığı. */ cove?: CoveParts;
  /** Sehra'nın altın silueti. */ trace?: TraceMaker;
  /** Oda'nın masası ve kraterdeki çiçekler. */ pieces?: Partial<Record<'tea' | 'bloom', SetPieceMaker>>;
  /** Arayüzün modeli; verilmezse `createView()`. */ view?: GameView & GearView;
}
export interface FlowGame {
  readonly input: PlayerHost['input'] & FightHost['input'] & { pressed(a: 'interact'): boolean; down(a: 'interact'): boolean };
  readonly save: Save; readonly marks: { serialize(): string; restore(s: string): void };
  /** Dünya zamanı buradan yavaşlar. */ readonly fx?: { focus: number };
}

/** Bakışla oynanan sahneler: oyuncu durur ama başını çevirir. */
const GAZED: ReadonlySet<Scene['kind']> = new Set<Scene['kind']>(['match', 'lamp']);
const LOAD_POLL = 30, LOOK_EVERY = 0.25, SAVE_EVERY = 10, PEN_SPEED = 0.7;

export class GameFlow implements PhasedSystem {
  readonly id = 'oyun';
  readonly view: GameView & GearView;
  readonly vitals: Vitals;
  places!: Places;
  journey!: Journey;
  people!: People; encounters!: Encounters;
  things!: Things; bells!: Bells; cove!: Cove; chase!: Chase; thaw!: Thaw;
  fight!: Fight; focus!: Focus; lessons!: Lessons; craft!: Craft; strides!: Strides;
  scene: Scene | null = null;
  /** Gök mührünün doluluğu 0..1; gökyüzünü çizen bunu okur. */ seal = 1;
  /** Açılış ekranı ve duraklatma: dünya yaşar, oyuncu beklemededir. */ idle = false;
  /** Film sırada: söz ve ödül o bitene dek bekler. */ curtain = false;
  /** Ekrandaki söz. */ get talk(): Talk | null { return this.curtain ? null : this.journey.talk; }

  private ctx!: GameContext;
  private readonly stops: (() => void)[] = [];
  private seconds = 0; private downFor = 0;
  private due = 0; private sinceSave = 0; private seen = -1;
  private region: RegionId | null = null;
  /** E ile kapanan konuşma aynı basışla yeniden açılmasın. */ private quiet = false;
  private line: { x: number; y: number }[] = [];
  private endedAt: string | null = null;
  /** Nedeni söylenmiş kilitler. */ private hinted: Lock[] = [];
  /** Açılış ekranı: kayda dokunulmaz. */ private resting = false;
  private readonly pen = { x: 0, y: 0, down: false };
  private aim!: Aim;
  private nudge!: Nudge;
  private signs!: Signs;
  traces!: Traces; pieces!: SetPieces;
  private gaze!: Gaze;
  private gear!: Gear;
  private foes!: FoeWatch;
  private readonly toll = new Toll();
  private spoils!: Spoils;
  private readonly boss: GuardianView = { name: { tr: '', en: '' }, hp: 1, x: 0, z: 0 };

  constructor(private readonly game: FlowGame, readonly player: Player, private readonly parts: FlowParts = {}) {
    this.view = parts.view ?? createView();
    this.vitals = new Vitals(player);
  }

  init(ctx: GameContext): void {
    this.ctx = ctx;
    const { player, parts } = this, places = (this.places = parts.places ?? realPlaces), journey = (this.journey = new Journey(ctx.events));
    this.people = new People({ ctx, places, journey, body: parts.body ?? standInBody });
    this.thaw = new Thaw(ctx, places, journey);
    this.encounters = new Encounters({ ctx, places, journey, player, thaw: this.thaw, spawner: mighty(withHush(parts.spawner, parts.cove?.hush), this.vitals), fighting: () => this.vitals.fighting, whereIs: (need) => this.whereIs(need), power: (region) => powerOf(region, this.craft.mastery.wins, WEAPONS.reduce((n, w) => n + this.vitals.tiers[w], 0) / WEAPONS.length) });
    this.things = new Things({ ctx, places, journey, people: this.people, player, prop: parts.prop ?? standInProp, bells: (this.bells = new Bells(ctx, journey, () => this.encounters.guardian?.foe.kind === 'cliff-crane')).spots });
    this.cove = new Cove({ ctx, journey, parts: parts.cove ?? {}, left: () => this.things.left });
    this.chase = new Chase(ctx, player);
    this.craft = new Craft({ ctx, player, vitals: this.vitals, view: this.view });
    this.strides = new Strides({ ctx, player, view: this.view, say: (line) => journey.reply('hero', line), fighting: () => this.encounters.guardian !== null, busy: () => !!this.view.mastery?.rise });
    this.fight = new Fight({ ctx, input: this.game.input, player, vitals: this.vitals, allowed: (key) => this.allowed(key), mastery: (e) => this.craft.rank(e) });
    this.focus = new Focus({ fx: this.game.fx, on: () => this.view.settings.slowHold !== false });
    this.aim = new Aim({ journey, player, whereIs: (need) => this.whereIs(need), ground: (x, z) => this.terrainAt(x, z) });
    this.nudge = new Nudge({ journey, whereIs: (need) => this.whereIs(need), progress: ({ have }) => have + this.bells.done + this.chase.hops + this.thaw.opened, quiet: ({ when }) => when.on === 'defeat' && this.encounters.nearest(when.target) !== null });
    this.lessons = new Lessons({ ctx, input: this.game.input, player, vitals: this.vitals, journey, whereIs: (need) => this.whereIs(need), holds: () => this.craft.holds });
    this.traces = new Traces({ ctx, places, player, journey, make: parts.trace, armed: () => this.vitals.weapon === 'staff' });
    this.pieces = new SetPieces({ ctx, places, journey, make: parts.pieces });
    this.gaze = new Gaze({ input: this.game.input, player, journey, people: this.people, vitals: this.vitals, whoIs: (id) => this.whoIs(id) });
    this.gear = new Gear({ ctx, player, vitals: this.vitals, journey, view: this.view });
    this.foes = new FoeWatch(ctx, this.view);
    this.spoils = new Spoils({ ctx, player, vitals: this.vitals });
    this.signs = new Signs({ ctx, journey, people: this.people, encounters: this.encounters, bells: this.bells, things: this.things, thaw: this.thaw, shows: (step) => this.nudge.shows(step) });
    this.stops.push(
      ctx.events.on('combat:hit', ({ target, damage }) => {
        if (target === player) { this.vitals.stir(); return; }
        if (damage.source !== 'player') return;
        this.vitals.dealt(this.toll.count(target, damage));
      }),
      ctx.events.on('combat:death', ({ target }) => { if (target === player) this.fall(); }),
      ctx.events.on('story:flag', ({ flag }) => {
        // Usta asası ele geçer: uçuş açılır, silah değiştirme başlar.
        if (flag === 'unlock.flight') { this.vitals.weapon = 'staff'; this.equip(); }
      }),
    );
  }

  /** Kayıttaki yer. */ get savedPlace(): { x: number; z: number } | null { return this.kept(); }
  /** Harita kayıttan sonra değiştiyse yer yeni karşılığına, oradan da ayak basılır en yakın toprağa alınır. */
  private kept(): PlayerSave | null {
    const at = this.game.save.read<PlayerSave>('oyuncu'), { terrain, solids } = this.ctx; if (!at) return null;
    return arrival(terrain, solids, relocated(at), [this.places.start, ...HAVENS]);
  }
  get finished(): boolean { return this.journey.has('sky.complete'); }
  get hasSave(): boolean { return this.game.save.read('hikaye') !== null; }
  /** Açılış ekranının arkası: kahraman başlangıç yerinde bekler, kayıt olduğu gibi kalır. */
  rest(): void {
    const { start } = this.places;
    this.reset();
    this.resting = true;
    Object.assign(this.view.settings, this.game.save.read<Settings>('ayarlar'));
    this.player.spawn(start.x, start.z, 0);
    this.region = null;
    this.greeted = this.settle(this.look);
  }
  /** Açılış ekranındaki kahraman giyindi. */ greeted: Promise<unknown> = Promise.resolve();
  /** Kayıttaki kahramanın görünüşü: ilk kareden önce bununla kurulur. */
  get look(): Look { const { save } = this.game; return lookOf(migrated({ ...initialState(), ...save.read<StorySave>('hikaye')?.story }), save.read<PlayerSave>('oyuncu')?.vitals?.gear ?? null); }
  /** Yeni oyun ya da kayıttan devam. Oyuncu kaydı sahneye girdikten sonra çağrılır. */
  begin(fresh = false): void {
    const { save, marks } = this.game, { player, journey } = this;
    const fromTitle = this.resting;
    this.reset();
    const kept = save.read<Settings>('ayarlar');
    if (fresh) save.clear();
    const told = save.read<StorySave>('hikaye'), seen = save.read<PlayerSave>('oyuncu')?.land === LAND, start = this.places.start;
    Object.assign(this.view.settings, kept);
    if (told) {
      journey.restore(told.story);
      this.things.restore(told.taken, told.views);
      this.seconds = told.seconds; this.line = told.line; this.endedAt = told.endedAt; this.fight.used = told.used; this.hinted = told.hinted ?? [];
      this.traces.restore(told.traces); this.lessons.restore(told.learnt ?? (told.flown ? LESSONS : [])); this.craft.restore(told.mastery, journey.state); this.strides.restore(told.strides, journey.state); this.encounters.returns.restore(told.again);
      const trail = save.read<string>('izler'), map = save.read<string>('harita');
      if (trail && seen) marks.restore(trail);
      if (map && seen) unpack(map, this.view.visited);
    }
    // Kuru yatakta bırakılan oyuncu orada kalkar: yeri, deniz çekildikten sonra yoklanır.
    this.cove.settle();
    const at = this.kept();
    if (told && at) { player.spawn(at.x, at.z, at.yaw); this.vitals.restore(at.vitals); }
    else player.spawn(start.x, start.z, start.yaw ?? 0, undefined, fromTitle);
    this.region = journey.state.region;
    void this.settle();
  }
  private settle(look?: Look): Promise<unknown> { this.seal = sealOf(this.journey.state); this.equip(); const dressed = this.gear.settle(look); this.publish(); return dressed; }
  store(): void {
    if (this.resting) return;
    const { save, marks } = this.game, { pos, yaw } = this.player.motion;
    save.write('hikaye', { story: this.journey.state, taken: this.things.taken, views: this.things.views, seconds: this.seconds, used: this.fight.used, line: this.line, endedAt: this.endedAt, learnt: this.lessons.known, traces: this.traces.seen, hinted: this.hinted, mastery: this.craft.save(), strides: this.strides.save(), again: this.encounters.returns.save() } satisfies StorySave);
    save.write('oyuncu', { x: pos.x, z: pos.z, yaw, vitals: this.vitals.save(), land: LAND } satisfies PlayerSave);
    save.write('izler', marks.serialize());
    save.write('ayarlar', this.view.settings);
    if (this.view.visited.length) save.write('harita', pack(this.view.visited));
    save.flush();
    this.sinceSave = 0;
  }

  /** Arayüz konuşmayı bitirdi; seçimliyse seçilenin kimliğiyle. */
  talkDone(talk: Talk, option?: string): void {
    this.journey.next(talk, option);
    this.quiet = !talk.murmur;
    this.view.talk = this.talk;
  }
  /** Son çizgide kalem: ekranda -1..1. Fare, parmak ya da robot sürer. */
  movePen(x: number, y: number, down: boolean): void { this.pen.x = x; this.pen.y = y; this.pen.down = down; }
  /** Çantadan seçilen kademeyi ya da giysiyi kuşandırır; dünya dururken de çalışır. Tören sürerken ya da parça kazanılmamışken false. */
  wear(gift: Gift, tier: GearTier): boolean {
    if (this.scene?.kind === 'award' || !this.gear.equip(gift, tier)) return false;
    this.fight.early(0, false);
    this.publish();
    return true;
  }
  readonly sealDirection = SEAL_DIRECTION;
  terrainAt(x: number, z: number): number { return this.ctx.terrain.heightAt(x, z); }
  get drawing(): boolean { return this.scene?.kind === 'draw'; }
  /** Yakındaki kişilerin ve düşmanların modelleri gelince biter. */
  async arrived(): Promise<void> {
    while (this.people.loading || this.cove.loading || this.encounters.foes.some((f) => f.loading)) await new Promise((next) => { setTimeout(next, LOAD_POLL); });
  }
  get fallen(): boolean { return this.downFor > 0; }

  early(realDt: number): void {
    const { input } = this.game, { player, scene } = this, waits = this.idle || this.journey.blocking || this.fallen || (scene !== null && !GAZED.has(scene.kind));
    player.held = waits;
    // Konuşurken ve sahnede vurulmaz.
    if (waits) player.immune = Math.max(player.immune, 0.2);
    this.fight.early(realDt, !waits && !scene); this.focus.update(realDt, this.fight.combat.loading, this.vitals.weapon); this.gear.early(realDt); this.craft.early(realDt); this.strides.early(realDt, this.free);
    if (scene instanceof Award && !this.idle && (input.pressed('interact') || input.pressed('attack'))) scene.skip();
    if (scene && GAZED.has(scene.kind)) player.pace = 0;
    if (scene?.kind === 'match' && input.pressed('interact')) { this.closeScene(); return; }
    if (this.quiet && !input.down('interact')) this.quiet = false;
    if (waits || scene) return;
    const lock = this.locked();
    if (lock && !this.hinted.includes(lock)) { this.hinted.push(lock); this.journey.reply('hero', LOCKED[lock]); }
    if (!this.quiet && input.pressed('interact')) { this.encounters.returns.hurry(); this.touch(); }
  }

  fixed(dt: number, time: number): void {
    if (this.player.motion.mode !== 'ride') this.people.keepApart(this.player.motion.pos, this.player.motion.vel);
    this.vitals.step(dt); if (this.player.mount.riding) this.vitals.ride(dt);
    this.encounters.step(dt, time, this.free, !this.idle);
    this.strides.fixed(dt, this.free);
  }
  /** Oyun oyuncunun elinde: açılış, konuşma, sahne ya da düşme yok. */
  private get free(): boolean { return !this.idle && !this.journey.blocking && !this.scene && !this.fallen && !this.curtain; }

  update(dt: number, time: number): void {
    const { player, journey, ctx } = this;
    // Afişteki süre son çizgide durur.
    if (!this.idle && !this.endedAt) this.seconds += dt;
    this.recover(dt);
    this.partWays();
    this.people.speaker = this.talk?.lines.find((l) => l.who !== 'hero')?.who ?? null;
    this.people.update(dt, time, player.position);
    this.gaze.update(dt, this.scene !== null);
    this.bells.update(dt); this.spoils.update(dt);
    this.pieces.update(dt, time, player.position);
    this.traces.update(dt, this.free && !this.vitals.fighting);
    this.chase.update(dt, this.loose); this.thaw.update(dt);
    this.things.update(time, this.free, this.encounters.guardian !== null);
    this.cove.update(dt, time, player.motion.pos);
    this.play(dt);
    if ((this.due -= dt) <= 0) {
      this.due = LOOK_EVERY;
      const here = this.places.regionAt(player.position.x, player.position.z);
      if (here && here !== this.region && !this.idle) { this.region = here; ctx.events.emit('region:enter', { region: here }); }
      this.view.goalAt = this.aim.update();
    }
    this.signs.update(time, player.position, this.free, this.vitals.fighting);
    this.lessons.update(dt, this.free); this.nudge.update(dt, this.free && !(this.vitals.fighting && this.encounters.foes.length), player.position);
    this.foes.update(dt, player.position, this.fight.lock.foe);
    const changed = this.seen !== journey.version;
    this.publish();
    if (changed || (this.sinceSave += dt) > SAVE_EVERY) this.store();
  }

  dispose(): void {
    for (const stop of this.stops) stop();
    this.scene?.dispose(); this.gear.dispose(); this.craft.dispose(); this.strides.dispose(); this.signs.dispose(); this.foes.dispose(); this.lessons.dispose();
    this.fight.dispose(); this.spoils.dispose(); this.encounters.dispose(); this.things.dispose(); this.chase.dispose(); this.thaw.dispose(); this.bells.dispose(); this.cove.dispose(); this.pieces.dispose(); this.traces.dispose(); this.people.dispose(); this.journey.dispose();
  }

  /** Adımın geçtiği yer; hedef oku ve robot aynı yeri izler. */
  whereIs({ quest, when }: Need): { x: number; z: number; y?: number } | null {
    const { places } = this, near = (list: { position: Vector3 }[]): Vector3 | null => list.reduce<Vector3 | null>((a, b) => (!a || b.position.distanceTo(this.player.position) < a.distanceTo(this.player.position) ? b.position : a), null);
    if (when.on === 'region') return places.regions.find((r) => r.id === when.region) ?? null;
    if (when.on === 'talk') return this.whoIs(when.npc);
    if (when.on === 'collect') return near(this.things.left.filter((s) => s.id === when.item) as { position: Vector3 }[]);
    if (when.on === 'defeat') return this.encounters.nearest(when.target)?.position ?? (when.target === ICE_FISH ? this.thaw.target(this.player.position) : null) ?? anchorsOf(places, quest.region, when.target)[0]?.place ?? null;
    if (when.flag === 'sky.torn') return this.whoIs('oda');
    if (when.flag === 'sentinel.wrists') return this.encounters.nearest('stone-sentinel')?.position ?? places.anchor(quest.region, 'stone-sentinel') ?? null;
    if (when.flag === 'tide.returned') return this.lampAt();
    if (when.flag === 'windteeth.chimed' && this.nudge.shows(when.flag)) return this.bells.next.position;
    if (when.flag === 'windteeth.risen') return this.bells.top;
    return places.anchor(quest.region, when.flag === 'drawing.matched' ? 'sky' : when.flag === 'windteeth.chimed' ? 'cliff-crane' : 'dragon-side') ?? null;
  }

  /** Kaçan sayfa: üçünden sona kalan. */
  private get loose(): Spot | null { return this.things.left.find((s) => s.loose && !this.things.taken.includes(s.key)) ?? null; }
  private lampAt(): Vector3 | null { const at = this.places.anchor('mirrorcove', 'lamp'); return at ? standOn(this.ctx, at, new Vector3()) : null; }

  // ── Kilitler ve etkileşim ───────────────────────────────────────────────────────────────────────────────

  private allowed(key: string): boolean {
    return this.journey.has(key === 'swap' ? 'unlock.flight' : key === spellKey('staff', 'storm') ? 'unlock.judgement' : 'unlock.spells');
  }
  /** Bu karede uzanılan ama hikâyenin daha vermediği güç. */
  private locked(): Lock | null {
    const { input } = this.game, { motion } = this.player;
    if (!motion.canFly && !motion.grounded && input.pressed('jump')) return 'flight';
    const cast = ELEMENTS.find((e) => input.pressed(e) && !this.allowed(spellKey(this.vitals.weapon, e)));
    return !cast ? null : this.journey.has('unlock.spells') ? 'judgement' : 'spells';
  }
  private equip(): void {
    const flies = this.journey.has('unlock.flight');
    this.player.motion.canFly = flies;
    if (!flies) this.vitals.weapon = 'sword';
    this.player.carry(flies ? ['sword', 'staff', 'bow'] : ['sword']);
    this.player.hold(this.vitals.weapon);
  }
  private whoIs(id: string): Vector3 | null { const p = this.people.find(id); return p?.present ? p.view.position : null; }
  /** Yanından ayrılınan kişinin sözü yarım kalır. */
  private partWays(): void {
    const { talk } = this.journey, at = talk?.near && this.whoIs(talk.near);
    if (talk?.near && (!at || flatDistance(at, this.player.position) > CHAT.leave)) this.journey.next(talk);
  }
  private touch(): void {
    if (this.things.focus?.kind === 'talk' && this.journey.heard(this.things.focus.id)) return;
    const spot = this.things.use();
    if (spot?.kind === 'talk') { this.player.mount.alight(); this.gaze.glance(); }
    if (spot?.kind === 'match') this.open(new Match({ ctx: this.ctx, player: this.player, seal: this.sealDirection }));
    else if (spot?.kind === 'ring') this.bells.ring(spot);
    else if (spot?.kind === 'view' && spot.look) {
      const { position, rig } = this.player;
      rig.turnTo(Math.atan2(position.x - spot.look[0], position.z - spot.look[1]), 0, Infinity, 1);
    }
  }

  // ── Sahneler ────────────────────────────────────────────────────────────────────────────────────────────

  private open(scene: Scene): void {
    this.scene = scene;
    this.fight.clear(); this.player.mount.alight();
    this.pen.down = false;
    if (scene.kind === 'award' || scene.kind === 'lamp') return;
    // Yandaki kişi göğü kapatmasın: kamera öbür omuzdan bakar.
    const { position, rig } = this.player, beside = this.people.closest(position), { x, z } = this.sealDirection;
    rig.side = beside && (beside.x - position.x) * -z + (beside.z - position.z) * x > 0 ? -1 : 1;
  }
  /** Son çizgide çemberi Oda tutar. */
  private readonly holder: Holder = {
    stand: (at, yaw) => this.people.hold('oda', at, yaw),
    hands: (out) => { const body = this.people.find('oda')?.body; body?.hands?.(out); return !!body?.hands; },
    release: () => this.people.release('oda'),
  };
  /** Yırtılmadan önce çemberin bir yayı yamalıdır. */ get patched(): boolean { return !this.journey.has('sky.torn'); }
  private closeScene(): void { this.scene?.dispose(); this.scene = null; this.quiet = true; }

  private play(dt: number): void {
    const { journey, player, ctx } = this, host = { ctx, player, seal: this.sealDirection };
    if (this.free) {
      const oda = journey.waiting('flag', 'sky.torn') && this.whoIs('oda'), side = journey.waiting('flag', 'seal.drawn') && this.places.anchor('ashcrown', 'dragon-side');
      if (journey.waiting('flag', 'windteeth.risen') && this.bells.through(player.position)) { ctx.audio.play('ui_quest'); ctx.events.emit('story:flag', { flag: 'windteeth.risen' }); }
      const lamp = journey.waiting('flag', 'tide.returned') && this.lampAt();
      if (oda && oda.distanceTo(player.position) < SCENE.tearNear) this.open(new Tear(host));
      else if (side && flatDistance(side, player.position) < SCENE.drawNear && player.motion.grounded) this.open(new Draw(host, this.holder));
      else if (lamp && flatDistance(lamp, player.position) < SCENE.lampNear && Math.abs(lamp.y - player.position.y) < SCENE.lampLevel && player.motion.grounded) this.open(new Lamp({ ctx, player, cove: this.cove }));
    }
    const award = this.gear.update(dt, this.free); if (award) this.open(award);
    const { scene } = this;
    if (!scene) { this.seal = sealOf(journey.state); return; }
    if (scene.kind === 'award' && this.idle) return;
    if (scene instanceof Draw) this.drive(scene, dt);
    scene.update(dt);
    if (scene.seal !== undefined) this.seal = scene.seal;
    if (!scene.done) return;
    this.closeScene();
    if (scene.kind === 'award') { this.gear.finish(); return; }
    if (scene instanceof Draw) this.finish(scene);
    ctx.events.emit('story:flag', { flag: ({ tear: 'sky.torn', match: 'drawing.matched', draw: 'seal.drawn', lamp: 'tide.returned' } as const)[scene.kind] });
  }
  private drive(scene: Draw, dt: number): void {
    const { input } = this.game, { pen } = this;
    pen.x = Math.max(-1, Math.min(1, pen.x + input.move.x * PEN_SPEED * dt));
    pen.y = Math.max(-1, Math.min(1, pen.y + input.move.y * PEN_SPEED * dt));
    scene.pen(pen.x, pen.y, pen.down || input.down('attack') || input.down('interact'));
  }
  private finish(scene: Draw): void {
    this.line = scene.points.map(({ x, y }) => ({ x, y: -y }));
    this.endedAt = new Date().toISOString();
  }

  // ── Düşme ve kalkma ─────────────────────────────────────────────────────────────────────────────────────

  private fall(): void {
    this.downFor = DOWN.seconds;
    this.fight.clear();
    if (this.player.motion.mode === 'ride') this.player.motion.dismount();
    this.ctx.cameraFx.slowmo(0.35, 0.7);
    this.ctx.cameraFx.desaturate(0.85, DOWN.seconds);
  }
  private recover(dt: number): void {
    if (!this.fallen || (this.downFor -= dt) > 0) return;
    this.downFor = 0;
    this.encounters.standDown();
    const at = this.shelter();
    this.vitals.revive();
    this.player.spawn(at.x, at.z, at.yaw ?? this.player.motion.yaw);
    this.player.immune = DOWN.immune;
  }
  /** Düşülen yere en yakın, düşmandan uzak durak. */
  private shelter(): Place {
    const { position } = this.player, places = safePlaces(this.places), foes = this.encounters.foes;
    const calm = places.filter((p) => foes.every((f) => flatDistance(f.position, p) > DOWN.clear));
    return (calm.length ? calm : places).reduce((a, b) => (flatDistance(b, position) < flatDistance(a, position) ? b : a));
  }
  private reset(): void {
    this.scene?.dispose();
    this.scene = null;
    this.seconds = this.downFor = this.due = this.sinceSave = 0;
    this.seen = -1;
    this.line = []; this.hinted = []; this.endedAt = null; this.quiet = this.resting = false; this.lessons.restore([]);
    this.view.visited.fill(0);
    this.game.marks.restore('[]');
    this.fight.reset();
    this.encounters.clear(); this.spoils.clear(); this.people.reset(); this.cove.reset(); this.pieces.reset(); this.traces.restore(); this.craft.clear(); this.strides.clear(); this.nudge.reset(); this.chase.reset(); this.thaw.reset();
    this.journey.restore({} as StoryState);
    this.things.restore([], []);
    this.vitals.reset();
  }

  // ── Arayüz ──────────────────────────────────────────────────────────────────────────────────────────────

  private publish(): void {
    const { view, vitals, player, journey, scene } = this, { guardian } = this.encounters, reach = this.things.focus, focus = reach?.kind === 'talk' && journey.heard(reach.id) ? null : reach;
    view.breath = player.motion.breath; view.winded = player.motion.winded; view.hp = player.hp; view.maxHp = player.maxHp; view.mana = vitals.mana; view.maxMana = MANA.max; view.weapon = vitals.weapon; view.grand = vitals.grand;
    for (let i = 0; i < 4; i++) {
      const e = ELEMENTS[i]!;
      view.cooldowns[i] = vitals.cooldowns[i]!;
      view.affordable[i] = this.allowed(spellKey(vitals.weapon, e)) && vitals.mana >= manaOf(vitals.weapon, e);
    }
    view.combat = vitals.fighting; view.load = this.fight.load; view.focus = this.focus.share;
    if (guardian) { const { boss } = this, { foe } = guardian; boss.name = guardian.name; boss.hp = foe.hp / foe.maxHp; boss.x = foe.position.x; boss.z = foe.position.z; boss.stages = STAGES[guardian.kind]; boss.poise = (foe as { poise?: number }).poise; }
    view.guardian = guardian ? this.boss : null; view.keepers = this.encounters.returns.keepers; view.again = this.encounters.returns.shown;
    view.player.x = player.position.x; view.player.y = player.position.y; view.player.z = player.position.z; view.player.heading = -player.motion.yaw;
    view.talk = this.talk;
    if (view.prompt?.kind !== focus?.kind || (focus?.kind === 'talk' && this.prompted !== focus.id)) {
      this.prompted = focus?.id ?? '';
      view.prompt = focus ? { kind: focus.kind, text: PROMPTS[focus.kind], name: focus.kind === 'talk' ? this.people.find(focus.id)!.npc.name : null } : null;
    }
    const kind = scene && scene.kind !== 'award' ? scene.kind : undefined; // ödülün sayfası `view.award`dadır
    if (view.scene?.kind !== kind) view.scene = kind ? { kind, progress: 0 } : null;
    if (view.scene && scene) view.scene.progress = scene.progress;
    view.aiming = player.rig.aiming; view.lock = this.fight.lock.foe ? this.fight.lock.mark : null; view.armed = this.journey.has('unlock.spells');
    view.canFly = player.motion.canFly; view.flying = player.motion.mode === 'ride';
    view.lesson = this.lessons.current; view.hint = this.thaw.word ?? this.nudge.text; this.craft.publish(); this.strides.publish();
    if (this.seen === journey.version) return;
    this.seen = journey.version;
    view.objective = objective(journey.state); view.said = lastWord(journey.state);
    view.finale = journey.has('sky.complete') ? finaleOf(this.line, this.fight.used, this.seconds, journey.lines[0] ?? null, this.endedAt) : null;
  }
  private prompted = '';
}

export type { Settings };
