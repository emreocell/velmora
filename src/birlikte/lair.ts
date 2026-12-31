/** Koruyucunun hikâyedeki yeri: onu yatarken getirir, sayımda uyandırır, kahramanların duracağı yayı bulur. */
import { Vector3 } from 'three';
import type { GameContext, RegionId } from '../contracts';
import { CliffCrane } from '../creatures/cliff-crane';
import { FrostStag } from '../creatures/frost-stag';
import type { Guardian } from '../creatures/koruyucu/encounter';
import { LastGuardian } from '../creatures/last-guardian';
import { RootMother } from '../creatures/root-mother';
import { Sentinel } from '../creatures/sentinel';
import { GuardianFoe } from '../game/guardian';
import { standOn, type Place, type Places } from '../game/places';
import type { Pack } from './keeper';
import { SEATS, type Kind, type Seat } from './protocol';

export type Models = Record<Kind, (at: Vector3) => Guardian>;
export const MODELS: Models = { 'frost-stag': () => new FrostStag(), 'stone-sentinel': () => new Sentinel(), 'cliff-crane': () => new CliffCrane(), 'root-mother': () => new RootMother(), 'last-guardian-storm': () => new LastGuardian() };
export const REGION: Record<Kind, RegionId> = { 'frost-stag': 'froststrait', 'stone-sentinel': 'goldenfield', 'cliff-crane': 'windteeth', 'root-mother': 'rootlibrary', 'last-guardian-storm': 'ashcrown' };

/** Kahramanların yayı: koruyucuya uzaklık ve iki kişi arası, m; hazırlıkta (`near`) omuz omuza durulur. */
const ARC = { far: 19, gap: 2.3, near: 1.35 };
/** Yayın yönü bu kadar yönde aranır; suya ve dik yere bakılmaz. */
const WAYS = 24, WET = 100;
/** Kahramanın göğsünden kameraya ve koruyucuya bakışın önü bu kadar metre açık aranır; kapalı her metrenin bedeli, ışının yarıçapı. */
const OPEN = { chest: 1.2, front: 9, back: 8, cost: 2, wide: 0.35 };
/** Koltuklar ortadan dışa dizilir. */
const ORDER = [-0.5, 0.5, -1.5, 1.5] as const;

export interface Spot { x: number; z: number; yaw: number }
/** Koruyucunun yeri ve kahramanlara bakan yön. */
export interface Site { home: Vector3; front: number }

export class Lair {
  /** Yerindeki koruyucu; inerken boş. */ pack: Pack | null = null;
  kind: Kind | null = null;
  readonly home = new Vector3();
  /** Koruyucudan kahramanlara bakan yön, radyan. */ front = 0;
  private stop: (() => void) | null = null;
  private readonly probe = new Vector3();
  private readonly from = new Vector3();
  private readonly way = new Vector3();

  constructor(private readonly ctx: GameContext, private readonly places: Pick<Places, 'anchor'>, private readonly models: Models = MODELS, private readonly warm?: ConstructorParameters<typeof GuardianFoe>[2], /** Önceden bulunmuş yerler; burada olan yeniden aranmaz. */ private readonly sites?: ReadonlyMap<Kind, Site>) {}

  /** Öteki gider; yeni yerin yönü bulunur. */
  go(kind: Kind): void { this.leave(); this.kind = kind; this.survey(kind); }
  /** Gidilen yerin koruyucusu yatar hâlde iner. Bu arada başka yere gidildiyse boş döner. */
  async call(): Promise<Pack | null> {
    const { ctx, kind } = this; if (!kind) return null; this.survey(kind); const model = this.models[kind](this.home.clone()), foe = new GuardianFoe(ctx, model, this.warm);
    foe.wake(kind, this.home, this.yaw, true); const pack = { foe, model }; this.stop = (() => { const off = ctx.combat.register(foe); return () => { off(); foe.dispose(); }; })();
    await foe.prepare(); if (this.kind !== kind) return null; this.pack = pack; return pack;
  }
  /** Uyanır ve girişini oynar; canı tam. */
  raise(): Pack { const { pack, kind, home } = this; pack!.foe.wake(kind!, home, this.yaw, false, 1).arrive(); pack!.model.started = false; return pack!; }
  /** Yeniden yerinde yatar. */
  rest(): void { const { pack, kind, home } = this; pack?.foe.join(null).wake(kind!, home, this.yaw, true); }
  leave(): void { this.stop?.(); this.stop = this.pack = this.kind = null; }

  /** Koltuğun yeri: koruyucuya ya da (`meet`) kameraya dönük. */
  stand(seat: Seat, meet = false): Spot {
    const { home, front } = this, side = ORDER[seat] * (meet ? ARC.near : ARC.gap), x = home.x + Math.sin(front) * ARC.far + Math.cos(front) * side, z = home.z + Math.cos(front) * ARC.far - Math.sin(front) * side;
    return { x, z, yaw: meet ? front + Math.PI : front };
  }
  private get yaw(): number { return this.front + Math.PI; }
  private place(kind: Kind): Place { return this.places.anchor(REGION[kind], kind) as Place; }
  /** Yerini ve kahramanların geleceği en düz, önü en açık yönü bulur; dünya aynı olduğundan her ekranda aynı çıkar. */
  private survey(kind: Kind): void {
    const { ctx, home } = this, known = this.sites?.get(kind); if (known) { home.copy(known.home); this.front = known.front; return; }
    standOn(ctx, this.place(kind), home); let best = Infinity;
    for (let i = 0; i < WAYS; i++) { this.front = (i / WAYS) * Math.PI * 2; const cost = this.rough(); if (cost < best - 1e-3) { best = cost; this.probe.x = this.front; } }
    this.front = this.probe.x;
  }
  private rough(): number {
    const { ctx: { terrain, solids }, home, front, from, way } = this; let cost = 0;
    for (const seat of SEATS) { const s = this.stand(seat, true); from.set(s.x, Math.max(terrain.heightAt(s.x, s.z), home.y) + OPEN.chest, s.z); for (const [far, sign] of [[OPEN.front, 1], [OPEN.back, -1]] as const) cost += (far - Math.min(far, solids.raycast(from, way.set(Math.sin(front) * sign, 0, Math.cos(front) * sign), far, OPEN.wide))) * OPEN.cost; }
    for (const seat of [2, 0, 1, 3] as const) { const s = this.stand(seat); for (const k of [0.45, 0.7, 1, 1.3]) { const x = home.x + (s.x - home.x) * k, z = home.z + (s.z - home.z) * k, y = terrain.heightAt(x, z); cost += Math.abs(y - terrain.heightAt(home.x, home.z)) + (terrain.waterAt(x, z) > y ? WET : 0); } }
    return cost;
  }
}
