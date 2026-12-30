import type { Skeleton } from './skeleton';

/** Kemik başına radyan [x, y, z]. `_n/_p` çiftleri tek adla (`kanat`) ya da ayrı ayrı yazılır; çiftte y ve z sol yanda aynalanır. `kok` bedenin kendisidir: [öne eğim, yan yatış, yükseklik m]. */
export type Pose = Readonly<Record<string, readonly [number, number, number]>>;
export interface Beat {
  /** Vuruş anına göre saniye; eksi hazırlıktır. */ at: number;
  pose: string;
  /** Yayın hızı, rad/s: küçük ağır, büyük keskin. */ snap: number;
}

/** Yayın sönümü birden küçüktür: hedefi biraz aşar, geri oturur. */
const DAMPING = 0.72;
/** Zincirde her kemik bir öncekinden bu oranda ağırdır; uçlar gecikir. */
const LAG = 0.86;
const STEP = 0.35;
const ROOT = 'kok';

/** Her kemiğin üç ekseni birer yaydır. Poz yalnız hedef koyar; geçişi, aşmayı ve ikincil hareketi yay üretir. */
export class Rig {
  /** [öne eğim, yan yatış, yükseklik] */ readonly root: Float32Array;
  snap = 5;
  private readonly now: Float32Array;
  private readonly speed: Float32Array;
  private readonly goal: Float32Array;
  private readonly over: Float32Array;
  private readonly weight: Float32Array;
  private readonly slots = new Map<string, number>();
  private readonly sides = new Map<string, readonly [number, number]>();

  constructor(private readonly bones: Skeleton, private readonly poses: Readonly<Record<string, Pose>>) {
    const names = [ROOT, ...bones.bones.map((b) => b.name)];
    this.now = new Float32Array(names.length * 3);
    this.speed = new Float32Array(names.length * 3);
    this.goal = new Float32Array(names.length * 3);
    this.over = new Float32Array(names.length * 3);
    this.weight = new Float32Array(names.length);
    this.root = this.now.subarray(0, 3);
    names.forEach((n, i) => {
      this.slots.set(n, i);
      let depth = 0;
      for (let b = i ? bones.bones[i - 1]!.parent : null; b && (b as { isBone?: boolean }).isBone; b = b.parent) depth++;
      this.weight[i] = LAG ** Math.max(0, depth - 2);
    });
    for (const n of names) if (n.endsWith('_n') && this.slots.has(`${n.slice(0, -2)}_p`)) this.sides.set(n.slice(0, -2), [this.slots.get(n)!, this.slots.get(`${n.slice(0, -2)}_p`)!]);
  }

  /** Hedefi baştan kurar; `k` pozun payı. */
  aim(name: string, k = 1): void {
    this.goal.fill(0);
    this.blend(name, k);
  }
  blend(name: string, k: number): void {
    const pose = this.poses[name];
    if (!pose || k === 0) return;
    for (const bone in pose) { const [x, y, z] = pose[bone]!; this.add(this.goal, bone, x * k, y * k, z * k); }
  }
  /** Yaydan geçmeyen, bu karelik ek dönüş: nefes, adım, bakış. */
  lay(bone: string, x: number, y = 0, z = 0): void { this.add(this.over, bone, x, y, z); }
  /** Darbe: yaya hız verir. */
  kick(bone: string, x: number, y = 0, z = 0): void { this.add(this.speed, bone, x, y, z); }
  /** Bekletmeden hedefe oturur. */
  jump(): void { this.now.set(this.goal); this.speed.fill(0); this.over.fill(0); }

  step(dt: number): void {
    const rate = this.snap, parts = Math.max(1, Math.ceil(dt * rate / STEP)), h = dt / parts, { now, speed, goal, weight } = this;
    for (let n = 0; n < parts; n++) for (let i = 0; i < now.length; i++) {
      const w = rate * weight[(i / 3) | 0]!;
      speed[i]! += ((goal[i]! - now[i]!) * w * w - 2 * DAMPING * w * speed[i]!) * h;
      now[i]! += speed[i]! * h;
    }
  }
  /** Açıları kemiklere yazar; kökü çağıran uygular. */
  write(): void {
    const { bones } = this.bones, { now, over } = this;
    for (let i = 0; i < bones.length; i++) {
      const o = (i + 1) * 3;
      bones[i]!.rotation.set(now[o]! + over[o]!, now[o + 1]! + over[o + 1]!, now[o + 2]! + over[o + 2]!, 'YXZ');
    }
    over.fill(0);
  }

  private add(to: Float32Array, bone: string, x: number, y: number, z: number): void {
    const pair = this.sides.get(bone);
    if (pair) { this.put(to, pair[0], x, -y, -z); this.put(to, pair[1], x, y, z); return; }
    const slot = this.slots.get(bone);
    if (slot === undefined) throw new Error(`kemik yok: ${bone}`);
    this.put(to, slot, x, y, z);
  }
  private put(to: Float32Array, slot: number, x: number, y: number, z: number): void { to[slot * 3]! += x; to[slot * 3 + 1]! += y; to[slot * 3 + 2]! += z; }
}

/** Hamlenin o andaki vuruşu; ilk vuruştan önce ilki. */
export function beatAt(beats: readonly Beat[], since: number): Beat {
  let best = beats[0]!;
  for (const b of beats) if (since >= b.at) best = b;
  return best;
}
