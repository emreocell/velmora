/** Kameranın görüşü: çevredeki yapıların görünen üçgenlerini toplar; iki nokta arasının açık olup olmadığını ve bir ışının ilk yüzeye uzaklığını söyler. */
import { Box3, Ray, Vector3, type BufferGeometry } from 'three';
import { partInfo } from './parts';
import type { Placed } from './types';

/** Parçanın görünen üçgenleri, kendi ölçüsünde köşe köşe; model inmediyse null. */
export type MeshOf = (part: string) => Float32Array | null;

const CORNERS = 9;
/** `gathering` bu kadar üçgende bir soluk alır. */
const BREATH = 1500;
const a = new Vector3(), b = new Vector3(), c = new Vector3(), hit = new Vector3(), way = new Vector3(), ray = new Ray(), one = new Box3(), size = new Vector3();

/** Örgünün üçgenleri `at` kadar kaydırılmış köşeler olarak `out`a eklenir. */
export const unroll = (g: BufferGeometry, at: Vector3, out: number[]): void => {
  const p = g.getAttribute('position'), { index } = g;
  for (let i = 0, n = index ? index.count : p.count; i < n; i++) { const v = index ? index.getX(i) : i; out.push(p.getX(v) + at.x, p.getY(v) + at.y, p.getZ(v) + at.z); }
};

/** Toplanan üçgenler ve her birini saran küre: merkez, yarıçap. */
export class Walls {
  private readonly near: Float32Array;
  private readonly balls: Float32Array;
  /** Yakındakilerin küreleri art arda, ve üçgendeki sıraları. */ private readonly close: Float32Array;
  private readonly which: Uint32Array;
  private count: number;
  constructor(near: readonly number[], balls: readonly number[]) {
    this.near = new Float32Array(near); this.balls = new Float32Array(balls); this.close = this.balls.slice(); this.count = balls.length / 4; this.which = Uint32Array.from({ length: this.count }, (_, i) => i);
  }
  /** Sonraki sorular yalnız `centre`nin `reach` metre çevresindeki üçgenlere bakar. */
  narrow({ x, y, z }: Vector3, reach: number): void {
    const { balls, close, which } = this; let n = 0;
    for (let k = 0; k < balls.length; k += 4) {
      const dx = balls[k]! - x, dy = balls[k + 1]! - y, dz = balls[k + 2]! - z, r = balls[k + 3]!, far = reach + r; if (dx * dx + dy * dy + dz * dz > far * far) continue;
      close[n * 4] = balls[k]!; close[n * 4 + 1] = balls[k + 1]!; close[n * 4 + 2] = balls[k + 2]!; close[n * 4 + 3] = r; which[n++] = k / 4;
    }
    this.count = n;
  }
  /** Birim `dir` yönünde ilk yüzeye uzaklık; yoksa `max`. `wide`: iki yanda bu kadar açıktaki koşut ışınlar da bakar. */
  reach(from: Vector3, dir: Vector3, max: number, wide = 0): number {
    const { near, close, which, count } = this, { x: ox, y: oy, z: oz } = from, { x: ux, y: uy, z: uz } = dir, flat = Math.hypot(ux, uz) || 1, sx = (uz / flat) * wide, sz = (-ux / flat) * wide; let best = max;
    ray.direction.copy(dir);
    for (let i = 0, k = 0; i < count; i++, k += 4) {
      // Işının uzağından geçen üçgen hesaba girmez.
      const x = close[k]! - ox, y = close[k + 1]! - oy, z = close[k + 2]! - oz, r = close[k + 3]! + wide, along = x * ux + y * uy + z * uz; if (along < -r || along > best + r) continue;
      if (x * x + y * y + z * z - along * along > r * r) continue;
      const t = which[i]! * CORNERS; corner(near, t, a); corner(near, t + 3, b); corner(near, t + 6, c);
      for (let s = wide ? -1 : 0; s <= (wide ? 1 : 0); s++) { ray.origin.set(ox + sx * s, oy, oz + sz * s); if (ray.intersectTriangle(a, b, c, false, hit)) best = Math.min(best, hit.distanceTo(ray.origin)); }
    }
    return best;
  }
  /** İki noktanın arasında yüzey yoksa doğru. */
  open(from: Vector3, to: Vector3): boolean { const long = way.subVectors(to, from).length(); return this.reach(from, way.divideScalar(long), long) >= long; }
}
const corner = (from: Float32Array, i: number, out: Vector3): void => { out.set(from[i]!, from[i + 1]!, from[i + 2]!); };

export class Sight {
  private readonly boxes: readonly { placed: Placed; box: Box3 }[];
  constructor(sites: readonly { placed: readonly Placed[] }[], private readonly meshOf: MeshOf) {
    this.boxes = sites.flatMap((s) => s.placed).map((placed) => { const { min, max } = partInfo(placed.part); return { placed, box: new Box3(new Vector3(...min), new Vector3(...max)).applyMatrix4(placed.matrix) }; });
  }
  /** `centre` çevresinde `reach` metredeki üçgenler. */
  gather(centre: Vector3, reach: number): Walls {
    const work = this.gathering(centre, reach);
    for (;;) { const { done, value } = work.next(); if (done) return value; }
  }
  /** Aynı iş, karelere bölünebilsin diye soluk soluğa. */
  *gathering(centre: Vector3, reach: number): Generator<void, Walls, void> {
    const near: number[] = [], balls: number[] = [], around = new Box3().setFromCenterAndSize(centre, size.setScalar(reach * 2)); let tested = 0;
    for (const { placed, box } of this.boxes) {
      const mesh = box.intersectsBox(around) ? this.meshOf(placed.part) : null; if (!mesh) continue;
      for (let i = 0; i < mesh.length; i += CORNERS) {
        if (++tested % BREATH === 0) yield;
        a.fromArray(mesh, i).applyMatrix4(placed.matrix); b.fromArray(mesh, i + 3).applyMatrix4(placed.matrix); c.fromArray(mesh, i + 6).applyMatrix4(placed.matrix);
        one.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(c); if (!around.intersectsBox(one)) continue;
        near.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z); one.getCenter(hit); balls.push(hit.x, hit.y, hit.z, hit.distanceTo(one.max));
      }
    }
    return new Walls(near, balls);
  }
}
