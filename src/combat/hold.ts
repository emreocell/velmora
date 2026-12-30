/** Yükleme: basılı tuş iki kademede dolar. Saldırı ve büyü aynı düzeneği kullanır; ikisi bir arada yüklenmez. */
import type { Element, GameContext, SpellCast, SpellInstance } from '../contracts';
import type { Act } from './act';

export type HoldKey = 'attack' | Element;
/** Dolumun canlı hâli; sahne ve arayüz okur. */
export interface Load {
  /** Basıştan beri, sn; mana yetmezse kademenin eşiğinde durur */ time: number;
  tier: 0 | 1 | 2;
  /** İkinci kademe dolunca 1 */ share: number;
  /** Sıradaki kademe dolmuyor */ stalled: boolean;
  /** Dolmayışın nedeni mana değil, ustalık */ locked: boolean;
}
export interface HeldCast extends SpellCast { load: Load }

/** Duran dolum eşiğin bu kadar altında bekler, sn */
const SHORT = 1e-3;
const FREE = [0, 0] as const;
/** Ustalığın henüz açmadığı kademenin bedeli. */
export const SEALED = Infinity;

export const freshLoad = (): Load => ({ time: 0, tier: 0, share: 0, stalled: false, locked: false });
export const heldCast = (cast: SpellCast): HeldCast => Object.assign(cast, { load: freshLoad() });

/** Dolumu verilen süreye getirir. */
export const fill = (load: Load, time: number, marks: readonly [number, number], mana = Infinity, costs: readonly [number, number] = FREE): void => {
  load.tier = 0; load.stalled = load.locked = false;
  for (let i = 0; i < marks.length; i++) {
    if (time < marks[i]!) break;
    if (mana < costs[i]!) { time = marks[i]! - SHORT; load.stalled = true; load.locked = costs[i] === SEALED; break; }
    load.tier = (i + 1) as 1 | 2;
  }
  load.time = time; load.share = Math.min(1, time / marks[1]);
};

/** Sahnenin dolumu: oyunda tuşunki, tuşsuz yürütülen sahnede kendi saati. */
export const loadOf = (a: Act, marks: readonly [number, number]): ((t: number) => Load) => {
  const { load } = a.cast as Partial<HeldCast>; if (load) return () => load;
  const own = freshLoad(); return (t) => { fill(own, t, marks); return own; };
};

export class Hold {
  readonly fx: SpellInstance;

  constructor(readonly key: HoldKey, readonly cast: HeldCast, readonly marks: readonly [number, number], private since: number, private readonly costs: readonly [number, number], ctx: GameContext, scene: { cast(ctx: GameContext, cast: SpellCast): SpellInstance }) {
    this.fx = scene.cast(ctx, cast);
  }
  get load(): Load { return this.cast.load; }
  /** Büyü yüklemesiyse elementi, saldırıysa null. */
  get element(): Element | null { return this.key === 'attack' ? null : this.key; }

  update(now: number, mana: number): void { const { load } = this; fill(load, now - this.since, this.marks, mana, this.costs); if (load.stalled) this.since = now - load.time; }
}
