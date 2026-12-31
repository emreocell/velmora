/** İn: sunucudaki odanın çizmeyen oyunu. Koruyucu, aklı ve hedefi hikâyedekiyle aynı koddur; kahramanlar odaya gelen duruşlardan yürür. */
import { PerspectiveCamera, Scene } from 'three';
import type { Combatant, GameContext, Terrain } from '../contracts';
import { Game } from '../core/game';
import { STEP } from '../core/loop';
import { DUMB, forgetful } from '../duel/open';
import { Puppet } from '../duel/puppet';
import { Track } from '../duel/track';
import type { Places } from '../game/places';
import { ARENA } from '../game/tuning';
import { Keeper } from './keeper';
import { Lair, type Site } from './lair';
import { SEATS, type Bearing, type Blow, type Guard, type Kind, type Phase, type Seat } from './protocol';
import type { Deed, Den as Shape } from './room';

/** Odaların paylaştığı dünya: zemin, inler ve modeller bir kez yüklenir. */
export interface Grounds { terrain: Terrain; places: Pick<Places, 'anchor'>; /** Önceden bulunmuş yerler. */ sites?: ReadonlyMap<Kind, Site>; loadModel: GameContext['loadModel'] }

/** Sunucu takılırsa oyun en çok bu kadar yakalanır, sn; gerisi hiç olmamış sayılır. */
const CATCH_UP = 0.25;
/** Dövüş bittikten sonra koruyucu bu kadar daha yürür: yatışması ve son hamlesi görünsün, sn. */
const SETTLE = 6;
/** Bu alanın dışını söyleyen duruşa inanılmaz: yatayda ve yukarıda, m. Kahramanı kendi ekranı 67 m'de ve 55 m yükseklikte durdurur. */
const FIELD = { far: ARENA.radius * 1.6 + 12, high: 70, deep: 60 };
/** Duruşun saati odanınkinden bundan ileri olamaz, sn. */
const AHEAD = 0.5;

export class Den implements Shape {
  broken = false;
  private readonly game: Game;
  private readonly lair: Lair;
  private readonly keeper: Keeper;
  private readonly crowd: (Combatant | undefined)[] = SEATS.map(() => undefined);
  private readonly heroes: readonly Puppet[];
  private readonly tracks = SEATS.map(() => new Track());
  /** Oyunun geldiği an, oda saati. */ private at = 0;
  private phase: Phase = 'lobby';
  private since = 0;
  private party = 1;
  private kind: Kind | null = null;
  private here = false;
  private gone = false;

  constructor(seed: number, { terrain, places, sites, loadModel }: Grounds) {
    const game = this.game = new Game({ renderer: DUMB, scene: new Scene(), camera: new PerspectiveCamera(), seed, save: forgetful(), quality: 'low', terrain }), { ctx } = game;
    Object.assign(ctx, { loadModel, marks: Object.create(ctx.marks, { add: { value: () => undefined } }) }); // yerdeki izi kimse görmez
    this.lair = new Lair(ctx, places, undefined, undefined, sites);
    this.heroes = SEATS.map((s) => { const p = new Puppet(ctx, `koltuk-${s}`, 'player'); ctx.combat.register(p); return p; });
    this.keeper = new Keeper(this.crowd, ctx.rng.fork('hedef'), () => this.at, () => undefined, () => this.lair.raise());
  }

  // --- odanın sorduğu ---

  get ready(): boolean { return this.here && !this.broken; }
  get still(): boolean { return this.phase === 'lobby' || (this.over && this.at - this.since > SETTLE); }
  get maxHp(): number { return this.keeper.maxHp; }
  get beaten(): boolean { return this.ready && this.keeper.beaten; }
  private get over(): boolean { return this.phase === 'won' || this.phase === 'lost'; }

  /** Aynı koruyucu yerindeyse hemen, değilse modeli kurulunca uyanır; sayım buna yeter. */
  summon(kind: Kind): void {
    const { lair } = this; this.kind = kind; this.here = false; if (lair.kind !== kind) lair.go(kind);
    for (const s of SEATS) { const { x, z, yaw } = lair.stand(s); this.tracks[s]!.clear(); this.heroes[s]!.place(x, Math.max(lair.home.y, this.game.ctx.terrain.heightAt(x, z)), z, yaw); }
    this.game.ctx.camera.position.copy(lair.home); // uzaktaki koruyucu düşünmez
    if (lair.pack) { this.wake(kind); return; }
    lair.call().then((pack) => { if (pack && !this.gone && this.kind === kind) this.wake(kind); }).catch((e: unknown) => this.fail(e));
  }
  private wake(kind: Kind): void { this.keeper.summon(kind); this.keeper.rally(this.party); this.here = true; }
  rally(n: number): void { this.party = n; if (this.here) this.keeper.rally(n); }
  take(seat: Seat, b: Blow): number { return this.ready && this.tracks[seat]!.known ? this.keeper.take(seat, b) : 0; }
  state(): Guard { return this.keeper.state(); }
  deeds(): readonly Deed[] { return this.keeper.deeds(); }

  hear(seat: Seat, p: Bearing, now: number): boolean {
    const { home, kind } = this.lair, [x, y, z] = p.p; if (p.t > now + AHEAD) return false;
    if (kind && this.phase !== 'lobby' && (Math.hypot(x - home.x, z - home.z) > FIELD.far || y > home.y + FIELD.high || y < home.y - FIELD.deep)) return false;
    this.tracks[seat]!.push(p, now); return true;
  }
  field(seat: Seat, here: boolean, up: boolean): void {
    const hero = this.heroes[seat]!; hero.show(here); hero.hp = up ? hero.maxHp : 0; this.crowd[seat] = here ? hero : undefined;
  }

  /** Odanın saatine yetişir. Koruyucunun hatası yalnız bu odayı kapatır. */
  step(now: number, phase: Phase): void {
    if (this.phase !== phase) { this.phase = phase; this.since = now; const { pack } = this.lair; if (phase === 'fight' && pack && this.here) pack.model.started = false; }
    if (this.broken) return; if (this.still || !this.here) { this.at = now; return; }
    this.at = Math.max(this.at, now - CATCH_UP);
    try { while (now - this.at >= STEP) { this.at += STEP; this.walk(STEP); } } catch (e) { this.fail(e); }
  }
  private walk(dt: number): void {
    const { heroes, tracks, crowd, phase, game, lair: { pack } } = this;
    for (const s of SEATS) if (crowd[s] && tracks[s]!.known) heroes[s]!.follow(tracks[s]!, this.at, dt);
    pack!.foe.step(dt, this.at, phase === 'fight'); if (phase !== 'count') this.keeper.watch(dt); // yatışması da bir hamledir
    game.combat.refresh();
  }
  /** Açılışta: koruyucu kurulabiliyor mu. */
  async rehearse(kind: Kind): Promise<void> { this.lair.go(kind); await this.lair.call(); this.lair.raise(); }
  private fail(e: unknown): void { if (this.broken) return; this.broken = true; console.error('birlikte odasında koruyucu durdu', e); }
  dispose(): void { this.gone = true; this.here = false; this.lair.leave(); this.game.dispose(); }
}
