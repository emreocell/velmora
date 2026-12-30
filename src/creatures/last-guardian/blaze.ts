import * as T from 'three';
import { smooth } from '../koruyucu/encounter';
import type { Zone } from '../koruyucu/zones';
import { Flame, KNOTS, Pyres } from './flames';

const aim = new T.Vector3();
/** Ejderin bütün alevleri: ağızdan çıkan soluk, iki halka, yanan yerler. */
export class Blaze {
  readonly hoops: readonly [Flame, Flame];
  private readonly jet: Flame;
  private readonly pyres: Pyres;

  constructor(scene: T.Scene) {
    this.jet = new Flame(scene, new T.Vector2(0.55, 2.6));
    this.hoops = [new Flame(scene, new T.Vector2(1.5, 1.5), true), new Flame(scene, new T.Vector2(1.5, 1.5), true)];
    this.pyres = new Pyres(scene, 120);
  }
  clear(): void { this.jet.show = this.hoops[0].show = this.hoops[1].show = 0; }
  /** Ağız ile yer arasında alev; yere değince ileri `spread` m yayılır. */
  stream(mouth: T.Vector3, spot: T.Vector3, k: number, spread: number): void {
    const { path } = this.jet;
    aim.subVectors(spot, mouth).setY(0).normalize();
    for (let i = 0; i < KNOTS; i++) {
      const u = i / (KNOTS - 1), fall = Math.min(1, u / 0.72), out = Math.max(0, u - 0.72) / 0.28;
      path[i]!.lerpVectors(mouth, spot, fall);
      path[i]!.y += 1.1 * Math.sin(Math.PI * fall) + (fall === 1 ? 0.5 + 0.4 * out : 0);
      path[i]!.addScaledVector(aim, out * spread);
    }
    this.jet.span.set(0, Math.min(1, k * 1.4));
  }
  update(dt: number, time: number, blazing: boolean, first: boolean, second: boolean, live: readonly Zone[]): void {
    const { jet, hoops, pyres } = this;
    jet.show = T.MathUtils.damp(jet.show, blazing ? 1 : 0, blazing ? 16 : 7, dt);
    jet.update(time);
    for (const i of [0, 1] as const) {
      const on = i ? second : first;
      hoops[i].show = T.MathUtils.damp(hoops[i].show, on ? 1 : 0, on ? 12 : 8, dt);
      hoops[i].update(time);
    }
    pyres.begin();
    live.forEach((z) => {
      const k = smooth(z.age, z.warn * 0.7, z.warn + 0.2) * (1 - smooth(z.age, z.life - 0.7, z.life));
      for (let j = 0; j < 3; j++) { const a = j * 2.1 + z.at.x * 3, r = z.radius * 0.5; pyres.add(z.at.x + Math.sin(a) * r, z.at.y, z.at.z + Math.cos(a) * r, z.radius * 0.85, z.radius * (1.5 + 0.7 * Math.sin(a * 5) ** 2), k, (z.at.z + j * 3.7) % 23); }
    });
    pyres.end(time);
  }
  dispose(): void { for (const x of [this.jet, ...this.hoops, this.pyres]) x.dispose(); }
}
