/** Dörtnalda atla kameranın arasına girecek gövdeyi önceden görür; kamera atın arkasına kayar, gövde yandan geçer. */
import { Vector3 } from 'three';
import type { CameraSubject, CameraWorld } from '../camera';
import { clamp, ease, lerp } from '../maths';
import { VEER as V } from './tuning';

const along = new Vector3(), from = new Vector3();

export class Veer {
  /** Kameranın sağına kayma, m. */ value = 0;
  private goal = 0;

  reset(): void { this.value = this.goal = 0; }

  /** `eye` kaymamış göz, `reach` kolun boyu. At gövdelere çarpmadan koştuğu için onun izi hep açıktır: göz oraya doğru kayar. */
  update(dt: number, world: CameraWorld, s: CameraSubject, eye: Vector3, yaw: number, reach: number): void {
    const speed = s.velocity.length(), sin = Math.sin(yaw), cos = Math.cos(yaw);
    along.copy(s.velocity).divideScalar(speed || 1);
    const behind = -(along.x * sin + along.z * cos), watching = (s.saddle ?? 0) > 0.5 && speed > V.from && behind > V.behind;
    this.goal = 0;
    if (watching) {
      const dx = s.position.x - eye.x, dz = s.position.z - eye.z, aside = dx * along.z - dz * along.x, side = clamp(-aside / behind, -V.most, V.most), far = speed * V.foresee + reach;
      let best = -1;
      for (const share of V.shares) {
        from.set(eye.x + cos * side * share, eye.y, eye.z - sin * side * share);
        const open = world.sweep(from, along, far, V.berth);
        if (open <= best) continue;
        best = open; this.goal = side * share;
        if (open >= far) break;
      }
    }
    this.value = lerp(this.value, this.goal, ease(Math.abs(this.goal) > Math.abs(this.value) ? V.out : V.home, dt));
  }
}
