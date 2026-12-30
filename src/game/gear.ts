/** Donanım: hikâyede kazanılan ödülleri sıraya koyar, sakin bir anda törenini açar, kayıttan dönünce sessizce giydirir. Kazanılan kademe hikâyenin durumundan türer; kayda yalnız oyuncunun seçtiği görünüş girer. */
import type { Combatant, Damage, GameContext, Localized, Weapon } from '../contracts';
import type { Player } from '../player';
import { outfitAt, type Outfit } from '../player/outfits';
import { activeQuests } from '../story/machine';
import { comingOf, earned, textOf, type Gift, type GearTier, type Reward } from '../story/rewards';
import type { StoryState } from '../story/types';
import { Award, type GearBody } from './award';
import type { Foe, Spawner } from './foe';
import { Flourish } from './flourish';
import { Glow } from './glow';
import type { Journey } from './journey';
import { Mirror } from './mirror';
import { Orbit } from './orbit';
import { StandInFoe } from './standin/foes';
import { chosenOf, type Vitals, type WornSave } from './vitals';
import type { GameView } from './view';

export interface GearState {
  /** Kazanılmış en yüksek kademeler. */ tiers: Record<Weapon, GearTier>; /** Kazanılmış kıyafet sayısı; ilki çırak giysisidir. */ robes: GearTier;
  /** Kuşanılanlar. */ worn: Record<Weapon, GearTier>; outfit: Outfit;
  /** Daha gelmemiş ödüllerin geldiği yerler, kazanılacakları sırayla. */ coming: Record<Gift, Localized[]>;
}
/** Kahramanın görünüşü: kıyafeti ve üstündeki silahların kademesi. */
export interface Look { outfit: Outfit; arms: Partial<Record<Weapon, GearTier>> }
export interface AwardView { gift: Gift; tier: GearTier; name: Localized; line: Localized; /** Yazı ekranda. */ shown: boolean; /** Tören sürüyor; bitince yazı biraz daha kalır. */ live: boolean }
/** Arayüzün donanımla ilgili alanları. */
export interface GearView { screen?: string; gear?: GearState; award?: AwardView | null }
export interface GearHost { ctx: GameContext; player: Player; vitals: Vitals; journey: Journey; view: GameView & GearView }

const GIFTS: readonly Gift[] = ['sword', 'staff', 'bow', 'cape'], WEAPONS: readonly Weapon[] = ['sword', 'staff', 'bow'];
/** Oyun bu kadar süre sakin kalınca tören açılır; araya giren söz en çok bu kadar beklenir, sn. */
const CALM = 0.8, MURMUR = 6;
/** Tören bitince ad ve özellik bu kadar daha okunur, sn. */
const READ = 3;
/** Konuşma ya da sahne başlayınca okuma süresi bu kat hızlı akar: yazı sözün üstünde kalmaz. */
const HURRY = 7;

const armsOf = (worn: Record<Weapon, number>, flies: boolean): Look['arms'] => Object.fromEntries(WEAPONS.filter((w) => flies || w === 'sword').map((w) => [w, worn[w]]));
/** Kayıttaki kahramanın görünüşü. */
export function lookOf(state: StoryState, kept: WornSave | null): Look {
  const got = earned(state), tier = (g: Gift): number => 1 + got.filter((r) => r.gift === g).length, { worn, outfit } = chosenOf({ sword: tier('sword'), staff: tier('staff'), bow: tier('bow') }, tier('cape'), kept);
  return { outfit, arms: armsOf(worn, state.flags.includes('unlock.flight')) };
}

