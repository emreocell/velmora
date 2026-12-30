/** Bir noktadan asılı küçük süs: sarkaç, çan, püskül. Ucu dünyada hesaplanır, gövdesi ona yönelir. */
import { Quaternion, Vector3, type Object3D } from 'three';

const GRAVITY = 9.8, LONGEST = 1 / 50, FIRST = new Vector3(0, -1, 0);

export interface Hang { /** Ağırlık merkezinin uzaklığı, m. */ length: number; /** Sönüm ve havaya tutunma, 1/sn. */ damping: number; drag: number; /** Dinlenme yönünden en çok sapma, rad. */ most: number }

export class Dangle {
  private readonly tip = new Vector3(); private readonly speed = new Vector3(); private readonly last = new Vector3();
  private fresh = true;
  /** `node`, asıldığı kemiğin çocuğudur; dinlenirken -y dünyada aşağı bakar. */
  constructor(private readonly node: Object3D, private readonly hang: Hang) {}
  reset(): void { this.fresh = true; }

  update(dt: number, air: Vector3): void {
    const { tip, speed, last, hang, node } = this; node.parent!.getWorldQuaternion(parent); at.copy(node.position).applyMatrix4(node.parent!.matrixWorld);
    if (this.fresh || at.distanceToSquared(last) > 4) { tip.copy(at).y -= hang.length; speed.set(0, 0, 0); this.fresh = false; }
    last.copy(at);
    for (let left = Math.min(dt, 0.1); left > 1e-5; left -= LONGEST) {
      const h = Math.min(left, LONGEST);
      speed.multiplyScalar(Math.exp(-hang.damping * h)).addScaledVector(air, hang.drag * h); speed.y -= GRAVITY * h; from.copy(tip); tip.addScaledVector(speed, h);
      way.subVectors(tip, at).normalize(); const bend = way.angleTo(FIRST); if (bend > hang.most) way.lerp(FIRST, 1 - hang.most / bend).normalize();
      tip.copy(at).addScaledVector(way, hang.length); speed.subVectors(tip, from).divideScalar(h);
    }
    way.subVectors(tip, at).normalize().applyQuaternion(back.copy(parent).invert()); node.quaternion.setFromUnitVectors(FIRST, way);
  }
}
const at = new Vector3(), way = new Vector3(), from = new Vector3(), parent = new Quaternion(), back = new Quaternion();
