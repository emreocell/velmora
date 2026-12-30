/** Kameranın nalla birlikte salınışı: eyerin inip kalkışı, her basışın küçük tokmağı, iniş ve sıçrayışın vurgusu. */
import { clamp, ease, lerp, smooth, Spring } from '../maths';
import type { Beat } from './hooves';
import { SWAY as S } from './tuning';

export class Sway {
  /** Kameraya eklenen yükseklik, m, ve yatış, rad; ayarla çarpılmadan önce. */ y = 0;
  roll = 0;
  private readonly drop = new Spring(0, S.hertz, S.damping);
  private readonly tilt = new Spring(0, S.rollHertz, 1);
  private carried = 0;

  /** Nal yere bastı; `quick` 0..1 hızdır. */
  strike(b: Beat, quick: number): void {
    this.drop.velocity -= S.knock * b.gain * lerp(S.least, 1, quick);
    this.tilt.velocity += S.lean * Math.sign(b.side) * b.gain * quick;
  }
  /** Sıçrayış yukarı, iniş aşağı iter. */
  jolt(power: number): void { this.drop.velocity = clamp(this.drop.velocity + power, -S.most, S.most); }

  update(dt: number, share: number, bounce: number, speed: number): void {
    this.carried = lerp(this.carried, clamp(bounce, -S.bounceMost, S.bounceMost) * S.bounce * smooth(S.from, S.to, speed), ease(S.follow, dt));
    this.y = (this.carried + this.drop.step(0, dt)) * share;
    this.roll = this.tilt.step(0, dt) * share;
  }
}
