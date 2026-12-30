/** Uzun büyüde kamera geriye açılır; ağaçların yalnız gövdesi katı olduğundan taç araya girer. Büyü sürdükçe kahramanın ardındaki tacın önüne, yalnız kameranın değdiği yükseklikte bir perde konur. */
import * as THREE from 'three';
import type { Solid, SolidField } from '../../../../contracts';
import type { Part } from '../../../../fx/lanes';
import type { Act } from '../../../act';

/** Tacın payı, bakılan uzaklık, kameranın en az açıldığı yer, m */
const CROWN = 3;
const BACK = 12;
const CLOSEST = 1.8;
/** Gözün baktığı yükseklik; perdenin altı kahramanın başından yukarıdadır, bedene değmez */
const EYE = 1.42;
const HEM = 1.7;
/** İki yanda birden engel varsa ağaç değil duvardır: orada kamera zaten durur */
const BESIDE = 3;
const THIN = 0.1;
const HALF = { x: 3.5, z: 0.15, tall: 7 } as const;
const from = new THREE.Vector3(), back = new THREE.Vector3();

class EyeGuard implements Part {
  readonly object = new THREE.Group();
  private readonly pane: Solid = { x: 0, z: 0, bottom: 0, top: 0, halfX: HALF.x, halfZ: HALF.z, yaw: 0 };
  private field: SolidField | null = null;
  hang(field: SolidField, x: number, y: number, z: number, yaw: number): void { this.clear(); Object.assign(this.pane, { x, z, bottom: y + HEM, top: y + HALF.tall, yaw }); field.add(this.pane); this.field = field; }
  update(): void {}
  clear(): void { this.field?.remove(this.pane); this.field = null; }
  dispose(): void { this.clear(); this.object.removeFromParent(); }
}

/** Kahramanın ardındaki ağacın tacına kadar olan açıklık; ağaç yoksa `null`. */
export const crownBehind = (field: SolidField, hero: THREE.Vector3, dir: THREE.Vector3): number | null => {
  back.set(-dir.x, 0, -dir.z).normalize(); from.copy(hero).setY(hero.y + EYE);
  for (let r = CROWN; r >= 1; r--) {
    const met = field.raycast(from, back, BACK, r); if (met >= BACK) continue;
    const beside = (s: number): number => { from.set(hero.x + back.z * s, hero.y + EYE, hero.z - back.x * s); return field.raycast(from, back, BACK, THIN); };
    return Math.max(beside(BESIDE), beside(-BESIDE)) < met + CROWN * 2 ? null : Math.max(CLOSEST, met - (CROWN - r));
  }
  return null;
};

/** Perdeyi asar; gözün geri açılabildiği uzaklığı verir. */
export const guardEye = (a: Act): number => {
  const guard = a.take('eye-guard', () => new EyeGuard()), room = crownBehind(a.ctx.solids, a.origin, a.dir); if (room === null) return BACK;
  a.at(0, () => guard.hang(a.ctx.solids, a.origin.x - a.dir.x * room, a.origin.y, a.origin.z - a.dir.z * room, Math.atan2(a.dir.x, a.dir.z)));
  return room;
};
