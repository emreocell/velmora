/** Yeniden doğuş: hikâyede yatıştırılmış koruyucu, süresi dolunca ve oyuncu arenasına girince kendi yerinde kalkar. Uzaktakinin yalnız bir sayısı tutulur. */
import { Vector3 } from 'three';
import type { GameContext, Localized } from '../contracts';
import type { Player } from '../player';
import { QUESTS } from '../story/quests';
import { t } from '../story/types';
import { Ledger, type AgainSave, type Victory } from './again';
import { guardianName, type Foe } from './foe';
import { GuardianFoe } from './guardian';
import { HalfSeal, SHOWN } from './halfseal';
import type { Journey, Need } from './journey';
import { calmedIn } from './mastery';
import { flatDistance, standOn, type Place, type Places } from './places';
import { ARENA } from './tuning';

export interface ReturnsHost {
  ctx: GameContext; places: Places; journey: Journey; player: Player;
  /** Adımın geçtiği yer. */ whereIs(need: Need): { x: number; z: number } | null;
  /** Koruyucuyu yerine çağırır; başka koruyucu kalmaz. Yerinde yatan varsa odur. */ summon(kind: string, place: Place, tier: number): Foe;
  dismiss(foe: Foe): void;
}
/** Haritadaki işaret: kalan süre sn, 0 hazır. */
export interface Keeper { x: number; z: number; left: number; name: Localized }
export interface AgainView extends Victory { name: Localized }

/** Aynı yerde uyanan türler: ejderhanın fırtınası ve tacı bir durağı paylaşır. */
interface Site { readonly place: Place; readonly kinds: string[]; /** Hikâye şu an burada ya da yakınında bir şey bekliyor. */ busy: boolean }
type Stage = 'still' | 'drawing' | 'entering' | 'fight' | 'rest';

/** Mührün tamamlanma süresi, sn; model inmeden son çizgi çekilmez. */
const DRAWING = 3.4, LAST_LINE = 0.94;
/** Oyuncu bundan yüksekten geçiyorsa uyanmaz; arenadan bu oranda uzaklaşırsa mühür yarım kalır. */
const PASSING = 26, AWAY = 1.25;
/** Hikâyenin beklediği bir yer buna yakınsa arena dinlenir, m. */
const QUIET = 80, LISTEN_EVERY = 0.5;
/** Gövdenin çevresinde oyuncuya bırakılan açıklık ve kayan yerin basamağı, m. */
const ROOM = 12, SHIFT = 3, UNEVEN = 2.5;
/** Dinlenen koruyucu, oyuncu arkasını döndüyse yakından, yoksa uzaktan kalkar, m. */
const LEFT = { behind: 80, far: 240 };
/** Sonuç satırının ekranda kalışı, sn. */
const READ = 7;
const TOLD = t('Yatıştırdığım koruyuculardan biri yerinde yeniden uyanmış. Haritama işaretledim.', 'One of the guardians I calmed has woken again where it sleeps. I marked it on my map.');

const at = new Vector3(), probe = new Vector3(), way = new Vector3();

export class Returns {
  /** Çağrılmış koruyucu; dinlenirken de burada. */ foe: Foe | null = null;
  /** Son anı dövüşünün sonucu, okununca söner. */ shown: AgainView | null = null;
  readonly keepers: Keeper[] = [];
  readonly ledger = new Ledger();
  private readonly sites: Site[] = [];
  private site: Site | null = null;
  private stage: Stage = 'still';
  private clock = 0;
  private reading = 0;
  private seen = -1;
  private due = 0;
  private readonly seal: HalfSeal;

  constructor(private readonly host: ReturnsHost) {
    this.seal = new HalfSeal(host.ctx);
    for (const quest of QUESTS) for (const { when } of quest.steps) {
      if (when.on !== 'defeat' || !guardianName(when.target)) continue;
      const place = host.places.anchor(quest.region, when.target); if (!place) continue;
      const same = this.sites.find((s) => flatDistance(s.place, place) < 1);
      if (same) same.kinds.push(when.target); else this.sites.push({ place, kinds: [when.target], busy: false });
    }
  }
  /** Dövüşe hazır anı koruyucusu. */
  get rival(): Foe | null { return this.stage === 'fight' ? this.foe : null; }
  /** Mühür çiziliyor ya da koruyucu giriyor. */
  get rising(): boolean { return this.stage === 'drawing' || this.stage === 'entering'; }

