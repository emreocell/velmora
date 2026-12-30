/** Yüzün canlılığı: ifade, göz kırpma, bakışın sıçraması, hece hece konuşma. Her parça kendi yayıyla oynar. */
import { Vector3, Vector4 } from 'three';
import type { Rng } from '../../contracts';
import { clamp, ease, lerp } from '../maths';

export type Expression = 'calm' | 'smile' | 'determined' | 'surprised' | 'joy' | 'effort' | 'pain';
interface Look { /** Göz açıklığı, gülen kısılma, kapak kavisi. */ open: number; squint: number; arch: number; /** Kaş: kalkış, iç ucun inişi, çatılma. */ raise: number; angle: number; knit: number; /** Ağız: açıklık, en, gülümseme, diş. */ mouth: number; wide: number; smile: number; teeth: number; pupil: number }
const CALM: Look = { open: 1, squint: 0, arch: 1, raise: 0, angle: 0, knit: 0, mouth: 0, wide: 1, smile: 0.72, teeth: 0, pupil: 1 };
/** Diş payı: bu kadarında yalnız üst sıra görünür, 1'de dişler sıkılıdır. */
const UPPER_TEETH = 0.55;
const LOOKS: Record<Expression, Look> = {
  calm: CALM, smile: { ...CALM, squint: 0.26, raise: 0.3, smile: 1.5, wide: 1.14 }, joy: { ...CALM, open: 0.16, squint: 1, raise: 0.65, smile: 1.5, mouth: 0.72, wide: 1.12, teeth: UPPER_TEETH },
  determined: { ...CALM, open: 0.86, squint: 0.12, raise: -0.32, angle: 0.95, knit: 0.8, smile: -0.35, wide: 0.92 }, surprised: { ...CALM, open: 1.04, arch: 1.12, raise: 1, smile: 0, mouth: 0.54, wide: 0.49, pupil: 0.78 },
  effort: { ...CALM, open: 0.74, squint: 0.24, raise: -0.45, angle: 1.15, knit: 1, mouth: 0.42, wide: 1.06, smile: -0.4, teeth: 1 }, pain: { ...CALM, open: 0.1, squint: 0.52, raise: -0.5, angle: 0.9, knit: 1, mouth: 0.36, wide: 1.1, smile: -0.8, teeth: 1 },
};
const KEYS = Object.keys(CALM) as (keyof Look)[];
/** Kırpma: kapanış, kapalı kalış, açılış (sn); iki kırpma arası; art arda ikinci kırpmanın payı. */
const BLINK = { shut: 0.055, hold: 0.035, rise: 0.11, from: 1.5, to: 4.6, twice: 0.18 };
/** Bakışın sıçraması: süreleri (sn), genişliği (m), hızı (1/sn). */
const DART = { from: 0.5, to: 2.6, x: 0.0021, y: 0.0010, rate: 42 };
/** Bakılan açı bu katla (m/rad) gözü kaydırır; en çok `most`. */
const TURN = { x: 0.0075, y: 0.006, most: 0.0052 };
/** Hecenin süresi (sn), susma payı, hızı; açılan ağızda gülümsemenin sönmesi. */
const SPEECH = { from: 0.075, to: 0.15, pause: 0.16, rate: 24, relax: 0.75 }, SETTLE = 11;

export class Face {
  expression: Expression = 'calm'; talking = false;
  /** Bakış açısı, başa göre: x sağa, y yukarı, rad. */ readonly aim = { x: 0, y: 0 };
  readonly uniforms = { uEyes: { value: new Vector4(1, 1, 0, 1) }, uGaze: { value: new Vector3(0, 0, 1) }, uBrow: { value: new Vector4() }, uMouth: { value: new Vector4(0, 1, 0.7, 0) } };
  private readonly now: Look = { ...CALM };
  private clock = 0; private blinkAt = 1.4; private dartAt = 0; private syllableAt = 0; private painUntil = -1; private effortUntil = -1;
  private dartX = 0; private dartY = 0; private x = 0; private y = 0; private said = 0; private saidWide = 1; private voice = 0; private voiceWide = 1; private accent = 0;
  constructor(private readonly rng: Rng) {}
  pain(seconds: number): void { this.painUntil = this.clock + seconds; }
  strain(seconds: number): void { this.effortUntil = this.clock + seconds; }
  reset(): void { this.clock = this.dartAt = this.syllableAt = 0; this.blinkAt = 1.4; this.painUntil = this.effortUntil = -1; Object.assign(this.now, LOOKS[this.expression]); }

  update(dt: number): void {
    if (dt < 0) return;
    const { rng, now, uniforms: { uEyes, uGaze, uBrow, uMouth } } = this; this.clock += dt;
    const want = LOOKS[this.clock < this.painUntil ? 'pain' : this.clock < this.effortUntil ? 'effort' : this.expression], k = ease(SETTLE, dt);
    for (const key of KEYS) now[key] = lerp(now[key], want[key], k);
    if (this.talking) {
      if (this.clock >= this.syllableAt) {
        const rest = rng.range(0, 1) < SPEECH.pause; this.said = rest ? 0.02 : rng.range(0.18, 0.78); this.saidWide = rng.range(0.74, 1.08); if (this.said > 0.6) this.accent = 1;
        this.syllableAt = this.clock + rng.range(SPEECH.from, SPEECH.to) * (rest ? 1.8 : 1);
      }
    } else { this.said = 0; this.saidWide = 1; }
    const s = ease(SPEECH.rate, dt); this.voice = lerp(this.voice, this.said, s); this.voiceWide = lerp(this.voiceWide, this.saidWide, s); this.accent = lerp(this.accent, 0, ease(5, dt));
    if (this.clock >= this.dartAt) { this.dartAt = this.clock + rng.range(DART.from, DART.to); this.dartX = rng.range(-1, 1) * DART.x; this.dartY = rng.range(-1, 0.7) * DART.y; if (this.blinkAt - this.clock > 0.8 && rng.range(0, 1) < 0.22) this.blinkAt = this.clock; }
    const g = ease(DART.rate, dt), { most } = TURN; this.x = lerp(this.x, clamp(this.aim.x * TURN.x, -most, most) + this.dartX, g); this.y = lerp(this.y, clamp(this.aim.y * TURN.y, -most, most * 0.6) + this.dartY, g);
    const open = now.open * (1 - this.blink());
    uEyes.value.set(open, open, now.squint, now.arch); uGaze.value.set(this.x, this.y, now.pupil);
    uBrow.value.set(now.raise + this.accent * 0.35, now.raise + this.accent * 0.28, now.angle, now.knit); uMouth.value.set(Math.min(1, now.mouth + this.voice), now.wide * this.voiceWide, now.smile * (1 - SPEECH.relax * this.voice), Math.max(now.teeth, UPPER_TEETH * Math.min(1, this.voice * 3)));
  }
  private blink(): number {
    const t = this.clock - this.blinkAt; if (t < 0) return 0; const { shut, hold, rise } = BLINK;
    if (t < shut) return t / shut; if (t < shut + hold) return 1; if (t < shut + hold + rise) return 1 - (t - shut - hold) / rise;
    this.blinkAt = this.clock + (this.rng.range(0, 1) < BLINK.twice ? 0.09 : this.rng.range(BLINK.from, BLINK.to)); return 0;
  }
}
