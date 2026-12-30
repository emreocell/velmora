/** Dururken canlılık: nefes, ağırlığın bacaktan bacağa geçişi, omuz ve başın küçük kıpırtısı, bakışın gezinmesi. Klibin üstüne biner. */
import type { Rng } from '../../contracts';
import { clamp, ease, lerp, smooth } from '../maths';
import type { Skeleton } from './skeleton';
import type { Face } from './face';
import { breathing } from './paint';

/** Nefes: dinginken ve koşudan sonra sayısı (1/sn) ile derinliği; soluklanma süresi, sn. */
const BREATH = { calm: 0.24, hard: 0.62, chest: 0.0042, deep: 1.9, rest: 5, raise: 0.020, lift: 0.028 };
/** Bakış: kalış süresi (sn), genişliği (rad), gözün ve başın payı ile hızı. Göz önce gider, baş izler. */
const GAZE = { from: 1.6, to: 4.8, yaw: 0.5, pitch: 0.14, eye: 1, head: 0.42, rate: 3.6 };

export interface Doing { /** Boşta duruyor. */ still: boolean; /** Tek seferlik hamle oynuyor. */ effort: boolean; speed: number }

export class Life {
  private clock = 0; private wind = 0; private yaw = 0; private pitch = 0; private toYaw = 0; private toPitch = 0; private nextAt = 1.2; private calm = 0;
  constructor(private readonly rng: Rng) {}
  /** Bakılacak nokta dışarıdan verilirse (başa göre açı) gezinme durur. */ focus: { yaw: number; pitch: number } | null = null;

  update(dt: number, body: Skeleton, face: Face, doing: Doing): void {
    this.wind = lerp(this.wind, smooth(2.5, 6.5, doing.speed), ease(doing.speed > 2.5 ? 0.6 : 1 / BREATH.rest, dt));
    this.clock += dt * lerp(BREATH.calm, BREATH.hard, this.wind); const wave = Math.sin(this.clock * Math.PI * 2), air = 0.5 + 0.5 * (wave - 0.18 * Math.sin(this.clock * Math.PI * 4)), depth = lerp(1, BREATH.deep, this.wind);
    breathing.value = BREATH.chest * depth * air; this.calm = lerp(this.calm, doing.still ? 1 : 0.35, ease(4, dt));
    const rise = (air - 0.5) * depth * this.calm; body.turn('chest', BREATH.lift * rise, 0, 0); body.turn('neck', -BREATH.lift * 0.8 * rise, 0, 0); body.turn('clav_r', 0, 0, BREATH.raise * rise); body.turn('clav_l', 0, 0, -BREATH.raise * rise);
    this.gaze(dt, body, face, doing.still);
  }
  private gaze(dt: number, body: Skeleton, face: Face, still: boolean): void {
    if (this.focus) { this.toYaw = this.focus.yaw; this.toPitch = this.focus.pitch; }
    else if (!still) this.toYaw = this.toPitch = 0;
    else if ((this.nextAt -= dt) <= 0) { const home = this.rng.range(0, 1) < 0.45; this.nextAt = this.rng.range(GAZE.from, GAZE.to); this.toYaw = home ? 0 : this.rng.range(-1, 1) * GAZE.yaw; this.toPitch = home ? 0 : this.rng.range(-1, 1) * GAZE.pitch; }
    const k = ease(GAZE.rate, dt); this.yaw = lerp(this.yaw, this.toYaw * GAZE.head, k); this.pitch = lerp(this.pitch, this.toPitch * GAZE.head, k);
    body.turn('neck', this.pitch * 0.4, this.yaw * 0.4, 0); body.turn('head', this.pitch * 0.6, this.yaw * 0.6, 0);
    face.aim.x = clamp(-(this.toYaw - this.yaw), -0.7, 0.7) * GAZE.eye; face.aim.y = clamp(this.toPitch - this.pitch, -0.5, 0.5) * GAZE.eye;
  }
}