  /** `playing`: menü ve mola değil. `awake`: konuşma, sahne ve düşme de yok. */
  step(dt: number, awake: boolean, playing: boolean, fighting: boolean): void {
    const { journey } = this.host, { ledger } = this;
    if (playing) ledger.tick(dt);
    if (this.seen !== journey.version) { this.seen = journey.version; ledger.learn(calmedIn(journey.state)); }
    if ((this.due -= dt) <= 0) { this.due = LISTEN_EVERY; for (const s of this.sites) s.busy = this.wanted(s); }
    if (this.shown && (this.reading -= dt) <= 0) this.shown = null;
    if (this.stage === 'still' || this.stage === 'rest') this.look(awake);
    if (this.stage === 'drawing' && awake) this.draw(dt);
    if (this.stage === 'entering') this.enter();
    if (this.stage === 'rest' && this.foe && this.leaves(this.foe.position)) this.release();
    this.seal.update(dt);
    if (!ledger.told && awake && !fighting && !journey.talk && this.sites.some((s) => this.ready(s))) { ledger.told = true; journey.reply('hero', TOLD); }
    this.mark();
  }
  /** Oyuncu beklemeden geçer: mühür hemen kapanır. */
  hurry(): void { if (this.stage === 'drawing') this.clock = DRAWING; }

  /** Dövüş bitti; bırakılan koruyucu gider, hazır kalır. */
  over(kind: string, won: boolean, seconds: number): void {
    if (!won) { this.release(); return; }
    const victory = this.ledger.won(kind, seconds), { events } = this.host.ctx;
    this.shown = { ...victory, name: guardianName(kind)! }; this.reading = READ;
    // Sözleşmede yeri henüz yok; ustalık bu adla dinler.
    events.emit('guardian.again' as 'guardian:start', { kind, tier: victory.tier, seconds } as { kind: string });
    if (this.foe instanceof GuardianFoe && this.foe.alive) this.foe.grow(this.ledger.next(this.foe.kind)); else this.stage = 'rest';
  }
  /** Oyuncu düştü ya da oyun baştan kuruluyor. */
  release(): void {
    if (this.stage === 'drawing' || this.stage === 'entering') this.seal.drop();
    if (this.foe) this.host.dismiss(this.foe);
    this.foe = null; this.site = null; this.stage = 'still';
  }
  /** Hikâye kendi koruyucusunu istiyor: dinlenen yer açar, süren dövüş bekletir. */
  yields(): boolean { if (this.stage === 'rest') this.release(); return this.foe === null; }
  /** Arenanın hikâyesi bitti mi; yatışan koruyucu oyuncu gidince kaldırılabilir mi. */
  retired(kind: string): boolean { const site = this.sites.find((s) => s.kinds.includes(kind)); return !!site && this.open(site); }
  leaves({ x, z }: { x: number; z: number }): boolean {
    const { player, ctx: { camera } } = this.host, away = Math.hypot(x - player.position.x, z - player.position.z);
    if (away < LEFT.behind) return false;
    camera.getWorldDirection(way);
    return away > LEFT.far || way.x * (x - camera.position.x) + way.z * (z - camera.position.z) < 0;
  }

  save(): AgainSave { return this.ledger.save(); }
  restore(save: AgainSave | undefined): void { this.ledger.restore(save, calmedIn(this.host.journey.state)); this.seen = this.host.journey.version; this.due = 0; this.mark(); }
  clear(): void { this.release(); this.seal.clear(); this.shown = null; this.ledger.restore(undefined, []); this.seen = -1; this.due = 0; this.keepers.length = 0; }
  dispose(): void { this.clear(); this.seal.dispose(); }