export class Gear {
  readonly state: GearState = { tiers: { sword: 1, staff: 1, bow: 1 }, robes: 1, worn: { sword: 1, staff: 1, bow: 1 }, outfit: 'cirak', coming: { sword: [], staff: [], bow: [], cape: [] } };
  private readonly orbit: Orbit;
  private readonly glow: Glow;
  private readonly mirror: Mirror;
  private readonly flourish: Flourish;
  private readonly given = new Set<Reward>();
  private readonly queue: Reward[] = [];
  private seen = -1;
  /** Dosyası inen sıradaki ödül. */ private ready: Reward | null = null;
  private waited = 0; private calm = 0; private reading = 0;
  /** Kademeleri takılmış son gövde; asası ve yayı varken mi takıldı. */ private clad: unknown = null; private flies = false;

  constructor(private readonly host: GearHost) {
    const { ctx, player, vitals, view } = host;
    this.orbit = new Orbit(ctx, player); this.glow = new Glow(ctx);
    this.mirror = new Mirror({ ctx, player, vitals, view, orbit: this.orbit });
    this.flourish = new Flourish(ctx, vitals);
    view.gear = this.state; view.award = null;
  }

  /** Kayıt açıldı: hak edilen her şey ışıksız, törensiz takılır. Açılış ekranında kahraman oyundakini değil, verilen `look`u giyer. */
  settle(look?: Look): Promise<unknown> {
    const { journey, player, vitals, view } = this.host;
    this.given.clear(); for (const r of earned(journey.state)) this.given.add(r);
    this.queue.length = 0; this.ready = null; this.reading = this.calm = this.waited = 0; view.award = null; this.seen = journey.version;
    this.mirror.close(); this.orbit.close(); this.flourish.clear();
    vitals.robes = 1; this.tally(); vitals.rewear(); this.publish();
    return Promise.allSettled([this.wear(look?.arms), player.dress(look?.outfit ?? vitals.outfit, true)]);
  }
  /** Oyuncunun seçimi: silah ele gelir, giysi giyilir. Hasar gücüne dokunmaz. Kazanılmamış parça kuşanılmaz. */
  equip(gift: Gift, tier: GearTier): boolean {
    const { player, vitals } = this.host;
    if (gift === 'cape') {
      if (tier > vitals.robes) return false;
      vitals.outfit = outfitAt(tier);
      void player.dress(vitals.outfit).catch(() => undefined);
    } else {
      if (tier > vitals.tiers[gift] || (gift !== 'sword' && !player.motion.canFly)) return false;
      vitals.worn[gift] = tier; vitals.weapon = gift; player.hold(gift); void this.wear();
    }
    this.publish();
    return true;
  }

  /** Sırası gelen töreni verir; akış onu sahne olarak açar. */
  update(dt: number, free: boolean): Award | null {
    const { player, journey, view } = this.host;
    if (player.body !== this.clad || player.motion.canFly !== this.flies) void this.wear();
    if (journey.version !== this.seen) this.collect();
    this.mirror.update(dt);
    if (view.award && !view.award.live && (this.reading -= player.held ? dt * HURRY : dt) <= 0) view.award = null;
    const next = this.queue[0]; if (!next) return null;
    this.calm = free && this.settled ? this.calm + dt : 0;
    if (!free) this.waited = 0; else this.waited += dt;
    if (this.calm < CALM || (journey.talk && this.waited < MURMUR) || this.ready !== next) return null;
    return this.begin(next);
  }
  /** Tören kapandı: kazanılan artık oyuncunundur. */
  finish(): void { const { view } = this.host; if (view.award) { view.award.live = false; view.award.shown = true; this.reading = READ; } this.publish(); }
  /** Savaş boyası, asıl vuruşla aynı saatte. */
  early(realDt: number): void { this.flourish.update(realDt); }
  dispose(): void { this.mirror.close(); this.flourish.dispose(); this.orbit.close(); this.glow.dispose(); }

