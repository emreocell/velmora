import { Color } from 'three';
import type { Atmosphere } from '../contracts';

const FLASH_FADE = 9;
export const MAX_IMPULSES = 12;

export interface Impulse { x: number; z: number; radius: number; amount: number; seconds: number; age: number }

/** Değer taşıyan yalın gökyüzü durumu. Çizim tarafı okur; itmeler sabit havuzda döner. */
export class AirState implements Atmosphere {
  darken = 0;
  readonly tint = new Color(1, 1, 1);
  readonly gather = { x: 0, z: 0, amount: 0 };
  flash = 0;
  readonly wind = { x: 0.92, z: 0.39, strength: 0.7 };
  rain = 0;
  hour = 18.2;
  readonly impulses: Impulse[] = Array.from({ length: MAX_IMPULSES }, () => ({ x: 0, z: 0, radius: 1, amount: 0, seconds: 1, age: 1 }));
  private cursor = 0;

  impulse(x: number, z: number, radius: number, amount: number, seconds: number): void {
    Object.assign(this.impulses[this.cursor]!, { x, z, radius, amount, seconds, age: 0 });
    this.cursor = (this.cursor + 1) % MAX_IMPULSES;
  }
  /** İtmeleri ve çakmayı siler. */
  calm(): void { this.flash = this.cursor = 0; for (const i of this.impulses) i.age = i.seconds; }
  tick(dt: number): void {
    this.flash *= Math.exp(-FLASH_FADE * dt);
    for (const i of this.impulses) i.age = Math.min(i.seconds, i.age + dt);
  }
}
/** Şu anki itme gücü; süre sonunda sıfır. */
export const impulsePower = (i: Impulse): number => i.amount * (1 - i.age / i.seconds) ** 2;