  /** Hikâyesi bitmiş durak: bütün türleri yatışmış, ejderhada gök de tamamlanmış. */
  private open(site: Site): boolean {
    const { journey } = this.host;
    return site.kinds.every((k) => this.ledger.knows(k)) && (site.kinds.length === 1 || journey.has('sky.complete'));
  }
  private left(site: Site): number { return this.ledger.left(site.kinds.at(-1)!); }
  private ready(site: Site): boolean { return this.open(site) && this.left(site) === 0 && !site.busy; }
  private wanted({ place }: Site): boolean {
    const { journey, whereIs } = this.host;
    return journey.needs.some((need) => { const spot = whereIs(need); return spot !== null && flatDistance(spot, place) < QUIET; });
  }

  /** En yakın durağın mührünü gösterir; hazırsa ve oyuncu arenadaysa çağırır. */
  private look(awake: boolean): void {
    const { position } = this.host.player, { seal } = this;
    let near: Site | null = null, away = SHOWN;
    for (const s of this.sites) { const d = flatDistance(s.place, position); if (d < away && this.open(s)) { near = s; away = d; } }
    if (!near) { seal.hide(); return; }
    const ready = this.ready(near);
    seal.lay(this.stand(near.place));
    seal.show(away, ready, 0);
    if (!ready || !awake || away > ARENA.radius || position.y - at.y > PASSING) return;
    if (this.foe && this.site !== near) this.release();
    this.site = near; this.stage = 'drawing'; this.clock = 0;
    this.foe ??= this.host.summon(this.kind, this.clearing(near.place), this.ledger.next(this.kind));
    seal.open();
  }
  /** Bu durakta sırası gelen tür. */
  private get kind(): string { return this.site!.kinds.find((k) => this.ledger.left(k) === 0)!; }
  private stand(place: Place): Vector3 { return standOn(this.host.ctx, place, at); }
  private draw(dt: number): void {
    const { site, seal, host: { player } } = this, foe = this.foe!, away = flatDistance(site!.place, player.position);
    if (away > ARENA.radius * AWAY) { this.release(); return; }
    this.clock = Math.min(this.clock + dt, DRAWING);
    const drawn = Math.min(this.clock / DRAWING, foe.loading ? LAST_LINE : 1);
    seal.show(away, true, drawn);
    if (drawn < 1) return;
    seal.close();
    this.stage = 'entering';
    if (!(foe instanceof GuardianFoe)) return;
    // Yatan yerinden kalkar. Oyuncu bu arada doğuş yerine geldiyse koruyucu yana doğar; kimse itilmez.
    const lying = foe.resting, place = lying ? foe.position : this.clearing(site!.place), { x, z } = player.position;
    foe.wake(this.kind, lying ? at.copy(foe.position) : this.stand(place), Math.atan2(place.x - x, place.z - z), false, this.ledger.next(this.kind));
    foe.arrive(lying);
  }
  private enter(): void {
    const { foe, seal } = this;
    if (!(foe instanceof GuardianFoe) || foe.arrived) { this.stage = 'fight'; seal.hide(); }
  }
  /** Oyuncuya yer bırakan en yakın nokta; önce durağın kendisi, sonra oyuncudan uzağa doğru. */
  private clearing(place: Place): Place {
    const { ctx, player: { position: p } } = this.host, need = ROOM + (this.foe?.radius ?? 0), { y } = this.stand(place), from = Math.atan2(place.x - p.x, place.z - p.z);
    if (flatDistance(place, p) >= need) return place;
    for (let r = SHIFT; r <= need * 2; r += SHIFT) for (const turn of [0, 0.7, -0.7, 1.4, -1.4]) {
      const spot = { ...place, x: place.x + Math.sin(from + turn) * r, z: place.z + Math.cos(from + turn) * r };
      if (flatDistance(spot, p) >= need && Math.abs(standOn(ctx, spot, probe).y - y) < UNEVEN && ctx.terrain.waterAt(spot.x, spot.z) < probe.y) return spot;
    }
    return place;
  }
  private mark(): void {
    let n = 0;
    for (const s of this.sites) {
      if (!this.open(s)) continue;
      const k = (this.keepers[n++] ??= { x: 0, z: 0, left: 0, name: guardianName(s.kinds.at(-1)!)! });
      k.x = s.place.x; k.z = s.place.z; k.left = this.left(s); k.name = guardianName(s.kinds.at(-1)!)!;
    }
    this.keepers.length = n;
  }
}