  private get settled(): boolean { const { player: { motion }, vitals, ctx: { terrain } } = this.host, { x, z } = motion.pos; return !vitals.fighting && motion.mode === 'ground' && motion.grounded && terrain.waterAt(x, z) <= terrain.heightAt(x, z); }
  private collect(): void {
    const { journey } = this.host; this.seen = journey.version;
    for (const r of earned(journey.state)) if (!this.given.has(r)) {
      this.given.add(r);
      // Eski kayıtla gelen kıyafetin töreni olmaz.
      if (r.gift !== 'cape' || 1 + [...this.given].filter(({ gift }) => gift === 'cape').length > this.host.vitals.robes) this.queue.push(r);
    }
    this.publish(); this.fetch();
  }
  private begin(r: Reward): Award {
    const { ctx, player, vitals, view } = this.host, { gift } = r;
    this.queue.shift(); this.calm = this.waited = 0; this.tally();
    const tier = this.held(gift), shown = { gift, tier, ...textOf(gift, tier), shown: false, live: true };
    // Yeni gelen kendiliğinden kuşanılır; oyuncu sonra değiştirir.
    if (gift === 'cape') vitals.outfit = outfitAt(tier); else vitals.worn[gift] = tier;
    view.award = shown; this.publish();
    this.fetch();
    return new Award({ ctx, player, vitals, orbit: this.orbit, glow: this.glow, announce: () => { shown.shown = true; } }, gift, tier);
  }
  /** Sıradaki ödülün dosyası törenden önce iner; inemezse tören yine açılır. */
  private fetch(): void {
    const next = this.queue[0], body = this.body; if (!next || this.ready === next) return;
    const coming = body.prepare?.(next.gift, (this.held(next.gift) + 1) as GearTier);
    if (!coming) { this.ready = next; return; }
    const done = (): void => { if (this.queue[0] === next) this.ready = next; };
    coming.then(done, done);
  }
  private get body(): GearBody { return this.host.player.body as GearBody; }
  /** Parçanın kazanılmış en yüksek kademesi. */
  private held(gift: Gift): GearTier { const { state } = this; return gift === 'cape' ? state.robes : state.tiers[gift]; }
  /** Verilmiş, töreni yapılmış ödüllerin getirdiği kademe. */
  private count(gift: Gift): GearTier { let n = 1; for (const r of this.given) if (r.gift === gift && !this.queue.includes(r)) n++; return n as GearTier; }
  private tally(): void {
    const { state, host: { vitals } } = this; for (const w of WEAPONS) vitals.tiers[w] = state.tiers[w] = this.count(w);
    vitals.robes = Math.max(vitals.robes, this.count('cape')); state.robes = vitals.robes as GearTier;
  }
  private publish(): void {
    const { state, host: { journey, vitals } } = this, open = activeQuests(journey.state).map((q) => q.id);
    for (const g of GIFTS) state.coming[g] = comingOf(journey.state, g, open).map((r) => r.from);
    Object.assign(state.worn, vitals.worn); state.outfit = vitals.outfit; state.robes = vitals.robes as GearTier;
  }
  /** Yalnız kahramanın üstündeki silahların dosyası iner. */
  private wear(arms?: Look['arms']): Promise<unknown> {
    const { player, vitals } = this.host; this.clad = player.body; this.flies = player.motion.canFly;
    return Promise.allSettled(Object.entries(arms ?? armsOf(vitals.worn, this.flies)).map(([w, tier]) => this.body.rank?.(w as Weapon, tier)));
  }
}

/** Kademe başına hasar artışı düşmanın kapısında eklenir: büyüler ve denge sayıları olduğu gibi kalır. */
export const mighty = (spawner: Spawner | undefined, vitals: Vitals): Spawner => {
  const wrapped = new WeakSet<Combatant>();
  return {
    spawn: (ctx, o) => {
      const foe: Foe = spawner?.spawn(ctx, o) ?? new StandInFoe(ctx, o);
      if (wrapped.has(foe)) return foe;
      wrapped.add(foe);
      const hit = foe.hit.bind(foe);
      foe.hit = (d: Damage) => hit(d.source === 'player' && d.weapon ? { ...d, amount: (d.amount * vitals.might(d.weapon)) / vitals.grit } : d);
      return foe;
    },
  };
};
