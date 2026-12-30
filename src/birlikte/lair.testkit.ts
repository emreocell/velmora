/** Sınama: gerçek koruyucular düz zeminde. Ev sahibinin dünyası, konuğun dünyası ve aradaki kötü hat. */
import { Vector3 } from 'three';
import type { Combatant, Damage, Element } from '../contracts';
import { createRng } from '../core/rng';
import { flatland } from '../creatures/koruyucu/testkit';
import { CliffCrane } from '../creatures/cliff-crane';
import { FrostStag } from '../creatures/frost-stag';
import type { Guardian } from '../creatures/koruyucu/encounter';
import { LastGuardian } from '../creatures/last-guardian';
import { RootMother } from '../creatures/root-mother';
import { Sentinel } from '../creatures/sentinel';
import { GuardianFoe } from '../game/guardian';
import type { Pack } from './keeper';
import type { Kind } from './protocol';

export const MODELS: Record<Kind, () => Guardian> = { 'cliff-crane': () => new CliffCrane(), 'frost-stag': () => new FrostStag(), 'root-mother': () => new RootMother(), 'stone-sentinel': () => new Sentinel(), 'last-guardian-storm': () => new LastGuardian() };
export interface Fighter extends Combatant { readonly position: Vector3; alive: boolean; steered?: boolean; took: Damage[] }

export class World {
  readonly land = flatland();
  readonly fighters: Fighter[] = [];
  readonly heard: { name: string; at: number }[] = [];
  pack!: Pack;
  time = 0;
  /** `mine` bu ekranın kahramanı; ötekiler uzaktan sürülür. */
  constructor(n: number, readonly mine: number) {
    for (let i = 0; i < n; i++) {
      const took: Damage[] = [], f: Fighter = { id: `kahraman${i}`, team: 'player', position: new Vector3(), radius: 0.4, height: 1.7, hp: 100, maxHp: 100, alive: true, steered: i !== mine, took, hit: (d) => { took.push({ ...d }); } };
      this.fighters.push(f); this.land.ctx.combat.register(f);
    }
    const { play } = this.land.ctx.audio; this.land.ctx.audio.play = (name, o) => { this.heard.push({ name, at: this.time }); return play(name, o); };
  }
  async raise(kind: Kind): Promise<void> {
    const model = MODELS[kind](), foe = new GuardianFoe(this.land.ctx, model);
    foe.wake(kind, new Vector3(), 0, false, 1); await foe.prepare(); this.pack = { foe, model };
  }
}
/** Sıralı ve gecikmeli hat: kaybolan ileti arkasındakileri bekletir. */
export class Pipe<M> {
  private readonly box: { m: M; at: number }[] = [];
  private last = 0;
  constructor(private readonly rng = createRng(9), private readonly delay = 0.08, private readonly jitter = 0.02, private readonly loss = 0.02) {}
  send(m: M, now: number): void { let at = now + this.delay + this.jitter * this.rng.next(); if (this.rng.next() < this.loss) at += 0.24; this.last = Math.max(this.last, at); this.box.push({ m: structuredClone(m), at: this.last }); }
  take(now: number, on: (m: M) => void): void { while (this.box.length && this.box[0]!.at <= now) on(this.box.shift()!.m); }
}
export const ELEMENTS: readonly (Element | null)[] = [null, 'fire', null, 'frost', 'storm', null, 'wind'];
