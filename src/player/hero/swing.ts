/** Asılı parçalar: saç, kulak, başlık, çanta, tomar, kemer ucu. Uç kütlesi yayla gecikir; kemik dinlenme yönünden ucun sapması kadar döner. */
import { Matrix4, Quaternion, Vector3, type Object3D } from 'three';

interface Spec { bone: string; tip: [number, number, number]; /** 1/sn², 1/sn. */ stiffness: number; damping: number; drag: number; /** Yer çekiminin payı: asılı parçada tam, dik duran saçta sıfır. */ gravity: number; limit: number }
const SPECS: Spec[] = [
  { bone: 'hair_t', tip: [0.02, 0.055, 0.01], stiffness: 230, damping: 7, drag: 2.4, gravity: 0, limit: 0.7 }, { bone: 'hair_b', tip: [0, -0.07, 0.05], stiffness: 230, damping: 9, drag: 1.7, gravity: 0, limit: 0.40 },
  { bone: 'hair_r', tip: [0.05, -0.05, -0.01], stiffness: 250, damping: 9, drag: 1.5, gravity: 0, limit: 0.32 }, { bone: 'hair_l', tip: [-0.05, -0.05, -0.01], stiffness: 250, damping: 9, drag: 1.5, gravity: 0, limit: 0.32 },
  { bone: 'kulak_r', tip: [0.055, 0.02, 0.05], stiffness: 520, damping: 13, drag: 0.8, gravity: 0, limit: 0.24 }, { bone: 'kulak_l', tip: [-0.055, 0.02, 0.05], stiffness: 520, damping: 13, drag: 0.8, gravity: 0, limit: 0.24 },
  { bone: 'baslik', tip: [0, -0.07, 0.07], stiffness: 260, damping: 11, drag: 0.8, gravity: 0, limit: 0.26 },
  { bone: 'canta', tip: [0.012, -0.11, -0.03], stiffness: 62, damping: 5.2, drag: 0.25, gravity: 1, limit: 0.42 }, { bone: 'tomar', tip: [-0.05, -0.13, 0], stiffness: 150, damping: 8, drag: 0.3, gravity: 0.6, limit: 0.26 },
  { bone: 'kemer', tip: [-0.005, -0.1, -0.02], stiffness: 40, damping: 4.2, drag: 0.9, gravity: 1, limit: 0.75 }, { bone: 'bag', tip: [0.04, -0.2, 0.02], stiffness: 70, damping: 4.2, drag: 0.5, gravity: 0.5, limit: 0.5 },
];
const STEP = 1 / 120, MAX_STEPS = 8, MAX_JOLT = 90;

interface Tip { spec: Spec; bone: Object3D; rest: Vector3; length: number; pos: Vector3; vel: Vector3; anchor: Vector3; anchorVel: Vector3 }

export class Swing {
  private readonly tips: Tip[]; private fresh = true; private carry = 0;
  constructor(private readonly root: Object3D) { this.tips = SPECS.map((spec) => { const rest = new Vector3(...spec.tip); return { spec, bone: root.getObjectByName(spec.bone)!, rest, length: rest.length(), pos: new Vector3(), vel: new Vector3(), anchor: new Vector3(), anchorVel: new Vector3() }; }); }
  reset(): void { this.fresh = true; this.carry = 0; }

  /** Dünya matrisleri güncelken; `air`, `accel`, `down` kök uzayında. */
  update(dt: number, air: Vector3, accel: Vector3, down: Vector3, time: number): void {
    inv.copy(this.root.matrixWorld).invert(); this.carry = Math.min(this.carry + dt, STEP * MAX_STEPS);
    const steps = Math.floor(this.carry / STEP + 1e-6), safe = Math.max(dt, 1e-4); this.carry -= steps * STEP;
    for (const t of this.tips) {
      const { spec, bone } = t; local.multiplyMatrices(inv, bone.parent!.matrixWorld).decompose(tmp, parentQ, scale);
      anchor.copy(bone.position).applyMatrix4(local); restDir.copy(t.rest).applyQuaternion(parentQ);
      // asılı parça gövde eğilince dik sarkar
      if (spec.gravity) { const n = restDir.length(); restDir.addScaledVector(down, n * spec.gravity).setLength(n); }
      if (this.fresh) { t.pos.copy(restDir); t.vel.set(0, 0, 0); t.anchor.copy(anchor); t.anchorVel.set(0, 0, 0); }
      vel.subVectors(anchor, t.anchor).divideScalar(safe); jolt.subVectors(vel, t.anchorVel).divideScalar(safe).add(accel).clampLength(0, MAX_JOLT); t.anchor.copy(anchor); t.anchorVel.copy(vel);
      const gust = 1 + 0.4 * Math.sin(time * 3.1 + t.rest.x * 40) + 0.3 * Math.sin(time * 7.7 + t.rest.z * 60);
      for (let s = 0; s < steps; s++) {
        force.subVectors(restDir, t.pos).multiplyScalar(spec.stiffness).addScaledVector(t.vel, -spec.damping).sub(jolt).addScaledVector(tmp.subVectors(air, vel), spec.drag * gust);
        t.vel.addScaledVector(force, STEP); t.pos.addScaledVector(t.vel, STEP);
      }
      const from = tmp.copy(t.rest).applyQuaternion(parentQ).normalize(), to = force.copy(t.pos).normalize(), angle = from.angleTo(to);
      if (angle > spec.limit) { to.lerpVectors(from, to, spec.limit / angle).normalize(); t.pos.copy(to).multiplyScalar(t.length); t.vel.multiplyScalar(0.8); }
      delta.setFromUnitVectors(from, to); bone.quaternion.copy(parentQ).premultiply(delta).premultiply(parentQ.invert()).normalize();
      bone.updateWorldMatrix(false, true);
    }
    this.fresh = false;
  }
}
const inv = new Matrix4(), local = new Matrix4(), parentQ = new Quaternion(), delta = new Quaternion(), scale = new Vector3();
const tmp = new Vector3(), anchor = new Vector3(), restDir = new Vector3(), vel = new Vector3(), jolt = new Vector3(), force = new Vector3();
