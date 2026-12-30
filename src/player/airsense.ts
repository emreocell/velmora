import { Vector3 } from 'three';
import type { Damage, GameContext } from '../contracts';
import type { BodyView } from './figure';
import { clamp, ease, lerp, smooth } from './maths';
import type { BreathStage, HeroMotion } from './motion';
import { WingTips } from './tips';
import { BREATH, FLY } from './tuning';
import type { Wake } from './wake';

type Voice = (id: string, gain?: number, rate?: number) => void;
/** Çekişin sesi, mercek vuruşu ve ardında açılan sis. */
const PULL = { gain: 0.9, rate: 1.12, punch: 9, seconds: 0.8, mist: 14, spread: 14, size: 0.4, left: -0.12 };
/** Son çeyrekte soluk sesi: aralığı ve perdesi soluk bittikçe kısalır, kalınlaşır. */
const PANT = { slow: 1.7, quick: 0.75, gain: 0.55, high: 0.82, low: 0.6 };
const SHARP = { punch: 7, seconds: 0.45, mist: 9 };
const STAGE: Record<BreathStage, readonly [id: string, gain: number, rate: number]> = { low: ['fly_flap', 0.7, 0.78], out: ['fly_stop', 1, 0.72], back: ['charge_ready', 0.7, 1.1], short: ['fly_stop', 0.45, 1.35] };
/** Duruşların bedene geçişi, 1/sn. */
const SHIFT = { sail: 2.6, weary: 4.5, flare: 4.6 };
/** Konuşa hazırlanan yükseklik ve hız: uçak gibi burnu kaldırır. */
const FLARE = { high: 2.4, low: 1.1, fast: 11, slow: 6 };
/** Tükenen asanın titremesi (rad) ve iki sıklığı; ışığın kalan payı. */
const TREMBLE = { roll: 0.06, pitch: 0.035, a: 31, b: 19.3 }, EMBER = 0.08, DIM = 0.55;

/** Uçuşun soluğunu duyurur ve gösterir: çekiş, yorgunluk, toparlanma, tam zamanında kaçış, kanat ucu izi. */
export class AirSense {
  readonly tips: WingTips;
  private sail = 0;
  private weary = 0;
  private flare = 0;
  private pant = 0;
  private repaid = false;
  private hitAge = Infinity;

  constructor(private readonly motion: HeroMotion, private readonly ctx: GameContext, private readonly wake: Wake, private readonly say: Voice) { this.tips = new WingTips(ctx.camera); }

  pull(share: number): void {
    this.say('fly_boost', PULL.gain * share, PULL.rate);
    this.ctx.cameraFx.punch(PULL.punch * share, PULL.seconds);
    this.wake.burst('mist', Math.round(PULL.mist * share), this.motion.pos, PULL.spread, 0.6, drift.copy(this.motion.vel).multiplyScalar(PULL.left), PULL.size);
  }
  breath(stage: BreathStage): void {
    this.say(...STAGE[stage]);
    this.pant = PANT.slow;
    if (stage === 'out') this.say('poise_break', 0.35, 0.8);
  }
  /** Fıçının dokunulmaz anında gelen vuruş boşa gider; tam zamanındaysa bir kez soluk verir. */
  dodged(): boolean {
    const { motion: m } = this;
    if (!m.dodging) return false;
    if (m.sharp && !this.repaid) {
      this.repaid = true;
      m.lungs.give(BREATH.dodge);
      this.say('perfect_dodge');
      this.ctx.cameraFx.punch(SHARP.punch, SHARP.seconds);
      this.wake.burst('mist', SHARP.mist, m.pos, 3, 1, drift.copy(m.vel).multiplyScalar(0.2), 0.9);
    }
    return true;
  }
  /** İsabet eden büyü havadaki kahramana bir lokma soluk verir. */
  struck({ source, element }: Damage): void {
    if (this.motion.mode !== 'ride' || source !== 'player' || !element || this.hitAge < BREATH.hitEvery) return;
    this.hitAge = 0;
    this.motion.lungs.give(BREATH.hit);
  }

  update(dt: number, v: BodyView): void {
    const { motion: m } = this, riding = m.mode === 'ride';
    this.hitAge += dt;
    if (m.spinLeft === 0) this.repaid = false;
    this.sail = lerp(this.sail, riding && m.adrift ? 1 : 0, ease(SHIFT.sail, dt));
    this.weary = lerp(this.weary, riding && m.winded ? 1 : 0, ease(SHIFT.weary, dt));
    const near = riding && (m.settling || m.winded || m.braking) ? smooth(FLARE.high, FLARE.low, m.clearance) * smooth(FLARE.fast, FLARE.slow, m.speed) : 0;
    this.flare = lerp(this.flare, near, ease(SHIFT.flare, dt));
    this.show(v, riding);
    const { fatigue } = m.lungs;
    if (!riding || m.winded || fatigue === 0) { this.pant = 0; return; }
    if ((this.pant -= dt) > 0) return;
    this.pant = lerp(PANT.slow, PANT.quick, fatigue);
    this.say('fly_flap', PANT.gain * lerp(0.6, 1, fatigue), lerp(PANT.high, PANT.low, fatigue));
  }
  private show(v: BodyView, riding: boolean): void {
    const tired = riding ? this.motion.lungs.fatigue : 0, flicker = 0.5 + 0.3 * Math.sin(v.time * 27) + 0.2 * Math.sin(v.time * 43.7);
    v.sail = this.sail; v.weary = this.weary; v.flare = this.flare; v.sag = clamp(tired - this.weary, 0, 1); v.winded = riding && this.motion.winded;
    v.glow = lerp(1 - DIM * tired * lerp(1, flicker, 0.6), EMBER * 2 * flicker, this.weary);
    const shake = this.weary * (1 - this.flare) + 0.25 * v.sag;
    v.roll += TREMBLE.roll * shake * Math.sin(v.time * TREMBLE.a) * Math.sin(v.time * 3.1);
    v.pitch += TREMBLE.pitch * shake * Math.sin(v.time * TREMBLE.b);
  }
  reset(): void { this.sail = this.weary = this.flare = this.pant = 0; this.tips.reset(); }
  dispose(): void { this.tips.dispose(); }
}
const drift = new Vector3();
/** Hızlı sıyırışın yere işi: yakınlık ve hız birlikte büyütür, 0..1. */
export const sweep = (near: number, speed: number): number => near * smooth(FLY.cruise, FLY.max, speed);
