export const STEP = 1 / 60;
/** Bundan uzun kareler kırpılır: sekme geri gelince dünya sıçramasın. */
export const MAX_FRAME = 0.05;
/** Yuvarlama yüzünden bir karede 0, sonrakinde 2 adım atılmasını önler. */
const EPSILON = 1e-7;

/** Gerçek kare süresini sabit adımlara böler. `alpha`, çizimde önceki ve şimdiki adım arasındaki yer. */
export class FixedClock {
  time = 0;
  alpha = 0;
  private rest = 0;

  advance(dt: number, step: (dt: number, time: number) => void): void {
    this.rest += Math.min(dt, MAX_FRAME);
    while (this.rest >= STEP - EPSILON) {
      this.rest -= STEP;
      this.time += STEP;
      step(STEP, this.time);
    }
    this.alpha = Math.max(0, this.rest / STEP);
  }

  reset(): void { this.time = this.alpha = this.rest = 0; }
}
