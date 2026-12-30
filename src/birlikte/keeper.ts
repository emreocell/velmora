/** Bekçi: ev sahibinin oyunundaki gerçek koruyucu. Aklı, canı ve hedefi yalnız burada; oda onu dinler ve ona vurur. */
import { Vector3 } from 'three';
import type { Combatant, Damage, Rng } from '../contracts';
import type { Rift } from '../creatures/koruyucu/bond';
import type { GuardianFoe, Tie } from '../game/guardian';
import type { Guardian } from '../creatures/koruyucu/encounter';
import { gripOf, hasteOf, heftOf, mightOf } from './balance';
import { Heed } from './heed';
import { OWNER, type Act, type Blow, type Guard, type Kind, type Seat } from './protocol';
import type { Deed, Warden } from './room';

export interface Pack { foe: GuardianFoe; model: Guardian }
/** Son koruyucunun iki canı vardır. */
const LIVES: Partial<Record<Kind, number>> = { 'last-guardian-storm': 2 };
const CROWN = 'last-guardian-crown';

export class Keeper implements Warden, Tie {
  readonly lead = null;
  haste = 1;
  readonly heed = new Heed();
  private pack: Pack | null = null;
  private lives = 1;
  private kind?: Kind;
  private readonly fresh: Deed[] = [];
  private readonly from = new Vector3();
  private readonly blow: Damage = { amount: 0, element: null, weapon: null, stagger: 0, source: 'player', point: new Vector3(), dir: new Vector3() };

  /** `crowd` koltuk sırasıyla kahramanlar; `clock` oda saati; `struck` bu ekranın vuruşunu odaya yollar. */
  constructor(readonly crowd: readonly (Combatant | undefined)[], private readonly rng: Rng, private readonly clock: () => number, readonly struck: (d: Damage) => void, /** Sayımda koruyucuyu uyandırır. */ private readonly raise?: () => Pack) {}

  /** Koruyucu yerine geldi. */
  own(pack: Pack): void { this.pack = pack; pack.foe.join(this); this.heed.reset(); this.fresh.length = 0; }
  get maxHp(): number { return (this.pack?.model.maxHp ?? 1) * this.lives; }
  get beaten(): boolean { return this.pack?.model.clip === 'calm'; }

  summon(kind: Kind): void { this.kind = kind; this.lives = LIVES[kind] ?? 1; this.fresh.length = 0; if (this.raise) this.own(this.raise()); }
  rally(n: number): void { this.haste = hasteOf(n); if (!this.pack) return; this.pack.foe.rally({ heft: heftOf(n), might: mightOf(n) }); this.pack.model.grip = gripOf(n, this.kind); }
  take(seat: Seat, b: Blow): number {
    const { pack, blow, from } = this; if (!pack) return 0;
    const { model, foe } = pack, was = model.hp, { kind } = model;
    blow.amount = b.a; blow.element = b.e; blow.weapon = b.w; blow.stagger = b.s; blow.point.fromArray(b.p); blow.dir.fromArray(b.d);
    foe.suffer(blow, from.copy(this.crowd[seat]?.position ?? model.position));
    const lost = kind === model.kind ? was - model.hp : was; this.heed.anger(seat, lost / model.maxHp); return lost;
  }
  state(): Guard {
    const { model } = this.pack!, { position: p, target: g } = model, v = model.going;
    return { t: this.clock(), p: [p.x, p.y, p.z], yaw: model.yaw, v: [v.x, v.z], g: [g.x, g.y, g.z], clip: model.clip, e: model.elapsed, hp: model.hp, poise: Math.min(1, model.poise), phase: model.phase, crown: model.kind === CROWN, parts: [...model.parts], who: Math.max(OWNER, this.heed.who) as Seat, mate: this.heed.mate as Seat | -1 };
  }
  deeds(): readonly Deed[] { return this.fresh.splice(0); }

  /** Oyun koruyucuyu yürüttükten sonra: bu karede başlayan hamle duyurulur. */
  watch(dt: number): void {
    const { model } = this.pack ?? {}; if (!model) return;
    this.heed.cool(dt); if (!model.started) return; model.started = false;
    const act: Act = { ...this.state(), clock: model.time, turns: model.turns }; this.fresh.push({ k: 'act', ...act });
  }

  // --- koruyucunun sorduğu ---

  aim(): Combatant | undefined { const { crowd, heed } = this; if (!crowd[heed.who]?.alive) this.turn(); return crowd[heed.who]; }
  mate(): Combatant | undefined { const u = this.crowd[this.heed.mate]; return u?.alive ? u : undefined; }
  turn(): void { if (this.pack) this.heed.turn(this.crowd, this.pack.model.position, this.rng); }
  rift(r: Rift): void { this.fresh.push({ k: 'erupt', t: this.clock(), p: [r.at.x, r.at.y, r.at.z], drift: [r.drift.x, r.drift.z], n: r.n, tall: r.tall, turn: r.turn }); }
}
