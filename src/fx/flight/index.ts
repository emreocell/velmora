/** Uçuşun boyası: uç şeritleri, kenar darbeleri, kuşlar ve gök yolu tek elden. */
import { Group, Vector3, type Object3D, type PerspectiveCamera } from 'three';
import type { Rng } from '../../contracts';
import { skyway } from '../../world/skyway/skyway';
import { airs } from './airs';
import { Edges } from './edges';
import { Flock } from './flock';
import { PlungePaint } from './plunge';
import { Ribbons } from './ribbons';
import { SkyRoad } from './sky-road';

/** Şerit bırakan kemikler; ayaklar yalnız fıçıda ve patlamada boya bırakır. */
const TIPS = ['wrist_l', 'wrist_r', 'foot_l', 'foot_r'] as const, HERO = 'kahraman';
/** Elin bilekten ötesi, m. */
const REACH = 0.16;
/** Şeridin belirdiği ve tam boyandığı hız, m/s; dönüşte dış elin fazladan boyası. */
const THIN_AT = 7, FULL_AT = 17, BANKED = 0.9;

const ramp = (from: number, to: number, x: number): number => { const k = Math.max(0, Math.min(1, (x - from) / (to - from))); return k * k * (3 - 2 * k); };

export class AirPaint {
  readonly object = new Group();
  private readonly ribbons = new Ribbons(TIPS.length);
  private readonly edges: Edges;
  private readonly flock: Flock;
  private readonly road = new SkyRoad();
  private readonly plunge: PlungePaint;
  private readonly tips = TIPS.map(() => new Vector3());
  private readonly powers = TIPS.map(() => 0);
  private readonly bones: (Object3D | null)[] = TIPS.map(() => null);
  private readonly hero = new Vector3();
  private readonly eye = new Vector3();
  private camera: PerspectiveCamera | null = null;
  private gold = 0;

  constructor(rng: Rng) {
    this.edges = new Edges(rng.fork('kenar'));
    this.flock = new Flock(rng.fork('kus'));
    this.plunge = new PlungePaint(rng.fork('dalış'));
    this.object.add(this.ribbons.mesh, this.edges.mesh, this.flock.mesh, this.road.object, this.plunge.object);
    // Kadrajı çizim anında tanır: iz kameradan habersiz kurulur.
    this.edges.mesh.onBeforeRender = this.ribbons.mesh.onBeforeRender = (_r, _s, camera) => { this.camera = camera as PerspectiveCamera; };
    skyway.open(rng);
  }

  /** `tail` gövde bulunamazsa iz bırakan nokta. */
  update(dt: number, tail: Vector3, flow: Vector3, speed: number, rush: number): void {
    this.find();
    this.gold += ((skyway.glory > 0 ? 1 : 0) - this.gold) * (1 - Math.exp(-4 * dt));
    const base = airs.flying ? ramp(THIN_AT, FULL_AT, speed) : 0, wild = airs.flying ? Math.max(airs.burst > 0 ? 1 : 0, airs.spin > 0 ? 1 : 0) : 0;
    TIPS.forEach((_, i) => {
      const hand = i < 2, outer = hand ? Math.max(0, (i === 0 ? -1 : 1) * airs.roll) * BANKED : 0, want = hand ? Math.max(wild, base * (0.62 + outer)) : wild * 0.8;
      this.powers[i]! += (Math.min(1.2, want) - this.powers[i]!) * (1 - Math.exp(-10 * dt));
      if (this.powers[i]! < 0.01) this.powers[i] = 0;
      const bone = this.bones[i], at = this.tips[i]!;
      if (bone) { bone.updateWorldMatrix(true, false); at.set(0, -REACH, 0).applyMatrix4(bone.matrixWorld); } else at.copy(tail);
    });
    this.hero.copy(tail);
    const root = this.bones[0]; if (root) this.hero.addVectors(this.tips[0]!, this.tips[1]!).multiplyScalar(0.5);
    if (this.camera) this.eye.copy(this.camera.position); else this.eye.copy(tail).setY(tail.y + 3);
    this.ribbons.update(dt, this.tips, this.powers, this.eye, this.gold);
    this.edges.update(dt, flow, rush, airs.burst, this.gold, this.camera);
    this.flock.update(dt, this.hero, flow, speed);
    this.plunge.update(dt, this.hero);
    this.road.update(dt, skyway);
  }
  reset(): void { this.ribbons.reset(); this.edges.reset(); this.flock.reset(); this.plunge.reset(); this.gold = 0; }
  dispose(): void { this.ribbons.dispose(); this.edges.dispose(); this.flock.dispose(); this.plunge.dispose(); this.road.dispose(); }

  private find(): void {
    if (this.bones[0]?.parent || !this.object.parent) return;
    let top: Object3D = this.object; while (top.parent) top = top.parent;
    const hero = top.getObjectByName(HERO);
    TIPS.forEach((name, i) => { this.bones[i] = hero?.getObjectByName(name) ?? null; });
  }
}
