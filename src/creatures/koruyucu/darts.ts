import * as T from 'three';
import type { Combatant, Element, Terrain } from '../../contracts';

export interface DartSpec {
  speed: number; damage: number; element: Element | null;
  /** Çarpma yarıçapı, m. */ reach: number;
  gravity?: number;
  /** Oyuncuya dönme hızı, rad/s; yalnız ilk `steer` saniyede. */ turn?: number; steer?: number;
  /** Havada asılı bekleyiş, sn; bu sırada hedefe döner. */ wait?: number;
  size?: number; life?: number;
  /** Eksen çevresinde dönüş, rad/s. */ roll?: number;
  /** Saplı kaldığı süre, sn. */ stay?: number;
}
interface Dart { on: boolean; age: number; stuck: number; spec: DartSpec; hitting: boolean; /** Kovaladığı; yoksa bakılan. */ chase?: Combatant; readonly at: T.Vector3; readonly v: T.Vector3; readonly aim: T.Quaternion; size: number }

const FORWARD = new T.Vector3(0, 0, 1);
/** Saplanıp duruş ve kayboluş, sn. */
const STUCK = { stay: 1.6, fade: 0.5 };
const WAITING = 7;
const BODY = 1;

/** Koruyucunun attıkları: tüy, buz, diken, kor. +z yönünde duran tek geometri, örneklenmiş. */
export class Darts {
  readonly object: T.InstancedMesh;
  private readonly pool: Dart[];
  private next = 0;
  private live = 0;
  private readonly m = new T.Matrix4();
  private readonly q = new T.Quaternion();
  private readonly s = new T.Vector3();
  private readonly to = new T.Vector3();

  constructor(parent: T.Object3D, private readonly terrain: Terrain, geometry: T.BufferGeometry, material: T.Material, capacity: number, private readonly strike: (d: DartSpec, at: T.Vector3, dir: T.Vector3) => void, private readonly landed?: (at: T.Vector3, d: DartSpec) => void) {
    this.object = new T.InstancedMesh(geometry, material, capacity);
    this.object.frustumCulled = false;
    this.object.castShadow = true;
    this.pool = Array.from({ length: capacity }, () => ({ on: false, age: 0, stuck: -1, spec: { speed: 0, damage: 0, element: null, reach: 0 }, hitting: false, at: new T.Vector3(), v: new T.Vector3(), aim: new T.Quaternion(), size: 1 }));
    parent.add(this.object);
    this.clear();
  }
  get flying(): number { return this.live; }

  throw(spec: DartSpec, from: T.Vector3, dir: T.Vector3, delay = 0, chase?: Combatant): void {
    const d = this.pool[this.next]!;
    this.next = (this.next + 1) % this.pool.length;
    d.on = d.hitting = true;
    d.age = -delay;
    d.stuck = -1;
    d.spec = spec;
    d.chase = chase;
    d.size = spec.size ?? 1;
    d.at.copy(from);
    d.v.copy(dir).normalize().multiplyScalar(spec.speed);
    d.aim.setFromUnitVectors(FORWARD, this.to.copy(d.v).normalize());
    this.object.visible = true;
  }
  /** `foe`ya döner, `prey`e çarpar; tek kişide aynıdır. */
  update(dt: number, foe: Combatant | undefined, prey = foe): void {
    if (!this.object.visible) return;
    this.live = 0;
    let shown = 0;
    for (const d of this.pool) {
      if (!d.on) continue;
      d.age += dt;
      if (d.stuck < 0) this.fly(d, dt, foe && (d.chase ?? foe), prey);
      if (!d.on) continue;
      if (d.stuck < 0) this.live++;
      const { wait = 0, stay = STUCK.stay } = d.spec, born = T.MathUtils.smoothstep(d.age, 0, Math.max(0.08, wait * 0.6)), gone = d.stuck < 0 ? 0 : T.MathUtils.smoothstep(d.age - d.stuck, stay, stay + (stay ? STUCK.fade : 0.12));
      if (gone >= 1) { d.on = false; continue; }
      this.q.copy(d.aim);
      if (d.spec.roll && d.stuck < 0) this.q.multiply(ROLL.setFromAxisAngle(FORWARD, d.age * d.spec.roll));
      this.object.setMatrixAt(shown++, this.m.compose(d.at, this.q, this.s.setScalar(d.size * born * (1 - gone))));
    }
    this.object.count = shown;
    this.object.instanceMatrix.needsUpdate = true;
    if (!shown && !this.pool.some((d) => d.on)) this.object.visible = false;
  }
  clear(): void { for (const d of this.pool) d.on = false; this.next = this.live = this.object.count = 0; this.object.visible = false; }
  dispose(): void { this.object.removeFromParent(); this.object.geometry.dispose(); (this.object.material as T.Material).dispose(); this.object.dispose(); }

  private fly(d: Dart, dt: number, foe: Combatant | undefined, prey: Combatant | undefined): void {
    const { spec: s, at, v } = d, wait = s.wait ?? 0;
    if (d.age < 0) return;
    if (foe && (d.age < wait || (s.turn && d.age < wait + (s.steer ?? 0)))) {
      this.to.copy(foe.position); this.to.y += BODY; this.to.sub(at).normalize();
      const speed = v.length(), k = 1 - Math.exp(-(d.age < wait ? WAITING : s.turn!) * dt);
      v.multiplyScalar(1 / speed).lerp(this.to, k).normalize().multiplyScalar(speed);
      d.aim.setFromUnitVectors(FORWARD, this.to.copy(v).normalize());
    }
    if (d.age < wait) return;
    v.y -= (s.gravity ?? 0) * dt;
    at.addScaledVector(v, dt);
    if (s.gravity) d.aim.setFromUnitVectors(FORWARD, this.to.copy(v).normalize());
    if (prey && d.hitting) {
      const up = T.MathUtils.clamp(at.y - prey.position.y, 0, prey.height || BODY);
      if (Math.hypot(at.x - prey.position.x, at.y - prey.position.y - up, at.z - prey.position.z) < s.reach + prey.radius) { d.hitting = false; d.on = false; this.strike(s, at, this.to.copy(v).normalize()); return; }
    }
    if (at.y < this.terrain.heightAt(at.x, at.z) + 0.1) { d.stuck = d.age; this.landed?.(at, s); } else if (d.age > wait + (s.life ?? 4)) d.on = false;
  }
}
const ROLL = new T.Quaternion();
