/** Atın yere değdiği her an: nalın sesi, tozu, halkası, çiçeği; sıçrayış ve iniş. */
import { Vector3 } from 'three';
import type { GameContext } from '../../contracts';
import type { Steed } from '../../creatures/at';
import type { SteedFx } from '../../fx/steed';
import { clamp, lerp, smooth } from '../maths';
import type { Wake } from '../wake';
import type { Surface } from './footing';
import type { Gallop, Track } from './gallop';
import { Hooves, type Beat } from './hooves';
import { HOOF, POWERS, type SteedStage } from './tuning';

export interface Ground { ctx: GameContext; wake: Wake; track: Track; gallop: Gallop; footfall(at: Vector3, wet: boolean): Surface; /** Basış biniciye ve kameraya geçer. */ felt(b: Beat, quick: number): void; rng(): number }

/** Vuruşun yeğinliği bu hızlar arasında büyür, m/s. */
const TURF_DUST = 0.6;
/** Yumuşak ve sert basış arasındaki hızlar, m/s; nalın sesi yürüyüşte de ezginin altında kalmaz. */
export const PACE = { from: 5, to: 24 }, LOUD = { walk: 0.85, gallop: 1.05 };
/** Dört nal birden iner: vuruşlar bu aralıkla art arda duyulur, sn. */
const LANDING = [0, 0.05, 0.12] as const;
const hoof = new Vector3(), drift = new Vector3();

export class Tread {
  fx: SteedFx | null = null;
  /** Görünen basamak: izin rengini seçer. */ shown: SteedStage = 1;
  private readonly hooves = new Hooves();
  private bloomed = 0;

  constructor(private readonly on: Ground) {}

  /** Kare başına, at çizildikten sonra. */
  update(steed: Steed): void { this.hooves.update(steed.current, steed.contacts, this.strike); }

  private readonly strike = (b: Beat): void => {
    const { gallop: g, ctx, track, wake, rng } = this.on, sin = Math.sin(g.yaw), cos = Math.cos(g.yaw), quick = smooth(PACE.from, PACE.to, g.speed);
    if (g.airborne) return;
    hoof.set(g.pos.x - sin * b.fore + cos * b.side, g.pos.y, g.pos.z - cos * b.fore - sin * b.side);
    const wet = g.onWater || g.wet > 0.05, on = this.on.footfall(hoof, wet);
    ctx.audio.play(`hoof_${on}`, { at: hoof, gain: b.gain * lerp(LOUD.walk, LOUD.gallop, quick), rate: lerp(1.05, 0.95, quick) * lerp(0.96, 1.04, rng()) });
    this.on.felt(b, quick);
    drift.copy(g.vel).multiplyScalar(wet ? 0.45 : 0.2);
    if (wet) hoof.y = Math.max(g.pos.y, track.waterAt(hoof.x, hoof.z));
    const turf = on === 'grass';
    if (g.speed > 3) {
      if (wet) wake.burst('spray', 3 + Math.round(5 * quick), hoof, 1.5, 1.6 + 1.8 * quick, drift, 0.7);
      else wake.burst('dust', turf ? 1 : 1 + Math.round(2 * quick), hoof, 0.9, 0.5 + 0.7 * quick, drift, (0.75 + 0.6 * quick) * (turf ? TURF_DUST : 1));
    }
    if (turf && quick > 0.05) wake.burst('grass', 1 + Math.round(2 * quick), hoof, 1.6, 2.6, drift);
    if (g.onWater) this.fx?.ring(hoof.x, hoof.y, hoof.z, lerp(0.5, HOOF.ring, quick), this.shown);
    else if (g.stage >= POWERS.bloom && turf && (this.bloomed += b.gain) > HOOF.flower) { this.bloomed = 0; this.fx?.flower(hoof.x + sin * 0.8 + (rng() - 0.5) * 0.9, hoof.y, hoof.z + cos * 0.8 + (rng() - 0.5) * 0.9, this.shown); }
    if (quick > 0.05) ctx.atmosphere.impulse(hoof.x, hoof.z, 1.5 + 1.2 * quick, 0.7 + 0.6 * quick, 0.6);
  };

  leap(): void {
    const { gallop: { pos, vel }, wake } = this.on;
    this.say('jump', 0.9, 0.7); this.say('dash', 0.35, 0.8);
    wake.burst('dust', 9, pos, 1.8, 1, drift.copy(vel).multiplyScalar(0.15), 1);
    if (this.shown >= POWERS.waterRun) this.fx?.burst(pos, 10, this.shown);
  }
  /** `ridden`: kamera yalnız biniciyi sarsar. */
  land(speed: number, ridden: boolean): void {
    const { ctx, wake, gallop: { pos, vel, onWater } } = this.on, hard = clamp(speed / 12, 0.3, 1.2);
    const hoofs = `hoof_${this.on.footfall(pos, onWater)}`;
    for (const delay of LANDING) ctx.audio.play(hoofs, { at: pos, gain: 0.7 + 0.6 * hard, rate: 0.92 + delay, delay });
    wake.burst(onWater ? 'spray' : 'dust', 8 + Math.round(10 * hard), pos, 2.4, 1.2 + hard, drift.copy(vel).multiplyScalar(0.3), 1);
    ctx.atmosphere.impulse(pos.x, pos.z, 3.4, 0.9 * hard, 0.7);
    if (hard > 0.8 && ridden) ctx.cameraFx.shake(0.18 * hard, 0.25);
  }
  private say(id: string, gain: number, rate: number): void { this.on.ctx.audio.play(id, { at: this.on.gallop.pos, gain, rate }); }
}
