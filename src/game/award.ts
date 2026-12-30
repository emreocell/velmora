/** Ödül anı: ışık iner, eski silah ışığa karışır, yenisi havada çizilir, kahraman onu alıp kaldırır; kamera bir tur atar. İstenince kalanı o karede biter. */
import { Vector3 } from 'three';
import type { GameContext, Weapon } from '../contracts';
import type { Player } from '../player';
import { smooth } from '../player/maths';
import { outfitAt } from '../player/outfits';
import type { Gift, GearTier } from '../story/rewards';
import type { Glow } from './glow';
import type { Orbit, Shot } from './orbit';
import type { Scene } from './scenes';
import type { Vitals } from './vitals';

/** Kahraman gövdesinin ödülle ilgili yüzü; yer tutucu gövdede yoktur. */
export interface GearBody {
  rank?(w: Weapon, tier: GearTier): Promise<void>;
  reveal?(w: Weapon, share: number): void;
  prepare?(gift: Gift, tier: GearTier): Promise<void>;
  present?(w: Weapon | null): void;
  offer?(w: Weapon | null): void;
}
export interface AwardHost { ctx: GameContext; player: Player; vitals: Vitals; orbit: Orbit; glow: Glow; /** Adı ve özelliği yazılır. */ announce(): void }

/** Sahnenin anları, sn. */
const T = { fade: 0.25, draw: 0.35, dress: 0.5, drawn: 1.35, take: 1.4, strike: 1.8, leave: 2.7, end: 3.4 };
/** Kamera: öne varış; dururken ağır sürüklenme, rad; turun geri kalanı `leave` ile `end` arasında. */
const ARRIVE = 1.2, DRIFT = 0.55, ASIDE = 0.45;
/** Gerilen yay önden incecik kalır ve yüzü örter: göğsün baktığı sağ yandan görülür, rad. */
const BOW_ASIDE = 1.35;
/** Hareket azaltılınca tur atılmaz: kamera yan öne gelir, orada durur, aynı yoldan döner, rad. */
const CALM_ASIDE = 0.9;
const RATE = { in: 3.4, out: 7 };
const SHOTS: Record<Gift, Omit<Shot, 'turn' | 'side' | 'up'>> = {
  sword: { distance: 3.2, height: 1.25, lift: 0.12, fov: 42 }, staff: { distance: 3.7, height: 1.2, lift: 0.12, fov: 42 },
  bow: { distance: 3.2, height: 1.15, lift: -0.1, fov: 42 }, cape: { distance: 4, height: 1.05, lift: -0.15, fov: 42 },
};
const DUSK = 0.34, BURST = { radius: 8, amount: 2.4, seconds: 1.4 }, PUNCH = { fov: -5, seconds: 0.5 };
const TAU = Math.PI * 2;

export class Award implements Scene {
  readonly kind = 'award';
  private age = 0;
  private dark = 0;
  private turn = 0;
  private due = 0;
  private readonly ahead = new Vector3();
  private readonly cues: readonly { at: number; run(): void }[];

  constructor(private readonly host: AwardHost, readonly gift: Gift, readonly tier: GearTier) {
    const { player, orbit, glow, ctx } = host, { yaw } = player.motion, at = player.position;
    this.ahead.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    Object.assign(orbit.shot, SHOTS[gift], { turn: 0, side: 0, up: 0 });
    orbit.open(); orbit.wanted = 1; orbit.rate = RATE.in;
    this.turn = gift === 'bow' ? orbit.front(BOW_ASIDE, true) : orbit.front(player.rig.calm ? CALM_ASIDE : ASIDE);
    glow.open(at, gift, tier);
    ctx.audio.play('charge_full', { at });
    player.hold(null); this.gust();
    this.cues = gift === 'cape' ? this.robe() : this.arm(gift);
  }
  get done(): boolean { return this.age >= T.end; }
  get progress(): number { return Math.min(1, this.age / T.end); }
  /** Kalan her adım bu karede işler, kamera omuza döner. */
  skip(): void { this.age = Math.max(this.age, T.end); }

  update(dt: number): void {
    const { host: { player, orbit, glow }, cues, gift } = this;
    this.age += dt;
    while (this.due < cues.length && this.age >= cues[this.due]!.at) cues[this.due++]!.run();
    if (gift !== 'cape' && this.age < T.take) this.body.reveal?.(gift, this.age < T.draw ? 1 - smooth(0, T.fade, this.age) : smooth(T.draw, T.drawn, this.age));
    const { age } = this, out = smooth(T.leave, T.end, age), way = player.rig.calm ? 0 : Math.sign(this.turn), held = this.turn + way * DRIFT * smooth(ARRIVE * 0.6, T.leave, age), round = way * TAU;
    orbit.shot.turn = this.turn * smooth(0, ARRIVE, age) + (held - this.turn) * (1 - out) + (round - this.turn) * out;
    if (out > 0) { orbit.wanted = 0; orbit.rate = RATE.out; }
    this.dim(DUSK * smooth(0, 0.7, age) * (1 - out));
    glow.update(dt, this.ahead, smooth(0.05, 0.75, age), 1 - out);
  }
  dispose(): void {
    const { host: { orbit, glow }, gift, body } = this;
    body.present?.(null); body.offer?.(null);
    if (gift !== 'cape') body.reveal?.(gift, 1);
    this.dim(0); orbit.release(RATE.out); glow.close();
  }

  private get body(): GearBody { return this.host.player.body as GearBody; }
  private arm(w: Weapon): typeof this.cues {
    const { host: { player, vitals, announce } } = this;
    return [
      { at: T.fade, run: () => { this.body.offer?.(w); void this.body.rank?.(w, this.tier).catch(() => undefined); } },
      { at: T.take, run: () => { vitals.weapon = w; this.body.reveal?.(w, 1); this.body.offer?.(null); player.hold(w); this.body.present?.(w); } },
      { at: T.strike, run: () => { this.strike(); announce(); } },
      { at: T.leave, run: () => this.body.present?.(null) },
    ];
  }
  private robe(): typeof this.cues {
    const { host: { player, vitals, announce } } = this;
    return [
      { at: T.dress, run: () => { void player.dress(outfitAt(this.tier)).catch(() => undefined); this.gust(); } },
      { at: T.take, run: () => { player.hold(vitals.weapon); this.body.present?.(vitals.weapon); } },
      { at: T.strike, run: () => { this.strike(); announce(); } },
      { at: T.leave, run: () => this.body.present?.(null) },
    ];
  }
  private strike(): void {
    const { ctx, player } = this.host;
    ctx.audio.play('ui_done', { at: player.position });
    ctx.cameraFx.punch(PUNCH.fov, PUNCH.seconds);
    this.gust();
  }
  private gust(): void { const { atmosphere } = this.host.ctx, { x, z } = this.host.player.position; atmosphere.impulse(x, z, BURST.radius, BURST.amount, BURST.seconds); }
  /** Başka karartmaya eklenir, bitince geri alınır. */
  private dim(amount: number): void { const { atmosphere } = this.host.ctx; atmosphere.darken = Math.max(0, atmosphere.darken + amount - this.dark); this.dark = amount; }
}
