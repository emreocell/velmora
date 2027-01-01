/** İzlenen dövüş: iki oyuncu da uzaktan gelir, kendi kahramanım sahnede yoktur. Sağdaki beden `Bout.foe`dir; soldaki burada, turnuva beklenirken kurulur. */
import type { GameContext, Weapon } from '../contracts';
import type { HeroBody } from '../player/figure';
import type { ArenaPlan } from './arena/plan';
import type { DuelClient, Rival } from './client';
import { FoeSpells } from './foeSpells';
import type { Cast, Gear } from './protocol';
import { Puppet } from './puppet';
import { SEATS, type Seat } from './rules';
import { fullHealth, kitOf } from './terms';

/** Gövdeyi kurar; kör uçta yoktur. */
export type Tailor = (figure: Puppet, outfit: Gear['outfit']) => Promise<HeroBody>;

export class Ring {
  readonly first: Puppet;
  private readonly hands: readonly [FoeSpells, FoeSpells];
  private sewing = false; private gone = false;

  /** `world` büyülerin dünyası; her oyuncunun büyüsü ötekine yönelir. */
  constructor(ctx: GameContext, world: GameContext, readonly second: Puppet, private readonly client: DuelClient, private readonly make: Tailor | null) {
    const first = this.first = new Puppet(ctx, 'ilk'); first.view.dyed = 0;
    this.hands = [new FoeSpells(world, first, second, client.track), new FoeSpells(world, second, first, client.own)];
  }
  at(seat: Seat): Puppet { return seat ? this.second : this.first; }
  private who(seat: Seat): Rival | null { return seat ? this.client.rival : this.client.first; }

  dress(seat: Seat): void {
    const r = this.who(seat), puppet = this.at(seat); if (!r) { puppet.show(false); return; }
    if (!seat) this.sew(r.gear.outfit);
    const weapon = this.client.arms[seat]; puppet.dress(r.gear, kitOf(r.gear, this.client.terms), weapon); this.hands[seat].weapon = weapon; puppet.show(r.present);
  }
  /** Soldaki gövdeyi bir kez kurar; kıyafeti sonradan değişir. */
  sew(outfit: Gear['outfit']): void {
    if (this.sewing || !this.make) return; this.sewing = true;
    void this.make(this.first, outfit).then((b) => { if (this.gone) b.dispose(); else this.first.wear(b); }, () => { this.sewing = false; });
  }
  hold(seat: Seat, weapon: Weapon): void { this.hands[seat].weapon = weapon; this.at(seat).hold(weapon); }
  health(hp: readonly [number, number]): void { for (const s of SEATS) { const p = this.at(s); p.maxHp = fullHealth(this.client.terms); p.hp = hp[s]; } }
  cast(seat: Seat, c: Cast): void { this.hands[seat].begin(c, this.client.server - c.t); }
  drop(seat: Seat, n: number): void { this.hands[seat].drop(n); }
  /** Yeni raunt ya da hazırlık: eski büyüler söner, iki beden yerine konur. */
  stand({ field, surface }: ArenaPlan, meeting: boolean): void {
    this.clear(); this.second.view.dyed = 1;
    for (const s of SEATS) { const r = this.who(s); if (!r) { this.at(s).show(false); continue; } const { x, z, yaw } = meeting ? field.meet(s) : field.spawn(s); this.at(s).place(x, surface.heightAt(x, z), z, yaw); this.dress(s); }
  }
  step(dt: number, meeting: boolean): void {
    const { client, hands } = this, { own, track } = client;
    for (const s of SEATS) { const p = this.at(s), way = s ? track : own; if (meeting) p.rest(dt); else p.follow(way, client.server, dt); }
    for (const s of SEATS) hands[s].update(dt, this.at(s).alive ? (s ? track : own).latest : null);
  }
  clear(): void { for (const h of this.hands) h.clear(); }
  /** İzleme bitti; gövde sonraki izleyişe kalır. */
  leave(): void { this.clear(); this.first.show(false); }
  dispose(): void { this.gone = true; this.clear(); this.first.dispose(); }
}
