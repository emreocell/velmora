import { Vector3 } from 'three';
import type { GameContext, Localized, RegionId } from '../contracts';
import { eliteKind } from '../creatures/small/elite';
import type { Kind } from '../creatures/small/encounter';
import type { Player } from '../player';
import { NPCS } from '../story/npcs';
import { guardianName, type Foe, type SpawnOrder, type Spawner } from './foe';
import type { Journey, Need } from './journey';
import { anchorsOf, flatDistance, safePlaces, standOn, type Place, type Places } from './places';
import { GuardianFoe } from './guardian';
import { Returns } from './returns';
import { StandInFoe } from './standin/foes';
import { ICE_FISH, type Thaw } from './thaw';
import { ARENA, WILD } from './tuning';
import type { Power } from './wild';

export interface EncounterHost { ctx: GameContext; places: Places; journey: Journey; player: Player; spawner: Spawner; /** Balıkların içinden çıktığı buzlar. */ thaw: Thaw; /** Savaş sürüyor. */ fighting(): boolean; /** Adımın geçtiği yer. */ whereIs(need: Need): { x: number; z: number } | null; /** Oyuncunun geldiği yere göre yaban seçkininin gücü. */ power(region: RegionId): Power }
interface Order { kind: string; region: RegionId; left: number }
interface Pack { cell: number; foes: Foe[]; elite: Foe }

const CHECK_EVERY = 0.4;
/** Çöken ya da kükreyen koruyucu karşısında oyuncu soluklanır: saniyede can. */
const RESPITE = 8;
/** Aynı koruyucuya üst üste bu kadar yenilenin karşısında koruyucu bu paya iner; oyuncuya söylenmez. */
const SOFTEN = { after: 3, share: 0.88 };
const SHOWN = 150;
/** Hikâyenin koruyucusu uzaktan da görünür; bundan uzakta kalan bellekten iner. */
const LOOMS = 420, FORGOTTEN = 520;
/** Yatışan ejderha gök tamamlanana dek yerinde yatar: son sahne yanında geçer. */
const STORM = 'last-guardian-storm', CROWN = 'last-guardian-crown', LAIR: RegionId = 'ashcrown';
const PEACEFUL: readonly RegionId[] = ['goldenfield', 'mirrorcove'];
/** Yaban hayatı, en yakın bölgeye göre. */
const WILDLIFE: Record<RegionId, readonly Kind[]> = {
  observatory: ['ink-hound', 'whisper'], goldenfield: ['ink-hound', 'shell-back'], mirrorcove: ['shell-back', 'ink-hound'], windteeth: ['bell-warden', 'whisper'],
  rootlibrary: ['whisper', 'shell-back'], froststrait: ['ice-fish', 'bell-warden'], ashcrown: ['ember-crow', 'bell-warden'],
};
/** Seçkinin yanında bir ve iki küçük bulunma payı. */
const COMPANY = [0.45, 0.18] as const, BESIDE = 4.5;
const at = new Vector3();
/** İlk dövüşün itleri: oyuncunun baktığı yönde, meydanda, arada yapı olmadan, bu kadar m ötede. `rise`: oyuncudan en çok bu kadar yüksek ya da alçak yerde. */
const OPENING = { kind: 'ink-hound', region: 'goldenfield' as RegionId, near: 15, far: 20, turns: [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9], apart: 0.25, rise: 2.5, eye: 1.2, within: 40, count: 2 };
const eye = new Vector3(), line = new Vector3(), floor = new Vector3(), ahead = new Vector3();
/** Oyuncunun önünde, 15-20 m ötede, görüş hattı açık ve düz bir yer; `slot` itleri yan yana dizer. Bulunamazsa `null`. */
export function inFront(ctx: Pick<GameContext, 'terrain' | 'solids'>, regionAt: Places['regionAt'], from: Vector3, look: { x: number; z: number }, slot: number): Place | null {
  const heading = Math.atan2(look.x, look.z);
  if (!Number.isFinite(heading) || Math.hypot(look.x, look.z) < 1e-3) return null;
  for (const turn of OPENING.turns) for (let d = OPENING.near; d <= OPENING.far; d++) {
    const a = heading + turn + (slot - 0.5) * OPENING.apart, x = from.x + Math.sin(a) * d, z = from.z + Math.cos(a) * d;
    if (ctx.terrain.waterAt(x, z) > ctx.terrain.heightAt(x, z) || regionAt(x, z) !== OPENING.region) continue;
    standOn(ctx, { x, z }, floor);
    if (Math.abs(floor.y - from.y) > OPENING.rise) continue;
    eye.set(from.x, from.y + OPENING.eye, from.z);
    line.set(x - eye.x, floor.y + OPENING.eye - eye.y, z - eye.z);
    const far = line.length();
    if (ctx.solids.raycast(eye, line.divideScalar(far), far, 0) >= far) return { x, z };
  }
  return null;
}
/** Ejderhanın iki canı tek rakiptir. */
const rivalOf = (kind: string): string => (kind === STORM ? CROWN : kind);
/** 0..1, yalnız hücreye bağlı. */
const chance = (cell: number, salt: number): number => { let h = Math.imul(cell ^ (salt * 0x9e3779b1), 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/** Kim, nerede, ne zaman: hikâyenin düşmanları, koruyucu arenası ve yaban. Yerleşimlerde düşman doğmaz. */
export class Encounters {
  /** İçinde bulunulan arenanın koruyucusu; `memory`: yeniden doğmuş, hikâyeye saymaz. */ guardian: { foe: Foe; kind: string; name: Localized; memory: boolean; seconds: number } | null = null;
  readonly returns: Returns;
  private readonly story: Foe[] = [];
  private readonly packs: Pack[] = [];
  private readonly cleared = new Map<number, number>();
  private readonly keepClear: Place[];
  private readonly stops = new Map<Foe, () => void>();
  /** Koruyucu başına üst üste yenilgi. */ private readonly losses = new Map<string, number>();
  private clock = 0;
  private due = 0;
  private outside = 0;
  private serial = 0;
  /** İlk dövüşte önlerine konan it sayısı. */ private vanguard = 0;
  constructor(private readonly host: EncounterHost) {
    const { places } = host;
    this.returns = new Returns({ ...host, summon: (kind, place, tier) => this.summon(kind, place, tier), dismiss: (foe) => this.remove(foe) });
    this.keepClear = [...safePlaces(places), ...NPCS.flatMap((n) => n.routine.flatMap((r) => places.anchor(n.region, r.spot) ?? []))];
  }
  get foes(): Foe[] { const { foe } = this.returns; return [...this.story, ...(foe ? [foe] : []), ...this.packs.flatMap((p) => p.foes)]; }
  /** Türün yaşayan en yakını; hedef oku ve robot bunu izler. */
  nearest(kind: string): Foe | null {
    const { position } = this.host.player;
    let best: Foe | null = null;
    for (const f of this.story) if (f.kind === kind && f.alive && (!best || f.position.distanceTo(position) < best.position.distanceTo(position))) best = f;
    return best;
  }

  /** `awake`: oyun oyuncunun elinde. `playing`: menü ya da mola yok. */
  step(dt: number, time: number, awake: boolean, playing = awake): void {
    this.clock += dt;
    if ((this.due -= dt) <= 0) {
      this.due = CHECK_EVERY;
      this.muster(awake);
      this.roam(awake);
    }
    const { returns } = this;
    returns.step(dt, awake, playing, this.guardian !== null || this.host.fighting());
    this.arena(dt, awake);
    for (const f of this.story) f.step(dt, time, awake && (!guardianName(f.kind) || this.guardian?.foe === f));
    returns.foe?.step(dt, time, awake && this.guardian?.foe === returns.foe);
    for (const p of this.packs) for (const f of p.foes) f.step(dt, time, awake);
    this.sweep(this.story);
    for (const p of this.packs) this.sweep(p.foes);
  }

  /** Yerine bir seçkin ve yanındakileri çağırır. */
  challenge(kind: Kind, place: Place, region: RegionId, beside = 0, cell = -1 - this.serial): Foe {
    const elite = this.birth(eliteKind(kind), place, { power: this.host.power(region) });
    this.packs.push({ cell, elite, foes: [elite, ...Array.from({ length: beside }, (_, n) => this.birth(kind, { x: place.x + Math.cos(n * 2.1) * BESIDE, z: place.z + Math.sin(n * 2.1) * BESIDE }, { frail: true }))] });
    return elite;
  }

  /** Oyuncu düştü: herkes yerine döner. */
  standDown(): void { if (this.guardian) { const who = rivalOf(this.guardian.kind); this.losses.set(who, (this.losses.get(who) ?? 0) + 1); } for (const f of this.story) if (f.alive) f.reset(); this.disperse(); this.leave(false); this.returns.release(); }
  clear(): void { this.returns.clear(); for (const f of this.story) this.remove(f); this.story.length = 0; this.disperse(); this.cleared.clear(); this.losses.clear(); this.leave(false); this.clock = this.due = this.outside = this.serial = this.vanguard = 0; }

  dispose(): void { this.clear(); this.returns.dispose(); }

  /** Yalnız sırası gelen düşman doğar; sırası geçen kaldırılır. */
  private muster(awake: boolean): void {
    const orders = this.orders();
    for (const f of [...this.story]) if (f.alive ? !orders.some((o) => o.kind === f.kind) || (guardianName(f.kind) && flatDistance(f.position, this.host.player.position) > FORGOTTEN) : this.returns.retired(f.kind) && this.returns.leaves(f.position)) this.forget(f);
    if (!awake) return;
    for (const { kind, region, left } of orders) {
      if (guardianName(kind) && !this.returns.yields()) continue;
      if (kind === ICE_FISH && !this.host.thaw.spent) { for (const place of this.host.thaw.hatch()) this.story.push(this.birth(kind, place)); continue; }
      const spots = anchorsOf(this.host.places, region, kind);
      for (let n = this.story.filter((f) => f.kind === kind && f.alive).length; n < left; n++) {
        const free = spots.find(({ place }) => !this.story.some((f) => f.kind === kind && f.alive && flatDistance(f.position, place) < 3)) ?? spots[n % Math.max(1, spots.length)];
        if (!free || flatDistance(free.place, this.host.player.position) > (guardianName(kind) ? LOOMS : SHOWN)) break;
        this.story.push(this.birth(kind, this.opening(kind, free.place)));
      }
    }
    this.lull();
  }
  /** Kayıttan dönüşte de ejderha son sahneyi yerinde bekler. Gök tamamlanınca gider, yerinde çiçekler kalır. */
  private lull(): void {
    const { places, player } = this.host, place = places.anchor(LAIR, CROWN), lying = this.story.find((f) => f.kind === CROWN);
    if (lying && this.returns.retired(CROWN)) this.forget(lying);
    if (!place || lying || !this.returns.ledger.knows(CROWN) || this.returns.retired(CROWN) || this.returns.foe || flatDistance(place, player.position) > LOOMS) return;
    this.story.push(this.birth(CROWN, place, { calmed: true }));
  }
  /** İlk dövüşün iki iti meydanda oyuncunun önünde doğar; yer bulunamazsa ya da uzaktaysa kendi durağında. */
  private opening(kind: string, place: Place): Place {
    const { host } = this, { player, ctx, places } = host;
    if (kind !== OPENING.kind || this.vanguard >= OPENING.count || flatDistance(place, player.position) > OPENING.within) return place;
    ctx.camera.getWorldDirection(ahead);
    const spot = inFront(ctx, places.regionAt, player.position, ahead, this.vanguard);
    if (spot) this.vanguard++;
    return spot ?? place;
  }
  /** Sahnede bir koruyucu olur: çağrılan ya orada yatandır ya da ötekilerin yerine gelir. */
  private summon(kind: string, place: Place, tier: number): Foe {
    const others = this.story.filter((f) => guardianName(f.kind)), lying = others.find((f) => !f.alive && flatDistance(f.position, place) < ARENA.radius);
    for (const f of others) if (f === lying) this.story.splice(this.story.indexOf(f), 1); else this.forget(f);
    return lying ?? this.birth(kind, place, { tier });
  }
  private forget(f: Foe): void { this.remove(f); this.story.splice(this.story.indexOf(f), 1); }
  private orders(): Order[] {
    return this.host.journey.needs.flatMap(({ quest, when, have, count }): Order[] => {
      if (when.on === 'defeat') return [{ kind: when.target, region: quest.region, left: count - have }];
      return when.on === 'flag' && when.flag === 'sentinel.wrists' ? [{ kind: 'stone-sentinel', region: quest.region, left: 1 }] : [];
    });
  }

  /** Arenaya giren koruyucuyu uyandırır; uzun süre uzaklaşan bırakmış sayılır. */
  private arena(dt: number, awake: boolean): void {
    const { position } = this.host.player;
    if (this.guardian) {
      const { foe } = this.guardian;
      if (awake) this.guardian.seconds += dt;
      // Fırtınası dağılan ejderha taçla sürer: aynı nesne, yeni dövüş.
      if (foe.alive && foe.kind !== this.guardian.kind) { this.meet(foe); return; }
      const away = flatDistance(foe.position, position) > ARENA.radius * ARENA.leave;
      this.outside = away ? this.outside + dt : 0;
      if (!foe.alive || this.outside > ARENA.patience) { if (foe.alive) foe.reset(); this.leave(!foe.alive); return; }
      this.host.player.rig.focus(foe);
      if (foe instanceof GuardianFoe && foe.faltering) this.soothe(dt);
      return;
    }
    this.outside = 0;
    const { rival } = this.returns, foe = rival?.alive ? rival : this.story.find((f) => guardianName(f.kind) && f.alive && !f.loading && flatDistance(f.position, position) < ARENA.radius);
    if (foe) this.meet(foe);
  }
  private soothe(dt: number): void { const { player } = this.host; if (player.hp > 0) player.hp = Math.min(player.maxHp, player.hp + RESPITE * dt); }
  private meet(foe: Foe): void {
    this.leave(true);
    if (foe instanceof GuardianFoe) foe.ease((this.losses.get(rivalOf(foe.kind)) ?? 0) >= SOFTEN.after ? SOFTEN.share : 1);
    this.guardian = { foe, kind: foe.kind, name: guardianName(foe.kind)!, memory: foe === this.returns.foe, seconds: 0 };
    this.host.ctx.events.emit('guardian:start', { kind: foe.kind });
  }

  /** Yaban: ıssız hücrelerde bir seçkin, bazen yanında bir iki küçük. Seçkini yatışan hücre bir süre boş kalır. */
  private roam(awake: boolean): void {
    const { host } = this, { position: p } = host.player;
    for (let i = this.packs.length - 1; i >= 0; i--) {
      const pack = this.packs[i]!;
      if (!pack.elite.alive) this.cleared.set(pack.cell, this.clock);
      if (!pack.foes.length) { this.packs.splice(i, 1); continue; }
      if (!host.fighting() && pack.foes.every((f) => flatDistance(f.position, p) > WILD.far)) { for (const f of pack.foes) this.remove(f); this.packs.splice(i, 1); }
    }
    if (!awake || host.fighting() || !host.journey.has('unlock.spells')) return;
    const ci = Math.floor(p.x / WILD.cell), cj = Math.floor(p.z / WILD.cell);
    for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
      const cell = (i + 64) * 128 + j + 64, last = this.cleared.get(cell);
      if (this.packs.some((k) => k.cell === cell) || (last !== undefined && this.clock - last < WILD.rest)) continue;
      const home = { x: (i + 0.15 + 0.7 * chance(cell, 1)) * WILD.cell, z: (j + 0.15 + 0.7 * chance(cell, 2)) * WILD.cell }, gap = flatDistance(home, p);
      if (gap > WILD.near || gap < WILD.near * 0.4 || !this.isWild(home)) continue;
      const region = this.closestRegion(home), kinds = WILDLIFE[region], kind = kinds[Math.floor(chance(cell, 3) * kinds.length)]!, roll = chance(cell, 4), beside = roll < COMPANY[1] ? 2 : roll < COMPANY[0] ? 1 : 0;
      if (this.packs.reduce((n, k) => n + k.foes.length, 1 + beside) > WILD.most) return;
      this.challenge(kind, home, region, beside, cell);
    }
  }
  private isWild(p: Place): boolean {
    const { terrain } = this.host.ctx, { places } = this.host;
    if (terrain.waterAt(p.x, p.z) > terrain.heightAt(p.x, p.z)) return false;
    const region = places.regionAt(p.x, p.z);
    return !(region && PEACEFUL.includes(region)) && this.keepClear.every((k) => flatDistance(k, p) > WILD.clear);
  }
  private closestRegion(p: Place): RegionId {
    return this.host.places.regions.reduce((a, b) => (flatDistance(b, p) < flatDistance(a, p) ? b : a)).id;
  }

  private birth(kind: string, place: Place, more: Pick<SpawnOrder, 'calmed' | 'tier' | 'frail' | 'power'> = {}): Foe {
    const { ctx, spawner, journey, player } = this.host;
    standOn(ctx, place, at);
    const order = { kind, at: at.clone(), yaw: place.yaw ?? Math.atan2(at.x - player.position.x, at.z - player.position.z), seed: ++this.serial, opened: !more.tier && journey.has('sentinel.wrists'), ...more };
    const foe = spawner.spawn(ctx, order) ?? new StandInFoe(ctx, order);
    this.stops.set(foe, ctx.combat.register(foe));
    return foe;
  }
  private sweep(list: Foe[]): void { for (let i = list.length - 1; i >= 0; i--) if (list[i]!.gone) { this.remove(list[i]!); list.splice(i, 1); } }
  private remove(f: Foe): void { this.stops.get(f)?.(); this.stops.delete(f); f.dispose(); if (this.guardian?.foe === f) this.leave(!f.alive); }
  private leave(won: boolean): void {
    if (!this.guardian) return;
    const { kind, memory, seconds } = this.guardian;
    this.guardian = null;
    if (won && kind !== STORM) this.losses.delete(rivalOf(kind));
    this.host.ctx.events.emit('guardian:end', { kind, won });
    if (memory) this.returns.over(kind, won, seconds);
  }
  private disperse(): void { for (const p of this.packs) for (const f of p.foes) this.remove(f); this.packs.length = 0; }
}
